import "server-only";
import type { Db } from "@/lib/business-data";
import { sendAppointmentMessage, type MessageSender } from "@/lib/messaging";

/**
 * Recordatorios 24 h y 2 h antes (sección 7). El cron corre cada 15 min; las
 * ventanas se traslapan un poco para no perder citas y el índice único de
 * notifications evita mandar dos veces.
 */
const WINDOWS = [
  { kind: "reminder_24h" as const, fromMin: 23 * 60, toMin: 25 * 60 },
  { kind: "reminder_2h" as const, fromMin: 100, toMin: 140 },
];

export async function runReminders(db: Db, sender: MessageSender, now = new Date()) {
  const summary = { sent: 0, skipped: 0, failed: 0 };
  for (const w of WINDOWS) {
    const from = new Date(now.getTime() + w.fromMin * 60_000).toISOString();
    const to = new Date(now.getTime() + w.toMin * 60_000).toISOString();
    const { data, error } = await db
      .from("appointments")
      .select("id, business_id")
      .in("status", ["booked", "confirmed"])
      .gte("starts_at", from)
      .lt("starts_at", to)
      .limit(500);
    if (error) throw new Error(`Error al buscar citas: ${error.message}`);
    for (const a of data) {
      // El de 2 h no se manda si la cita se creó hace menos de 3 h (acaba de recibir la confirmación).
      const r = await sendAppointmentMessage(db, sender, a.business_id, a.id, w.kind);
      summary[r]++;
    }
  }
  return summary;
}
