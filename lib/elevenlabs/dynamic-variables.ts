import type { BusinessContext } from "@/lib/business-data";
import { spokenPrice, weekdayName } from "@/lib/speech";
import { formatLocalTime, localParts, toLocalDate } from "@/lib/time";
import { hoursToday, servicesList } from "@/lib/tools/handlers-shared";

/**
 * Variables dinámicas del agente (sección 6.2). Todas deben existir siempre
 * (ElevenLabs exige que el webhook de inicio devuelva cada variable definida).
 */
export type DynamicVariables = {
  business_name: string;
  business_id: string;
  greeting: string;
  today_date: string;
  now_time: string;
  timezone: string;
  hours_today: string;
  address: string;
  transfer_phone: string;
  caller_phone: string;
  customer_name: string;
  customer_last_service: string;
  services_list: string;
  staff_list: string;
  policies: string;
  tone: string;
  recording_notice: string;
  service_mode: "normal" | "solo_recados";
};

export const DYNAMIC_VARIABLE_NAMES: (keyof DynamicVariables)[] = [
  "business_name", "business_id", "greeting", "today_date", "now_time", "timezone", "hours_today", "address",
  "transfer_phone", "caller_phone", "customer_name", "customer_last_service", "services_list", "staff_list",
  "policies", "tone", "recording_notice", "service_mode",
];

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export const RECORDING_NOTICE = 'Al inicio de la llamada, después del saludo, avisa: "Esta llamada puede ser grabada para mejorar el servicio."';

export function defaultGreeting(businessName: string): string {
  return `¡Hola! Gracias por llamar a ${businessName}, te atiende Toby. ¿En qué te puedo ayudar?`;
}

export function buildDynamicVariables(
  ctx: BusinessContext,
  opts: {
    now: Date;
    callerPhone?: string | null;
    customer?: { name: string | null; lastService?: string | null } | null;
    serviceMode?: "normal" | "solo_recados";
  },
): DynamicVariables {
  const b = ctx.business;
  const tz = b.timezone;
  const p = localParts(opts.now, tz);
  const name = opts.customer?.name?.trim() ?? "";
  const greeting = name
    ? `¡Hola, ${name.split(" ")[0]}! Gracias por llamar a ${b.name}, te atiende Toby. ¿En qué te puedo ayudar?`
    : (b.greeting?.trim() || defaultGreeting(b.name));

  return {
    business_name: b.name,
    business_id: b.id,
    greeting,
    today_date: `${weekdayName(p.weekday)} ${p.day} de ${MONTHS[p.month - 1]} de ${p.year} (${toLocalDate(opts.now, tz)})`,
    now_time: formatLocalTime(opts.now, tz),
    timezone: tz,
    hours_today: hoursToday(ctx, opts.now),
    address: b.address ?? "sin dirección registrada",
    transfer_phone: b.transfer_phone_e164 ?? "",
    caller_phone: opts.callerPhone ?? "",
    customer_name: name,
    customer_last_service: opts.customer?.lastService ?? "",
    services_list: ctx.services
      .map((s) => `${s.name} (${s.duration_min} min, ${spokenPrice(s.price_mxn === null ? null : Number(s.price_mxn))})`)
      .join("; ") || servicesList(ctx),
    staff_list: ctx.staff.filter((s) => s.active).map((s) => s.name).join(", "),
    policies: b.policies ?? "sin políticas especiales",
    tone: b.tone,
    recording_notice: b.recording_notice ? RECORDING_NOTICE : "No es necesario avisar de grabación.",
    service_mode: opts.serviceMode ?? "normal",
  };
}
