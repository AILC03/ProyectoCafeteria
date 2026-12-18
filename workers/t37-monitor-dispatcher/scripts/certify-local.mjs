import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { runNativeWorkerdCertification } from "./certify-native.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const TEST_TOKEN = "github_pat_LOCAL_CERTIFICATION_ONLY";
const SLOT_MS = Date.parse("2026-12-17T04:07:00Z");
const OBSERVED_SCHEDULED_TIME_MS = 1797572233000;
const OBSERVED_NORMALIZED_SLOT = "2026-12-18T05:37:00Z";
const OBSERVED_CORRELATION_ID = "t37-20261218T053700Z";

function loadConfig() {
  const raw = readFileSync(join(root, "wrangler.jsonc"), "utf8");
  return JSON.parse(raw.replace(/,\s*([}\]])/g, "$1"));
}

async function runScenario({
  scenario,
  cron = "7,37 * * * *",
  scriptPath = "dist-local/local-entry.js",
  scheduledTime = SLOT_MS,
}) {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: join(root, scriptPath),
      compatibilityDate: "2026-12-17",
      bindings: {
        GITHUB_DISPATCH_TOKEN: TEST_TOKEN,
        LOCAL_SCENARIO: scenario,
      },
    }),
  );
  try {
    const worker = await mf.getWorker();
    const scheduled = await worker.scheduled({ cron, scheduledTime });
    const response = await worker.fetch("https://local.invalid/state");
    const state = await response.json();
    return { scheduled, state };
  } finally {
    await mf.dispose();
  }
}

async function runSequentialSameSlot() {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: join(root, "dist-local/local-entry.js"),
      compatibilityDate: "2026-12-17",
      bindings: {
        GITHUB_DISPATCH_TOKEN: TEST_TOKEN,
        LOCAL_SCENARIO: "sequential_same_slot",
      },
    }),
  );
  try {
    const worker = await mf.getWorker();
    const scheduled1 = await worker.scheduled({
      cron: "7,37 * * * *",
      scheduledTime: OBSERVED_SCHEDULED_TIME_MS,
    });
    const state1 = await (
      await worker.fetch("https://local.invalid/state")
    ).json();
    const scheduled2 = await worker.scheduled({
      cron: "7,37 * * * *",
      scheduledTime: OBSERVED_SCHEDULED_TIME_MS,
    });
    const state2 = await (
      await worker.fetch("https://local.invalid/state")
    ).json();
    return { scheduled1, state1, scheduled2, state2 };
  } finally {
    await mf.dispose();
  }
}

const checks = [];
const check = (name, fn) => {
  try {
    fn();
    checks.push({ name, outcome: "PASS" });
  } catch (error) {
    checks.push({
      name,
      outcome: "FAIL",
      detail: String(error?.message ?? error),
    });
    throw error;
  }
};

const config = loadConfig();
check("config_worker_free_scheduled_only", () => {
  assert.equal(config.name, "coffees-pos-qa-monitor-dispatcher");
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.deepEqual(config.triggers, { crons: ["7,37 * * * *"] });
  assert.equal(config.route, undefined);
  assert.equal(config.routes, undefined);
  assert.equal(config.vars, undefined);
  assert.equal(config.r2_buckets, undefined);
  assert.equal(config.kv_namespaces, undefined);
  assert.equal(config.durable_objects, undefined);
});

