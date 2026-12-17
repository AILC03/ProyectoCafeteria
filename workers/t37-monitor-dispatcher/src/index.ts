import {
  runScheduledDispatch,
  type DispatcherEnv,
  type ScheduledControllerLike,
} from "./dispatcher.js";

/**
 * Worker de solo Cron Trigger. No se exporta un handler `fetch`: este Worker
 * no ofrece endpoints HTTP de dispatch ni reutiliza el Worker del frontend.
 */
export default {
  async scheduled(
    controller: ScheduledControllerLike,
    env: DispatcherEnv,
  ): Promise<void> {
    try {
      await runScheduledDispatch({ controller, env });
    } catch {
      // No se relanza para evitar reintentos automáticos ambiguos. El fallo
      // queda registrado de forma saneada; Healthchecks.io detectará la
      // ausencia de señales del monitor real.
      try {
        console.log(
          JSON.stringify({
            event: "t37_monitor_dispatch",
            at: new Date().toISOString(),
            outcome: "failed",
            code: "DISPATCHER_UNHANDLED_ERROR",
          }),
        );
      } catch {
        // El handler no debe fallar por logging.
      }
    }
  },
};
