import { jsonValue } from '../../shared/http/serialization.js';
import { HttpProblem } from '../../shared/http/problem.js';
import type { Principal } from '../auth/auth.types.js';
import {
  APPEARANCE_DEFAULTS,
  validateAppearance,
  type AppearanceTheme,
} from './store.appearance.js';
import {
  evaluateStoreStatus,
  formatStoreMinute,
  STORE_TIME_ZONE,
  STORE_WARNING_MINUTES,
  type StoreHourRow,
} from './store.schedule.js';
import { StoreRepository } from './store.repository.js';
import { ThemeEvents } from './theme.events.js';

function hourDto(hour: StoreHourRow) {
  return {
    dayOfWeek: hour.dayOfWeek,
    isOpen: hour.isOpen,
    opensAt: formatStoreMinute(hour.opensAtMinute),
    closesAt: formatStoreMinute(hour.closesAtMinute),
  };
}

type AppearanceRow = {
  clientBrandColor: string;
  clientAccentColor: string;
  terminalBrandColor: string;
  terminalAccentColor: string;
};

function appearanceDto(row: AppearanceRow | null): AppearanceTheme {
  if (!row) return APPEARANCE_DEFAULTS;
  return {
    client: { brand: row.clientBrandColor, accent: row.clientAccentColor },
    terminal: { brand: row.terminalBrandColor, accent: row.terminalAccentColor },
  };
}

export class StoreService {
  private readonly events = new ThemeEvents();

  constructor(
    readonly repository: StoreRepository,
    readonly now: () => Date = () => new Date(),
  ) {}

  subscribeTheme(listener: (theme: AppearanceTheme) => void): () => void {
    return this.events.subscribe(listener);
  }

  async theme() {
    const row = await this.repository.transaction((tx) => this.repository.appearance(tx));
    return { data: appearanceDto(row) };
  }

  async adminAppearance(actor: Principal) {
    const row = await this.repository.transaction(async (tx) => {
      await this.repository.requireAdmin(tx, actor, this.now());
      return this.repository.appearance(tx);
    });
    return { data: { colors: appearanceDto(row), defaults: APPEARANCE_DEFAULTS } };
  }

  async updateAppearance(actor: Principal, input: AppearanceTheme) {
    const checked = validateAppearance(input);
    if (checked.errors.length > 0)
      throw new HttpProblem(
        400,
        'APPEARANCE_CONTRAST',
        'Contraste de apariencia insuficiente',
        checked.errors.join(' '),
      );
    const colors = await this.repository.transaction(async (tx) => {
      await this.repository.requireAdmin(tx, actor, this.now());
      await this.repository.lockSettings(tx);
      const updated = await this.repository.updateAppearance(tx, checked.theme);
      await this.repository.audit(
        tx,
        actor.userId,
        'STORE_APPEARANCE_UPDATED',
        'Apariencia de Cliente y Terminal actualizada',
      );
      return appearanceDto(updated);
    });
    this.events.publish(colors);
    return { data: colors };
  }

  async status() {
    const now = this.now();
    const { settings, hours } = await this.repository.status();
    return {
      data: evaluateStoreStatus({
        paused: settings?.ordersPaused ?? false,
        hours,
        now,
      }),
    };
  }

  async admin(actor: Principal) {
    const data = await this.repository.transaction(async (tx) => {
      await this.repository.requireAdmin(tx, actor, this.now());
      const [settings, hours] = await Promise.all([
        this.repository.settings(tx),
        this.repository.hours(tx),
      ]);
      return {
        isPaused: settings?.ordersPaused ?? false,
        pausedAt: settings?.ordersPausedAt?.toISOString() ?? null,
        warningMinutes: STORE_WARNING_MINUTES,
        timeZone: STORE_TIME_ZONE,
        hours: hours.map(hourDto),
      };
    });
    return { data };
  }

  async updateHours(actor: Principal, days: readonly StoreHourRow[]) {
    return this.repository.transaction(async (tx) => {
      await this.repository.requireAdmin(tx, actor, this.now());
      await this.repository.lockSettings(tx);
      const hours = await this.repository.replaceHours(tx, days);
      await this.repository.audit(
        tx,
        actor.userId,
        'STORE_HOURS_UPDATED',
        'Horario semanal de pedidos actualizado',
      );
      return jsonValue({
        data: { timeZone: STORE_TIME_ZONE, hours: hours.map(hourDto) },
      });
    });
  }

  async setPaused(actor: Principal, paused: boolean, reason?: string) {
    return this.repository.transaction(async (tx) => {
      const now = this.now();
      await this.repository.requireAdmin(tx, actor, now);
      await this.repository.lockSettings(tx);
      const settings = await this.repository.setPaused(tx, paused, now);
      await this.repository.audit(
        tx,
        actor.userId,
        paused ? 'STORE_ORDERS_PAUSED' : 'STORE_ORDERS_RESUMED',
        reason ?? (paused ? 'Cierre extraordinario de pedidos' : 'Reapertura de pedidos'),
      );
      return jsonValue({
        data: {
          isPaused: settings.ordersPaused,
          pausedAt: settings.ordersPausedAt?.toISOString() ?? null,
        },
      });
    });
  }
}
