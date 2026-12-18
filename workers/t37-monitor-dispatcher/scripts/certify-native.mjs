// Certificación nativa del dispatcher en Miniflare/workerd con fetch nativo.
// Construye el bundle real de producción y NO sustituye globalThis.fetch:
// todas las salidas se interceptan con outboundService y usan token sintético.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const TEST_TOKEN = "github_pat_LOCAL_CERTIFICATION_ONLY";
const CRON = "7,37 * * * *";
const OBSERVED_MS = 1797575851000;
const OBSERVED_SLOT = "2026-12-18T06:37:00Z";
const OBSERVED_CORRELATION = "t37-20261218T063700Z";
const OBSERVED_SCHEDULED_UTC = "2026-12-18T06:37:31.000Z";
const EXPECTED_GET_URL =
  "https://api.github.com/repos/AILC03/ProyectoCafeteria/actions/workflows/t37-external-monitor.yml/runs?event=workflow_dispatch&branch=main&per_page=100";
const EXPECTED_POST_URL =
  "https://api.github.com/repos/AILC03/ProyectoCafeteria/actions/workflows/t37-external-monitor.yml/dispatches";

function buildProductionBundle() {
  const wranglerBin = join(root, "node_modules", "wrangler", "bin", "wrangler.js");
  try {
    execFileSync(
      process.execPath,
      [wranglerBin, "deploy", "--dry-run", "--outdir", "dist"],
      { cwd: root, stdio: ["ignore", "pipe", "pipe"] },
    );
  } catch (error) {
    const stdout = error?.stdout?.toString?.() ?? "";
    const stderr = error?.stderr?.toString?.() ?? "";
    throw new Error(`No se pudo construir el bundle de producción: ${stdout}\n${stderr}`);
  }
  const bundlePath = join(root, "dist", "index.js");
  const bytes = readFileSync(bundlePath);
  const bundle = {
    path: bundlePath,
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
  return { bundlePath, bundle };
}

function parseDispatcherLogs(stdoutText) {
  const logs = [];
  for (const line of stdoutText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.includes('"event":"t37_monitor_dispatch"')) continue;
    logs.push(JSON.parse(trimmed));
  }
  return logs;
}

async function withCapturedStdout(fn, expectedLogs = 1) {
  const originalOut = process.stdout.write.bind(process.stdout);
  const originalErr = process.stderr.write.bind(process.stderr);
  let capturedOut = "";
  let capturedErr = "";
  process.stdout.write = (chunk) => {
    capturedOut += chunk.toString();
    return true;
  };
  process.stderr.write = (chunk) => {
    capturedErr += chunk.toString();
    return true;
  };
  try {
    const result = await fn();
    const deadline = Date.now() + 1000;
    while (parseDispatcherLogs(capturedOut).length < expectedLogs && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    const fullOutput = `${capturedOut}\n${capturedErr}`;
    if (fullOutput.includes(TEST_TOKEN)) {
      throw new Error("Synthetic token leaked in captured runtime output");
    }
    return { result, logs: parseDispatcherLogs(capturedOut), fullOutput };
  } finally {
    process.stdout.write = originalOut;
    process.stderr.write = originalErr;
  }
}

function makeResponse(status, body = null, headers = {}) {
  if (body === null) return new Response(null, { status, headers });
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

async function runNativeCase({ bundlePath, handler, scheduledTime = OBSERVED_MS, cron = CRON }) {
  const calls = [];
  const outboundService = async (request) => {
    calls.push({
      url: request.url,
      method: request.method,
      authorization: request.headers.get("authorization"),
      apiVersion: request.headers.get("x-github-api-version"),
    });
    return handler(request, calls);
  };
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: bundlePath,
      compatibilityDate: "2026-12-17",
      compatibilityFlags: [],
      bindings: { GITHUB_DISPATCH_TOKEN: TEST_TOKEN },
      outboundService,
    }),
  );
  try {
    const worker = await mf.getWorker();
    return await withCapturedStdout(async () => {
      const scheduled = await worker.scheduled({ cron, scheduledTime });
      return { scheduled, calls: [...calls] };
    });
  } finally {
    await mf.dispose();
  }
}

