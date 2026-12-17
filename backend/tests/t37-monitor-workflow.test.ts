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
  it('retira el schedule nativo y prepara workflow_dispatch con metadata externa mínima', () => {
    const { value } = workflow();
    expect(value.on.schedule).toBeUndefined();
    expect(value['run-name']).toContain('inputs.scheduled_slot_utc');
    expect(value.on.workflow_dispatch.inputs.mode).toMatchObject({
      default: 'fixture',
      options: ['fixture', 'live'],
    });
    expect(value.on.workflow_dispatch.inputs.dispatch_source).toMatchObject({
      default: 'manual',
      options: ['manual', 'external_scheduler'],
    });
    expect(value.on.workflow_dispatch.inputs.scheduled_slot_utc).toMatchObject({
      type: 'string',
      required: false,
      default: '',
    });
    expect(value.on.workflow_dispatch.inputs.correlation_id).toMatchObject({
      type: 'string',
      required: false,
      default: '',
    });
    expect(value.on.workflow_dispatch.inputs.dispatched_at_utc).toMatchObject({
      type: 'string',
      required: false,
      default: '',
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

  it('separa fixture manual sin secretos de live manual y live externo con gates', () => {
    const { value } = workflow();
    const fixtureIf = String(value.jobs.fixture.if);
    expect(fixtureIf).toContain("inputs.mode == 'fixture'");
    expect(fixtureIf).toContain("inputs.dispatch_source == 'manual'");
    expect(value.jobs.fixture.environment).toBeUndefined();
    const liveIf = String(value.jobs.live.if);
    expect(liveIf).toContain("github.ref == 'refs/heads/main'");
    expect(liveIf).toContain("vars.T37_MONITOR_LIVE_ENABLED == 'true'");
    expect(liveIf).toContain("inputs.mode == 'live'");
    expect(liveIf).toContain("inputs.dispatch_source == 'manual'");
    expect(liveIf).toContain("inputs.dispatch_source == 'external_scheduler'");
    expect(liveIf).toContain("vars.T37_MONITOR_ENABLED == 'true'");
    expect(liveIf).not.toContain("github.event_name == 'schedule'");
  });

  it('valida metadata de dispatch externo antes del monitor y conserva expectativas por variable', () => {
    const { value } = workflow();
    const steps = value.jobs.live.steps as any[];
    const preflight = steps.find((step) => String(step.run).includes('monitor:validate-dispatch'));
    expect(preflight).toBeDefined();
    expect(preflight.if).toContain("inputs.dispatch_source == 'external_scheduler'");
    expect(preflight.env.T37_GITHUB_REF).toContain('github.ref');
    expect(preflight.env.T37_SCHEDULED_SLOT_UTC).toContain('inputs.scheduled_slot_utc');
    expect(preflight.env.T37_CORRELATION_ID).toContain('inputs.correlation_id');
    expect(preflight.env.T37_DISPATCHED_AT_UTC).toContain('inputs.dispatched_at_utc');
    expect(preflight.env.T37_MONITOR_LIVE_ENABLED).toContain('vars.T37_MONITOR_LIVE_ENABLED');
    expect(preflight.env.T37_MONITOR_ENABLED).toContain('vars.T37_MONITOR_ENABLED');

    const live = steps.find((step) => String(step.run).includes('npm run monitor:live'));
    expect(live).toBeDefined();
    expect(live.env.T37_MONITOR_EXPECT_BACKUPS).toContain('vars.T37_MONITOR_EXPECT_BACKUPS');
    expect(live.env.T37_MONITOR_EXPECT_BACKUPS).toContain("|| 'false'");
    expect(live.env.T37_MONITOR_EXPECT_BACKUPS).not.toBe('false');
    expect(live.env.T37_MONITOR_DISPATCH_SOURCE).toContain('inputs.dispatch_source');
    expect(live.env.T37_MONITOR_SCHEDULED_SLOT_UTC).toContain('inputs.scheduled_slot_utc');
    expect(live.env.T37_MONITOR_CORRELATION_ID).toContain('inputs.correlation_id');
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
    expect(text).not.toContain('schedule:');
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
