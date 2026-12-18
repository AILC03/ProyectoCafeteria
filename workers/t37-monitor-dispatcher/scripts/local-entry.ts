/* Prueba local Miniflare: no forma parte del Worker desplegable. */
import productionWorker from "../src/index.js";

type LocalEnv = {
  GITHUB_DISPATCH_TOKEN?: string;
  LOCAL_SCENARIO?: string;
};

type CapturedCall = {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
};
type CapturedRun = { calls: CapturedCall[]; logs: string[] } | null;

let lastRun: CapturedRun = null;
const sequencedRuns: Array<Record<string, unknown>> = [];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function headersRecord(input: HeadersInit | undefined): Record<string, string> {
  const record: Record<string, string> = {};
  if (!input) return record;
  new Headers(input).forEach((value, key) => {
    record[key] = value;
  });
  return record;
}

export default {
  async scheduled(
    controller: { cron: string; scheduledTime: number },
    env: LocalEnv,
  ) {
    const calls: CapturedCall[] = [];
    const logs: string[] = [];
    const scenario = env.LOCAL_SCENARIO ?? "accepted_200";
    const normalizedSlot = new Date(
      Math.floor(controller.scheduledTime / 60_000) * 60_000,
    )
      .toISOString()
      .replace(".000Z", "Z");
    const originalFetch = globalThis.fetch;
    const originalLog = console.log;

    console.log = (value?: unknown) => {
      logs.push(typeof value === "string" ? value : JSON.stringify(value));
    };
    globalThis.fetch = (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const headers = headersRecord(init?.headers);
      calls.push({
        url,
        method,
        headers,
        ...(typeof init?.body === "string" ? { body: init.body } : {}),
      });
      if (method === "GET") {
        if (scenario === "preflight_429")
          return new Response("rate limited", { status: 429 });
        if (scenario === "deduplicated") {
          return json({
            workflow_runs: [
              {
                id: 777,
                event: "workflow_dispatch",
                head_branch: "main",
                display_title: `T37 external monitor ${normalizedSlot}`,
              },
            ],
          });
        }
        if (scenario === "sequential_same_slot" && sequencedRuns.length > 0) {
          return json({ workflow_runs: sequencedRuns });
        }
        return json({ workflow_runs: [] });
      }
      if (method === "POST") {
        if (scenario === "dispatch_500")
          return new Response("server error", { status: 500 });
        if (scenario === "accepted_204")
          return new Response(null, { status: 204 });
        if (scenario === "sequential_same_slot") {
          const runId = 9000 + sequencedRuns.length + 1;
          sequencedRuns.push({
            id: runId,
            event: "workflow_dispatch",
            head_branch: "main",
            display_title: `T37 external monitor ${normalizedSlot}`,
          });
          return json({ workflow_run_id: runId }, 200);
        }
        return json({ workflow_run_id: 4242 }, 200);
      }
      return new Response("unexpected", { status: 405 });
    }) as typeof fetch;

    try {
      await productionWorker.scheduled(controller, env);
    } finally {
      globalThis.fetch = originalFetch;
      console.log = originalLog;
      lastRun = { calls, logs };
    }
  },

  async fetch(): Promise<Response> {
    return json({ run: lastRun });
  },
};