async function runNativeTransportError({ bundlePath, failOn }) {
  const calls = [];
  const outboundService = {
    node: (req, res) => {
      calls.push({ method: req.method });
      if (req.method === failOn) {
        req.socket.destroy();
        return;
      }
      const body = JSON.stringify(
        req.method === "GET" ? { workflow_runs: [] } : { workflow_run_id: 9100 },
      );
      res.writeHead(200, {
        "content-type": "application/json",
        "content-length": Buffer.byteLength(body),
      });
      res.end(body);
    },
  };
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: bundlePath,
      compatibilityDate: "2026-12-17",
      compatibilityFlags: [],
      bindings: { GITHUB_DISPATCH_TOKEN: TEST_TOKEN },
      outboundService,
    }),
  );
  try {
    const worker = await mf.getWorker();
    return await withCapturedStdout(async () => {
      const scheduled = await worker.scheduled({ cron: CRON, scheduledTime: OBSERVED_MS });
      return { scheduled, calls: [...calls] };
    });
  } finally {
    await mf.dispose();
  }
}

function assertAuthorizedCalls(calls, expectedMethods) {
  assert.deepEqual(
    calls.map((call) => call.method),
    expectedMethods,
  );
  expectedMethods.forEach((method, index) => {
    assert.equal(calls[index].url, method === "GET" ? EXPECTED_GET_URL : EXPECTED_POST_URL);
    assert.equal(calls[index].authorization, `Bearer ${TEST_TOKEN}`);
    assert.equal(calls[index].apiVersion, "2026-03-10");
  });
}

function assertNoTokenLeak(logs) {
  for (const entry of logs) {
    assert.equal(JSON.stringify(entry).includes(TEST_TOKEN), false);
  }
}

