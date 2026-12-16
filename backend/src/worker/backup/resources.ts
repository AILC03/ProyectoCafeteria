import { readFile, readdir, stat, statfs } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { BackupConfig } from './config.js';

export type MemorySnapshot = {
  available: boolean;
  limitBytes: number | null;
  usageBytes: number | null;
  source: 'cgroup-v2' | 'cgroup-v1' | 'unavailable';
  reason?: string;
};

async function readNumber(path: string): Promise<number | null> {
  try {
    const raw = (await readFile(path, 'utf8')).trim();
    if (!/^\d+$/.test(raw)) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
  } catch {
    return null;
  }
}

async function readText(path: string): Promise<string | null> {
  try {
    return (await readFile(path, 'utf8')).trim();
  } catch {
    return null;
  }
}

const UNLIMITED_THRESHOLD = 2 ** 50;

/**
 * Lee el límite y uso de memoria del cgroup del contenedor.
 * cgroup v2: memory.max / memory.current.
 * cgroup v1: memory/memory.limit_in_bytes / memory/memory.usage_in_bytes.
 * Si no hay límite real o no se puede leer, devuelve available=false sin
 * inventar porcentajes ni disparar alertas.
 */
export async function readCgroupMemory(baseDir = '/sys/fs/cgroup'): Promise<MemorySnapshot> {
  const v2Max = await readText(join(baseDir, 'memory.max'));
  const v2Usage = await readNumber(join(baseDir, 'memory.current'));
  if (v2Max !== null && v2Usage !== null) {
    if (v2Max === 'max') {
      return {
        available: false,
        limitBytes: null,
        usageBytes: v2Usage,
        source: 'unavailable',
        reason: 'limit_unlimited',
      };
    }
    if (/^\d+$/.test(v2Max)) {
      const limitBytes = Number(v2Max);
      if (Number.isSafeInteger(limitBytes) && limitBytes > 0 && limitBytes < UNLIMITED_THRESHOLD) {
        return {
          available: true,
          limitBytes,
          usageBytes: v2Usage,
          source: 'cgroup-v2',
        };
      }
      return {
        available: false,
        limitBytes: null,
        usageBytes: v2Usage,
        source: 'unavailable',
        reason: 'limit_unlimited',
      };
    }
  }

  const v1Limit = await readNumber(join(baseDir, 'memory', 'memory.limit_in_bytes'));
  const v1Usage = await readNumber(join(baseDir, 'memory', 'memory.usage_in_bytes'));
  if (v1Limit !== null && v1Usage !== null) {
    if (v1Limit <= 0 || v1Limit >= UNLIMITED_THRESHOLD) {
      return {
        available: false,
        limitBytes: null,
        usageBytes: v1Usage,
        source: 'unavailable',
        reason: 'limit_unlimited',
      };
    }
    return {
      available: true,
      limitBytes: v1Limit,
      usageBytes: v1Usage,
      source: 'cgroup-v1',
    };
  }

  return {
    available: false,
    limitBytes: null,
    usageBytes: null,
    source: 'unavailable',
    reason: 'cgroup_unavailable',
  };
}

export async function directoryBytes(directory: string): Promise<number> {
  let total = 0;
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) total += await directoryBytes(path);
    else if (entry.isFile()) {
      try {
        total += (await stat(path)).size;
      } catch {
        // Archivo eliminado durante el muestreo.
      }
    }
  }
  return total;
}

export async function defaultFreeBytes(directory: string): Promise<number> {
  const stats = await statfs(directory);
  return Number(stats.bavail) * Number(stats.bsize);
}

export type ResourceMonitorOptions = {
  config: BackupConfig;
  emit: (event: Record<string, unknown>) => void;
  tempDir?: string;
  now?: () => Date;
  readMemory?: () => Promise<MemorySnapshot>;
  getFreeBytes?: (directory: string) => Promise<number>;
  getWorkspaceBytes?: (directory: string) => Promise<number>;
};

export class ResourceMonitor {
  private readonly emit: ResourceMonitorOptions['emit'];
  private readonly now: () => Date;
  private readonly tempDir: string;
  private readonly readMemory: () => Promise<MemorySnapshot>;
  private readonly getFreeBytes: (directory: string) => Promise<number>;
  private readonly getWorkspaceBytes: (directory: string) => Promise<number>;
  private workspaceDir: string | undefined;
  private timer: NodeJS.Timeout | undefined;
  private onAbort: ((code: string) => void) | undefined;
  private stopped = false;
  private inFlight: Promise<void> | undefined;
  private warningLogged = false;
  private criticalLogged = false;
  private unavailableLogged = false;
  private diskUnavailableLogged = false;
  private cancelCode: string | undefined;

