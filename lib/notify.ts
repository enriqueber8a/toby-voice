import "server-only";

/**
 * Puntos de extensión para mensajería (Fase 6). Las tools los llaman después
 * de responder al agente (con `after()`), así no agregan latencia a la llamada.
 * La implementación real vive en lib/messaging.ts.
 */
export type BookingEvent = { businessId: string; appointmentId: string };
export type MessageEvent = { businessId: string; messageId: string };
export type CallAlertEvent = { businessId: string; callId: string };

type Handlers = {
  bookingCreated: (e: BookingEvent) => Promise<void>;
  bookingCancelled: (e: BookingEvent) => Promise<void>;
  messageTaken: (e: MessageEvent) => Promise<void>;
  callAlert: (e: CallAlertEvent) => Promise<void>;
};

const noop = async () => {};
const handlers: Handlers = { bookingCreated: noop, bookingCancelled: noop, messageTaken: noop, callAlert: noop };

export function registerNotifyHandlers(h: Partial<Handlers>) {
  Object.assign(handlers, h);
}

async function safe(fn: () => Promise<void>, what: string) {
  try {
    await fn();
  } catch (err) {
    console.error(`[notify] ${what} falló`, err);
  }
}

export const notify = {
  bookingCreated: (e: BookingEvent) => safe(() => handlers.bookingCreated(e), "bookingCreated"),
  bookingCancelled: (e: BookingEvent) => safe(() => handlers.bookingCancelled(e), "bookingCancelled"),
  messageTaken: (e: MessageEvent) => safe(() => handlers.messageTaken(e), "messageTaken"),
  callAlert: (e: CallAlertEvent) => safe(() => handlers.callAlert(e), "callAlert"),
};