const bundle = readFileSync(join(root, "dist-local/local-entry.js"), "utf8");
check("bundle_without_test_token_or_node_builtins", () => {
  assert.equal(bundle.includes(TEST_TOKEN), false);
  assert.equal(/from ["']node:|require\(["']node:/.test(bundle), false);
  assert.equal(
    /HC_PING|HEALTHCHECKS_URL|R2_ACCESS_KEY|DATABASE_URL/.test(bundle),
    false,
  );
});

const accepted200 = await runScenario({ scenario: "accepted_200" });
check("accepted_200_dispatch", () => {
  assert.deepEqual(accepted200.scheduled, { outcome: "ok", noRetry: false });
  assert.equal(accepted200.state.run.calls.length, 2);
  const [preflight, dispatch] = accepted200.state.run.calls;
  assert.equal(
    preflight.url,
    "https://api.github.com/repos/AILC03/ProyectoCafeteria/actions/workflows/t37-external-monitor.yml/runs?event=workflow_dispatch&branch=main&per_page=100",
  );
  assert.equal(preflight.method, "GET");
  assert.equal(preflight.headers.authorization, `Bearer ${TEST_TOKEN}`);
  assert.equal(preflight.headers["x-github-api-version"], "2026-03-10");
  assert.equal(
    dispatch.url,
    "https://api.github.com/repos/AILC03/ProyectoCafeteria/actions/workflows/t37-external-monitor.yml/dispatches",
  );
  assert.equal(dispatch.method, "POST");
  assert.equal(dispatch.headers["content-type"], "application/json");
  const body = JSON.parse(dispatch.body);
  assert.deepEqual(body, {
    ref: "main",
    inputs: {
      mode: "live",
      dispatch_source: "external_scheduler",
      scheduled_slot_utc: "2026-12-17T04:07:00Z",
      correlation_id: "t37-20261217T040700Z",
      dispatched_at_utc: body.inputs.dispatched_at_utc,
    },
  });
  assert.match(
    body.inputs.dispatched_at_utc,
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
  );
  const logs = accepted200.state.run.logs.join("\n");
  assert.match(logs, /"outcome":"accepted"/);
  assert.match(logs, /"code":"DISPATCH_ACCEPTED"/);
  assert.equal(logs.includes(TEST_TOKEN), false);
  assert.equal(logs.includes("hc-ping"), false);
});

const observedScheduledTime = await runScenario({
  scenario: "accepted_200",
  scheduledTime: OBSERVED_SCHEDULED_TIME_MS,
});
check("observed_scheduled_time_normalized_dispatch", () => {
  assert.deepEqual(observedScheduledTime.scheduled, {
    outcome: "ok",
    noRetry: false,
  });
  assert.equal(observedScheduledTime.state.run.calls.length, 2);
  const [preflight, dispatch] = observedScheduledTime.state.run.calls;
  assert.equal(preflight.method, "GET");
  assert.equal(dispatch.method, "POST");
  const body = JSON.parse(dispatch.body);
  assert.equal(body.ref, "main");
  assert.equal(body.inputs.mode, "live");
  assert.equal(body.inputs.dispatch_source, "external_scheduler");
  assert.equal(body.inputs.scheduled_slot_utc, OBSERVED_NORMALIZED_SLOT);
  assert.equal(body.inputs.correlation_id, OBSERVED_CORRELATION_ID);
  assert.match(
    body.inputs.dispatched_at_utc,
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
  );
  const logs = observedScheduledTime.state.run.logs.join("\n");
  assert.match(logs, /"outcome":"accepted"/);
  assert.match(logs, /"code":"DISPATCH_ACCEPTED"/);
  assert.match(logs, new RegExp(`"scheduled_slot_utc":"${OBSERVED_NORMALIZED_SLOT}"`));
  assert.match(logs, /"scheduled_time_ms":1797572233000/);
  assert.match(logs, /"scheduled_time_utc":"2026-12-18T05:37:13.000Z"/);
  assert.equal(logs.includes(TEST_TOKEN), false);
});

const sequentialSameSlot = await runSequentialSameSlot();
check("sequential_same_slot_no_duplicate", () => {
  assert.deepEqual(sequentialSameSlot.scheduled1, {
    outcome: "ok",
    noRetry: false,
  });
  assert.deepEqual(sequentialSameSlot.scheduled2, {
    outcome: "ok",
    noRetry: false,
  });
  assert.equal(sequentialSameSlot.state1.run.calls.length, 2);
  assert.equal(sequentialSameSlot.state1.run.calls[1].method, "POST");
  assert.match(
    sequentialSameSlot.state1.run.logs.join("\n"),
    /"outcome":"accepted"/,
  );
  assert.equal(sequentialSameSlot.state2.run.calls.length, 1);
  assert.equal(sequentialSameSlot.state2.run.calls[0].method, "GET");
  const logs2 = sequentialSameSlot.state2.run.logs.join("\n");
  assert.match(logs2, /"outcome":"deduplicated"/);
  assert.match(logs2, /"existing_run_id":9001/);
  assert.equal(logs2.includes(TEST_TOKEN), false);
});

const accepted204 = await runScenario({ scenario: "accepted_204" });
check("accepted_204_dispatch", () => {
  assert.equal(accepted204.state.run.calls.length, 2);
  assert.match(accepted204.state.run.logs.join("\n"), /"http_status":204/);
  assert.equal(
    accepted204.state.run.logs.join("\n").includes(TEST_TOKEN),
    false,
  );
});

const deduplicated = await runScenario({ scenario: "deduplicated" });
check("deduplicated_existing_slot", () => {
  assert.equal(deduplicated.state.run.calls.length, 1);
  assert.equal(deduplicated.state.run.calls[0].method, "GET");
  const logs = deduplicated.state.run.logs.join("\n");
  assert.match(logs, /"outcome":"deduplicated"/);
  assert.match(logs, /"existing_run_id":777/);
  assert.equal(logs.includes(TEST_TOKEN), false);
});

const preflight429 = await runScenario({ scenario: "preflight_429" });
check("preflight_rate_limit_fail_closed", () => {
  assert.equal(preflight429.state.run.calls.length, 1);
  assert.equal(preflight429.state.run.calls[0].method, "GET");
  const logs = preflight429.state.run.logs.join("\n");
  assert.match(logs, /"code":"PREFLIGHT_RATE_LIMITED"/);
  assert.equal(logs.includes(TEST_TOKEN), false);
});

const dispatch500 = await runScenario({ scenario: "dispatch_500" });
check("dispatch_5xx_ambiguous_no_retry", () => {
  assert.equal(dispatch500.state.run.calls.length, 2);
  assert.equal(
    dispatch500.state.run.calls.filter((c) => c.method === "POST").length,
    1,
  );
  const logs = dispatch500.state.run.logs.join("\n");
  assert.match(logs, /"code":"DISPATCH_SERVER_ERROR"/);
  assert.match(logs, /"ambiguous":true/);
  assert.equal(logs.includes(TEST_TOKEN), false);
});

const unexpectedCron = await runScenario({
  scenario: "accepted_200",
  cron: "*/30 * * * *",
});
check("unexpected_cron_no_dispatch", () => {
  assert.equal(unexpectedCron.state.run.calls.length, 0);
  assert.match(
    unexpectedCron.state.run.logs.join("\n"),
    /"code":"UNEXPECTED_CRON"/,
  );
});

// Construye el bundle real con Wrangler y ejecuta la certificación nativa en
// Miniflare/workerd con fetch nativo y outboundService interceptado.
const native = await runNativeWorkerdCertification();
checks.push(...native.checks);

const production = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    scriptPath: join(root, "dist/index.js"),
    compatibilityDate: "2026-12-17",
    bindings: { GITHUB_DISPATCH_TOKEN: TEST_TOKEN },
  }),
);
try {
  const worker = await production.getWorker();
  await assert.rejects(async () => {
    const response = await worker.fetch("https://public.invalid/");
    if (response.status >= 500) throw new Error(`HTTP ${response.status}`);
    assert.fail(`unexpected public HTTP ${response.status}`);
  }, /./);
  checks.push({
    name: "production_worker_has_no_public_fetch_handler",
    outcome: "PASS",
  });
} finally {
  await production.dispose();
}

console.log(
  JSON.stringify(
    {
      event: "t37_corr_5b_miniflare_certification",
      outcome: "PASS",
      runtime: "miniflare-local",
      native_runtime: "workerd with native fetch + intercepted outboundService",
      native_bundle: {
        entrypoint: "dist/index.js",
        bytes: native.bundle.bytes,
        sha256: native.bundle.sha256,
      },
      checks,
      scenario_calls: {
        accepted_200: accepted200.state.run.calls.length,
        observed_scheduled_time: observedScheduledTime.state.run.calls.length,
        sequential_same_slot_first: sequentialSameSlot.state1.run.calls.length,
        sequential_same_slot_second: sequentialSameSlot.state2.run.calls.length,
        accepted_204: accepted204.state.run.calls.length,
        deduplicated: deduplicated.state.run.calls.length,
        preflight_429: preflight429.state.run.calls.length,
        dispatch_500: dispatch500.state.run.calls.length,
        unexpected_cron: unexpectedCron.state.run.calls.length,
      },
    },
    null,
    2,
  ),
);
