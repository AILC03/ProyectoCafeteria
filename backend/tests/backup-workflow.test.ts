/* eslint-disable @typescript-eslint/no-explicit-any */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

function workflow(): { text: string; value: any } {
  const text = readFileSync(
    new URL('../../.github/workflows/postgres-backup.yml', import.meta.url),
    'utf8',
  );
  return { text, value: parse(text) };
}

describe('workflow de backup PostgreSQL', () => {
  it('solo se activa manualmente con BACKUP_ENABLED y usa cadencia B', () => {
    const { value } = workflow();
    expect(value.on.schedule).toEqual([{ cron: '0 0,12 * * *' }]);
    expect(value.on.workflow_dispatch).toBeDefined();
    expect(value.permissions).toEqual({ contents: 'read' });
    expect(value.jobs.backup.if).toBe("vars.BACKUP_ENABLED == 'true'");
    expect(value.env.BACKUP_CADENCE_HOURS).toContain("'12'");
  });

  it('no publica artifacts ni despliega, y no acepta PR de forks', () => {
    const { text, value } = workflow();
    expect(text).not.toContain('upload-artifact');
    expect(text).not.toContain('wrangler deploy');
    expect(value.on.pull_request).toBeUndefined();
    expect(value.on.pull_request_target).toBeUndefined();
    expect(
      value.jobs.backup.steps.some((step: any) => step.uses?.includes('upload-artifact')),
    ).toBe(false);
  });

  it('solo usa secretos permitidos y no imprime túnel ni URL', () => {
    const { text } = workflow();
    const used = [...text.matchAll(/secrets\.([A-Z0-9_]+)/g)].map((match) => match[1]);
    expect(new Set(used)).toEqual(
      new Set([
        'RAILWAY_API_TOKEN',
        'RAILWAY_SSH_PRIVATE_KEY',
        'R2_ACCESS_KEY_ID',
        'R2_SECRET_ACCESS_KEY',
      ]),
    );
    expect(text).toContain('AWS_ACCESS_KEY_ID: ${{ secrets.R2_ACCESS_KEY_ID }}');
    expect(text).toContain('AWS_SECRET_ACCESS_KEY: ${{ secrets.R2_SECRET_ACCESS_KEY }}');
    expect(text).toContain('railway link --project "$RAILWAY_PROJECT_ID"');
    expect(text).toContain('PGDATABASE="$DATABASE_TUNNEL"');
    expect(text).not.toMatch(/echo\s+"\$DATABASE_TUNNEL"/);
    expect(text).not.toMatch(/cat\s+"\$TUNNEL_LOG"/);
    expect(text).not.toMatch(/postgresql:\/\/[^\s"']*:[^\s"']*@/);
  });

  it('reintenta hasta 3 veces dentro de 30 minutos y falla sin avanzar frescura', () => {
    const { text } = workflow();
    expect(text).toContain('attempt=1');
    expect(text).toContain('while [ "$attempt" -le 3 ]');
    expect(text).toContain('sleep 300');
    expect(text).toContain('3 intentos');
    expect(text).toContain('last-success no se actualizó');
  });

  it('verifica el objeto antes de escribir last-success y rota 7/4/3/1', () => {
    const { text } = workflow();
    expect(text.indexOf('head-object')).toBeLessThan(text.indexOf('last-success.json'));
    expect(text).toContain('rotate_prefix intraday 1');
    expect(text).toContain('rotate_prefix daily 7');
    expect(text).toContain('rotate_prefix weekly 4');
    expect(text).toContain('rotate_prefix monthly 3');
  });
});
