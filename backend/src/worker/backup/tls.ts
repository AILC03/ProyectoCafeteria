import { X509Certificate, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export type BackupTlsMode = 'verify-full' | 'legacy-require' | 'legacy-default';

export type BackupTlsConfig = {
  mode: BackupTlsMode;
  sslMode: string | null;
  rootCertPath?: string;
  rootCertSha256?: string;
  hostname?: string;
  strictVerifyFull: boolean;
};

function invalid(): Error {
  return new Error('BACKUP_TLS_CONFIG_INVALID');
}

export function normalizeSha256Fingerprint(value: string): string {
  const normalized = value.trim().replace(/:/g, '').toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalized)) throw invalid();
  return normalized;
}

/**
 * Valida TLS de BACKUP_DATABASE_URL. Para sslmode=verify-full exige
 * sslrootcert, CA PEM valida y fingerprint SHA-256 esperado en
 * BACKUP_DATABASE_CA_SHA256; rechaza uselibpqcompat=true. Los modos legacy
 * require/default se conservan solo como deuda QA explicitamente reconocida
 * hasta que la URL sellada se migre a verify-full.
 */
export function validateBackupDatabaseTls(
  databaseUrl: string,
  env: Record<string, string | undefined>,
  options: { requireVerifyFull?: boolean } = {},
): BackupTlsConfig {
  const strictVerifyFull = options.requireVerifyFull === true;
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw invalid();
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') throw invalid();
  if (!url.hostname) throw invalid();
  const sslMode = url.searchParams.get('sslmode');
  const uselibpqcompat = url.searchParams.get('uselibpqcompat');

  if (sslMode === 'verify-full') {
    if (uselibpqcompat === 'true' || uselibpqcompat === '1') throw invalid();
    const rootCertPath = url.searchParams.get('sslrootcert')?.trim();
    if (!rootCertPath) throw invalid();
    let pem: Buffer;
    try {
      pem = readFileSync(rootCertPath);
    } catch {
      throw invalid();
    }
    let cert: X509Certificate;
    try {
      cert = new X509Certificate(pem);
    } catch {
      throw invalid();
    }
    const actualSha256 = createHash('sha256').update(cert.raw).digest('hex');
    const expectedRaw = env.BACKUP_DATABASE_CA_SHA256;
    if (!expectedRaw) throw invalid();
    const expectedSha256 = normalizeSha256Fingerprint(expectedRaw);
    if (actualSha256 !== expectedSha256) throw invalid();
    return {
      mode: 'verify-full',
      sslMode,
      rootCertPath,
      rootCertSha256: actualSha256,
      hostname: url.hostname,
      strictVerifyFull,
    };
  }

  if (sslMode === 'verify-ca' || sslMode === 'prefer' || sslMode === 'disable') {
    throw invalid();
  }
  if (strictVerifyFull) {
    // BACKUP_REQUIRE_VERIFY_FULL prohibe cualquier fallback legacy a require/default.
    throw invalid();
  }
  if (sslMode === 'require' || sslMode === null || sslMode === '') {
    return {
      mode: sslMode === 'require' ? 'legacy-require' : 'legacy-default',
      sslMode,
      hostname: url.hostname,
      strictVerifyFull: false,
    };
  }
  throw invalid();
}
