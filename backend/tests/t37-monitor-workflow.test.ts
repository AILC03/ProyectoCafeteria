/* eslint-disable @typescript-eslint/no-explicit-any */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

function workflow(): { text: string; value: any } {
  const text = readFileSync(
    new URL('../../.github/workflows/t37-external-monitor.yml', import.meta.url),
    'utf8',
  );
  return { text, value: parse(text) };
}

describe('workflow T37-C monitor externo', () => {
  it('programa cada 30 min con dispatch fixture por defecto, permisos minimos y sin solapamiento', () => {
    const { value } = workflow();
    expect(value.on.schedule).toEqual([{ cron: '*/30 * * * *' }]);
    expect(value.on.workflow_dispatch.inputs.mode).toMatchObject({
      default: 'fixture',
      options: ['fixture', 'live'],
    });
    expect(value.permissions).toEqual({ contents: 'read' });
    expect(value.concurrency).toEqual({
      group: 't37-external-monitor',
      'cancel-in-progress': false,
    });
    expect(value.on.pull_request).toBeUndefined();
    expect(value.on.pull_request_target).toBeUndefined();
    expect(value.jobs.fixture['timeout-minutes']).toBe(5);
    expect(value.jobs.live['timeout-minutes']).toBe(5);
    expect(value.jobs.live.environment).toBe('qa-monitor');
  });

  it('separa fixture sin secretos de live restringido a main y variables habilitadas', () => {
    const { value } = workflow();
    expect(value.jobs.fixture.if).toContain("inputs.mode == 'fixture'");
    expect(value.jobs.fixture.environment).toBeUndefined();
    const liveIf = String(value.jobs.live.if);
    expect(liveIf).toContain("github.ref == 'refs/heads/main'");
    expect(liveIf).toContain("vars.T37_MONITOR_LIVE_ENABLED == 'true'");
    expect(liveIf).toContain("inputs.mode == 'live'");
    expect(liveIf).toContain("github.event_name == 'schedule'");
    expect(liveIf).toContain("vars.T37_MONITOR_ENABLED == 'true'");
  });

  it('fija acciones externas por SHA y no publica artefactos ni despliega', () => {
    const { text } = workflow();
    expect(text).toContain('actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683');
    expect(text).toContain('actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020');
    expect(text).not.toMatch(/actions\/(checkout|setup-node)@v/);
    expect(text).not.toContain('upload-artifact');
    expect(text).not.toContain('wrangler deploy');
    expect(text).not.toContain('railway up');
    expect(text).not.toContain('RAILWAY_TOKEN');
    expect(text).not.toContain('pull_request');
  });

  it('fixture no recibe secretos ni Healthchecks; live usa solo secretos readonly y Healthchecks', () => {
    const { text, value } = workflow();
    const fixtureSteps = value.jobs.fixture.steps as any[];
    const liveSteps = value.jobs.live.steps as any[];
    expect(JSON.stringify(value.jobs.fixture)).not.toContain('secrets.');
    expect(JSON.stringify(value.jobs.fixture)).not.toContain('HEALTHCHECKS');
    expect(JSON.stringify(value.jobs.fixture)).not.toContain('environment:');
    expect(fixtureSteps.some((step) => String(step.run).includes('--mode fixture'))).toBe(true);
    expect(fixtureSteps.some((step) => String(step.run).includes('monitor:live'))).toBe(false);

    const live = liveSteps.find((step) => String(step.run).includes('npm run monitor:live'));
    expect(live).toBeDefined();
    expect(live.env.HEALTHCHECKS_PING_URL).toContain('secrets.HEALTHCHECKS_PING_URL');
    expect(live.env.R2_READONLY_ACCESS_KEY_ID).toContain('secrets.R2_ACCESS_KEY_ID');
    expect(live.env.R2_READONLY_SECRET_ACCESS_KEY).toContain('secrets.R2_SECRET_ACCESS_KEY');
    expect(live.env.CLOUDFLARE_R2_METRICS_API_TOKEN).toContain(
      'secrets.CLOUDFLARE_R2_METRICS_API_TOKEN',
    );
    expect(live.env.T37_MONITOR_LIVE_ENABLED).toContain('vars.T37_MONITOR_LIVE_ENABLED');
    expect(live.env.T37_MONITOR_EXPECT_BACKUPS).toContain('vars.T37_MONITOR_EXPECT_BACKUPS');

    const usedSecrets = [...text.matchAll(/secrets\.([A-Z0-9_]+)/g)].map((match) => match[1]);
    expect(new Set(usedSecrets)).toEqual(
      new Set([
        'R2_ACCESS_KEY_ID',
        'R2_SECRET_ACCESS_KEY',
        'CLOUDFLARE_R2_METRICS_API_TOKEN',
        'HEALTHCHECKS_PING_URL',
      ]),
    );
    expect(text).not.toContain('R2_WRITER');
    expect(text).not.toContain('R2_ADMIN');
    expect(text).toContain('npm ci');
  });
});
