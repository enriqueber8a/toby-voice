import type { Instrumentation } from "next";

/** Valida las variables de entorno al arrancar el servidor. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getServerEnv } = await import("./lib/env.server");
    getServerEnv();
  }
}

/**
 * Errores de servidor en JSON estructurado (Vercel los indexa). Punto único
 * para conectar Sentry u otro servicio: ver docs/PRODUCCION.md.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  const e = err as Error & { digest?: string };
  console.error(
    JSON.stringify({
      level: "error",
      msg: e.message,
      digest: e.digest,
      path: request.path,
      method: request.method,
      route: context.routePath,
      kind: context.routeType,
    }),
  );
};
