import "server-only";
import { parseServerEnv, type ServerEnv } from "./env";

let cached: ServerEnv | undefined;

/** Variables de servidor validadas. Nunca importar desde componentes cliente. */
export function getServerEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}

type OptionalKey = {
  [K in keyof ServerEnv]: undefined extends ServerEnv[K] ? K : never;
}[keyof ServerEnv];

export class MissingEnvError extends Error {
  constructor(public readonly keys: string[]) {
    super(`Faltan variables de entorno: ${keys.join(", ")}`);
    this.name = "MissingEnvError";
  }
}

/** Exige variables opcionales en el momento de usar una integración. */
export function requireServerEnv<K extends OptionalKey>(
  ...keys: K[]
): { [P in K]: NonNullable<ServerEnv[P]> } {
  const env = getServerEnv();
  const missing = keys.filter((k) => !env[k]);
  if (missing.length > 0) throw new MissingEnvError(missing);
  return Object.fromEntries(keys.map((k) => [k, env[k]])) as { [P in K]: NonNullable<ServerEnv[P]> };
}

/** Solo para pruebas. */
export function resetServerEnvCache() {
  cached = undefined;
}