export async function runNativeWorkerdCertification() {
  const { bundlePath, bundle } = buildProductionBundle();
  const checks = [];
  const check = (name, fn) => {
    fn();
    checks.push({ name, outcome: "PASS" });
  };

  check("native_bundle_built_for_tests", () => {
    assert.ok(bundle.bytes > 0);
    assert.match(bundle.sha256, /^[0-9a-f]{64}$/);
  });

  // Caso principal: timestamp real observado, fetch nativo, redirect manual.
  const accepted = await runNativeCase({
    bundlePath,
    handler: (_request, calls) => {
      if (calls.length === 1) return makeResponse(200, { workflow_runs: [] });
      return makeResponse(200, { workflow_run_id: 9001 });
    },
  });
  check("native_accepted_observed_timestamp", () => {
    assert.deepEqual(accepted.result.scheduled, { outcome: "ok", noRetry: false });
    assertAuthorizedCalls(accepted.result.calls, ["GET", "POST"]);
    assert.equal(accepted.logs.length, 1);
    const log = accepted.logs[0];
    assert.equal(log.scheduled_slot_utc, OBSERVED_SLOT);
    assert.equal(log.correlation_id, OBSERVED_CORRELATION);
    assert.equal(log.scheduled_time_ms, OBSERVED_MS);
    assert.equal(log.scheduled_time_utc, OBSERVED_SCHEDULED_UTC);
    assert.equal(log.outcome, "accepted");
    assert.equal(log.code, "DISPATCH_ACCEPTED");
    assert.equal(log.http_status, 200);
    assert.equal(log.workflow_run_id, 9001);
    assert.equal(JSON.stringify(log).includes("INVALID_SCHEDULED_TIME"), false);
    assert.equal(JSON.stringify(log).includes("PREFLIGHT_NETWORK_ERROR"), false);
    assert.equal(JSON.stringify(log).includes("TypeError"), false);
    assertNoTokenLeak(accepted.logs);
  });

  // Reconciliación con run existente.
  const dedup = await runNativeCase({
    bundlePath,
    handler: () =>
      makeResponse(200, {
        workflow_runs: [
          {
            id: 777,
            event: "workflow_dispatch",
            head_branch: "main",
            display_title: `T37 external monitor ${OBSERVED_SLOT}`,
          },
        ],
      }),
  });
  check("native_reconciliation_existing_run", () => {
    assertAuthorizedCalls(dedup.result.calls, ["GET"]);
    assert.equal(dedup.logs[0].outcome, "deduplicated");
    assert.equal(dedup.logs[0].existing_run_id, 777);
    assertNoTokenLeak(dedup.logs);
  });

  // Matriz nativa de redirecciones 3xx (GET y POST).
  const redirectCases = [
    { status: 301, location: EXPECTED_GET_URL, label: "same_domain" },
    { status: 302, location: "https://evil.example/redirect", label: "external_domain" },
    { status: 303, location: "/redirected-target", label: "relative_location" },
    { status: 307, location: undefined, label: "missing_location" },
    { status: 308, location: "http://[::1", label: "invalid_location" },
    {
      status: 302,
      location: "https://api.github.com/repos/AILC03/ProyectoCafeteria/actions/workflows/other.yml/runs",
      label: "different_path",
    },
  ];
  for (const item of redirectCases) {
    const makeRedirect = () =>
      makeResponse(item.status, null, item.location ? { Location: item.location } : {});

    const preflightRedirect = await runNativeCase({
      bundlePath,
      handler: (request) => {
        if (request.url === EXPECTED_GET_URL) return makeRedirect();
        return makeResponse(200, { workflow_runs: [] });
      },
    });
    check(`native_preflight_redirect_${item.status}_${item.label}`, () => {
      assert.equal(preflightRedirect.result.calls.length, 1);
      assertAuthorizedCalls(preflightRedirect.result.calls, ["GET"]);
      assert.equal(preflightRedirect.logs[0].outcome, "failed");
      assert.equal(preflightRedirect.logs[0].code, "PREFLIGHT_UNEXPECTED_STATUS");
      assert.equal(preflightRedirect.logs[0].http_status, item.status);
      assert.equal(preflightRedirect.logs[0].ambiguous, undefined);
      assertNoTokenLeak(preflightRedirect.logs);
    });

    const dispatchRedirect = await runNativeCase({
      bundlePath,
      handler: (request) => {
        if (request.url === EXPECTED_GET_URL) return makeResponse(200, { workflow_runs: [] });
        if (request.url === EXPECTED_POST_URL) return makeRedirect();
        return makeResponse(200, { workflow_run_id: 999 });
      },
    });
    check(`native_dispatch_redirect_${item.status}_${item.label}`, () => {
      assert.equal(dispatchRedirect.result.calls.length, 2);
      assertAuthorizedCalls(dispatchRedirect.result.calls, ["GET", "POST"]);
      assert.equal(dispatchRedirect.logs[0].outcome, "failed");
      assert.equal(dispatchRedirect.logs[0].code, "DISPATCH_UNEXPECTED_STATUS");
      assert.equal(dispatchRedirect.logs[0].http_status, item.status);
      assert.equal(dispatchRedirect.logs[0].ambiguous, undefined);
      assertNoTokenLeak(dispatchRedirect.logs);
    });
  }

  // Errores HTTP en preflight y dispatch.
  const httpErrors = [
    { status: 401, preflight: "PREFLIGHT_UNAUTHORIZED", dispatch: "DISPATCH_UNAUTHORIZED" },
    { status: 403, preflight: "PREFLIGHT_FORBIDDEN", dispatch: "DISPATCH_FORBIDDEN" },
    { status: 429, preflight: "PREFLIGHT_RATE_LIMITED", dispatch: "DISPATCH_RATE_LIMITED" },
    { status: 500, preflight: "PREFLIGHT_SERVER_ERROR", dispatch: "DISPATCH_SERVER_ERROR" },
  ];
  for (const item of httpErrors) {
    const preflight = await runNativeCase({
      bundlePath,
      handler: () => makeResponse(item.status, null),
    });
    check(`native_preflight_http_${item.status}`, () => {
      assertAuthorizedCalls(preflight.result.calls, ["GET"]);
      assert.equal(preflight.logs[0].code, item.preflight);
      assert.equal(preflight.logs[0].http_status, item.status);
      assert.equal(preflight.logs[0].ambiguous, undefined);
      assertNoTokenLeak(preflight.logs);
    });

    const dispatch = await runNativeCase({
      bundlePath,
      handler: (request) => {
        if (request.url === EXPECTED_GET_URL) return makeResponse(200, { workflow_runs: [] });
        return makeResponse(item.status, null);
      },
    });
    check(`native_dispatch_http_${item.status}`, () => {
      assertAuthorizedCalls(dispatch.result.calls, ["GET", "POST"]);
      assert.equal(dispatch.logs[0].code, item.dispatch);
      assert.equal(dispatch.logs[0].http_status, item.status);
      assert.equal(dispatch.logs[0].ambiguous, item.status >= 500 ? true : undefined);
      assertNoTokenLeak(dispatch.logs);
    });
  }

  // Error de transporte simulado en workerd: socket destruido por el handler
  // Node de outboundService (sin red externa ni respuesta HTTP).
  const transportGet = await runNativeTransportError({ bundlePath, failOn: "GET" });
  check("native_transport_error_preflight", () => {
    assert.deepEqual(transportGet.result.calls, [{ method: "GET" }]);
    assert.equal(transportGet.logs[0].code, "PREFLIGHT_NETWORK_ERROR");
    assert.equal(transportGet.logs[0].ambiguous, true);
    assertNoTokenLeak(transportGet.logs);
  });

  const transportPost = await runNativeTransportError({ bundlePath, failOn: "POST" });
  check("native_transport_error_dispatch", () => {
    assert.deepEqual(transportPost.result.calls, [{ method: "GET" }, { method: "POST" }]);
    assert.equal(transportPost.logs[0].code, "DISPATCH_AMBIGUOUS_NETWORK_ERROR");
    assert.equal(transportPost.logs[0].ambiguous, true);
    assertNoTokenLeak(transportPost.logs);
  });

  // Timeout en preflight y dispatch (timeout productivo de 10 s).
  const timeoutGet = await runNativeCase({
    bundlePath,
    handler: () => new Promise(() => {}),
  });
  check("native_timeout_preflight", () => {
    assertAuthorizedCalls(timeoutGet.result.calls, ["GET"]);
    assert.equal(timeoutGet.logs[0].code, "PREFLIGHT_TIMEOUT");
    assert.equal(timeoutGet.logs[0].ambiguous, true);
    assertNoTokenLeak(timeoutGet.logs);
  });

  const timeoutPost = await runNativeCase({
    bundlePath,
    handler: (request) => {
      if (request.url === EXPECTED_GET_URL) return makeResponse(200, { workflow_runs: [] });
      return new Promise(() => {});
    },
  });
  check("native_timeout_dispatch", () => {
    assertAuthorizedCalls(timeoutPost.result.calls, ["GET", "POST"]);
    assert.equal(timeoutPost.logs[0].code, "DISPATCH_AMBIGUOUS_TIMEOUT");
    assert.equal(timeoutPost.logs[0].ambiguous, true);
    assertNoTokenLeak(timeoutPost.logs);
  });

  // Dos eventos secuenciales del mismo slot sobre la misma instancia.
  const sequentialRuns = [];
  const sequentialCalls = [];
  const sequentialMf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: bundlePath,
      compatibilityDate: "2026-12-17",
      compatibilityFlags: [],
      bindings: { GITHUB_DISPATCH_TOKEN: TEST_TOKEN },
      outboundService: async (request) => {
        sequentialCalls.push({ url: request.url, method: request.method });
        if (request.method === "GET") {
          return makeResponse(200, { workflow_runs: sequentialRuns });
        }
        sequentialRuns.push({
          id: 9001,
          event: "workflow_dispatch",
          head_branch: "main",
          display_title: `T37 external monitor ${OBSERVED_SLOT}`,
        });
        return makeResponse(200, { workflow_run_id: 9001 });
      },
    }),
  );
  let sequential;
  try {
    const worker = await sequentialMf.getWorker();
    sequential = await withCapturedStdout(async () => {
      const first = await worker.scheduled({ cron: CRON, scheduledTime: OBSERVED_MS });
      const second = await worker.scheduled({ cron: CRON, scheduledTime: OBSERVED_MS });
      return { first, second };
    }, 2);
  } finally {
    await sequentialMf.dispose();
  }
  check("native_sequential_same_slot_no_duplicate", () => {
    assert.deepEqual(sequential.result.first, { outcome: "ok", noRetry: false });
    assert.deepEqual(sequential.result.second, { outcome: "ok", noRetry: false });
    assert.deepEqual(
      sequentialCalls.map((call) => call.method),
      ["GET", "POST", "GET"],
    );
    assert.equal(sequentialCalls.filter((call) => call.method === "POST").length, 1);
    assert.equal(sequential.logs.length, 2);
    assert.equal(sequential.logs[0].outcome, "accepted");
    assert.equal(sequential.logs[1].outcome, "deduplicated");
    assert.equal(sequential.logs[1].existing_run_id, 9001);
    assertNoTokenLeak(sequential.logs);
  });

  // Evento temporal inválido: minuto no programado, sin solicitudes externas.
  const invalidTemporal = await runNativeCase({
    bundlePath,
    scheduledTime: Date.parse("2026-12-18T06:38:00Z"),
    handler: () => makeResponse(200, { workflow_runs: [] }),
  });
  check("native_invalid_temporal_event_no_request", () => {
    assert.equal(invalidTemporal.result.calls.length, 0);
    assert.equal(invalidTemporal.logs[0].outcome, "failed");
    assert.equal(invalidTemporal.logs[0].code, "INVALID_SCHEDULED_SLOT");
    assertNoTokenLeak(invalidTemporal.logs);
  });

  return { checks, bundle };
}
