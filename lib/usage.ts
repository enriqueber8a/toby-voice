import "server-only";
import type { Db } from "@/lib/business-data";
import { toLocalDate, zonedToUtc } from "@/lib/time";

/**
 * Uso y costo por negocio (Fase 7). Los minutos se cuentan con la duración que
 * reporta ElevenLabs en el webhook post-llamada.
 */
export const PLAN_MINUTES: Record<string, number> = { trial: 60, basico: 300, pro: 1000 };

export type Usage = { minutes: number; calls: number; credits: number; limit: number; ratio: number };

export function monthStartUtc(tz: string, now = new Date()): Date {
  return zonedToUtc(`${toLocalDate(now, tz).slice(0, 8)}01`, 0, tz);
}

export async function monthUsage(db: Db, business: { id: string; timezone: string; monthly_minutes_limit: number }, now = new Date()): Promise<Usage> {
  const { data, error } = await db
    .from("calls")
    .select("duration_s, cost_credits")
    .eq("business_id", business.id)
    .gte("started_at", monthStartUtc(business.timezone, now).toISOString());
  if (error) throw new Error(`Error al calcular uso: ${error.message}`);
  const seconds = data.reduce((s, c) => s + (c.duration_s ?? 0), 0);
  const minutes = Math.ceil(seconds / 60);
  const limit = business.monthly_minutes_limit;
  return {
    minutes,
    calls: data.length,
    credits: data.reduce((s, c) => s + (c.cost_credits ?? 0), 0),
    limit,
    ratio: limit > 0 ? minutes / limit : 0,
  };
}

/** Modo del agente según el uso: al pasar el límite solo toma recados y transfiere. */
export function serviceMode(u: Pick<Usage, "ratio" | "limit">): "normal" | "solo_recados" {
  return u.limit > 0 && u.ratio >= 1 ? "solo_recados" : "normal";
}

const cache = new Map<string, { at: number; usage: Usage }>();
export async function cachedMonthUsage(db: Db, business: { id: string; timezone: string; monthly_minutes_limit: number }) {
  const hit = cache.get(business.id);
  if (hit && Date.now() - hit.at < 60_000) return hit.usage;
  const usage = await monthUsage(db, business);
  cache.set(business.id, { at: Date.now(), usage });
  return usage;
}