  constructor(private readonly options: ResourceMonitorOptions) {
    this.emit = options.emit;
    this.now = options.now ?? (() => new Date());
    this.tempDir = options.tempDir ?? process.env.BACKUP_TEMP_DIR ?? tmpdir();
    this.readMemory = options.readMemory ?? (() => readCgroupMemory());
    this.getFreeBytes = options.getFreeBytes ?? defaultFreeBytes;
    this.getWorkspaceBytes = options.getWorkspaceBytes ?? directoryBytes;
  }

  setWorkspace(path: string): void {
    this.workspaceDir = path;
  }

  get cancelReason(): string | undefined {
    return this.cancelCode;
  }

  start(onAbort: (code: string) => void): void {
    if (this.timer || this.stopped) return;
    this.onAbort = onAbort;
    this.timer = setInterval(() => {
      void this.checkOnce();
    }, this.options.config.monitorIntervalMs);
    this.timer.unref?.();
    void this.checkOnce();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.onAbort = undefined;
  }

  private event(name: string, data: Record<string, unknown>): void {
    this.emit({
      event: name,
      at: this.now().toISOString(),
      ...data,
    });
  }

  private trigger(code: string, data: Record<string, unknown>): void {
    if (this.cancelCode) return;
    this.cancelCode = code;
    this.event('backup_resource_cancel', { code, ...data });
    this.onAbort?.(code);
  }

  async checkOnce(): Promise<void> {
    if (this.stopped || this.cancelCode) return;
    if (this.inFlight) return this.inFlight;
    this.inFlight = this.doCheck().finally(() => {
      this.inFlight = undefined;
    });
    return this.inFlight;
  }

  private async doCheck(): Promise<void> {
    {
      const config = this.options.config;
      let memory: MemorySnapshot;
      try {
        memory = await this.readMemory();
      } catch {
        memory = {
          available: false,
          limitBytes: null,
          usageBytes: null,
          source: 'unavailable',
          reason: 'read_error',
        };
      }
      if (!memory.available || memory.limitBytes === null || memory.usageBytes === null) {
        if (!this.unavailableLogged) {
          this.unavailableLogged = true;
          this.event('backup_memory_monitor_unavailable', {
            source: memory.source,
            reason: memory.reason ?? 'limit_unavailable',
          });
        }
      } else {
        const pct = (memory.usageBytes / memory.limitBytes) * 100;
        const rounded = Math.round(pct * 100) / 100;
        if (pct >= config.memoryCancelPct) {
          this.trigger('MEMORY_PRESSURE', {
            metric: 'memory',
            usagePct: rounded,
            usageBytes: memory.usageBytes,
            limitBytes: memory.limitBytes,
            source: memory.source,
          });
          return;
        }
        if (pct >= config.memoryCriticalPct && !this.criticalLogged) {
          this.criticalLogged = true;
          this.event('backup_memory_critical', {
            usagePct: rounded,
            usageBytes: memory.usageBytes,
            limitBytes: memory.limitBytes,
            thresholdPct: config.memoryCriticalPct,
            source: memory.source,
          });
        }
        if (pct >= config.memoryWarnPct && !this.warningLogged) {
          this.warningLogged = true;
          this.event('backup_memory_warning', {
            usagePct: rounded,
            usageBytes: memory.usageBytes,
            limitBytes: memory.limitBytes,
            thresholdPct: config.memoryWarnPct,
            source: memory.source,
          });
        }
      }

      try {
        const freeBytes = await this.getFreeBytes(this.tempDir);
        if (Number.isFinite(freeBytes) && freeBytes < config.minFreeBytes) {
          this.trigger('INSUFFICIENT_DISK', {
            metric: 'disk',
            freeBytes,
            minFreeBytes: config.minFreeBytes,
          });
          return;
        }
      } catch {
        if (!this.diskUnavailableLogged) {
          this.diskUnavailableLogged = true;
          this.event('backup_disk_monitor_unavailable', { source: 'statfs_unavailable' });
        }
      }

      if (this.workspaceDir) {
        try {
          const bytes = await this.getWorkspaceBytes(this.workspaceDir);
          if (Number.isFinite(bytes) && bytes > config.maxTempBytes) {
            this.trigger('BACKUP_TEMP_TOO_LARGE', {
              metric: 'temp',
              workspaceBytes: bytes,
              maxTempBytes: config.maxTempBytes,
            });
          }
        } catch {
          // El workspace puede desaparecer justo al finalizar el respaldo.
        }
      }
    }
  }
}
