import { describe, expect, it } from "vitest";
import {
  findAllSlots,
  findAvailability,
  intersect,
  isSlotAvailable,
  mergeIntervals,
  windowsForDate,
  type AvailabilityInput,
  type HoursRow,
  type StaffInput,
} from "./availability";
import { formatLocalIso, formatLocalTime, zonedToUtc } from "./time";

const TZ = "America/Tijuana";
// 2026-12-01 es martes (weekday 2). En diciembre Tijuana está en UTC-8.
const TUE = "2026-12-01";
const WED = "2026-12-02";

const at = (date: string, hhmm: string, tz = TZ) => {
  const [h, m] = hhmm.split(":").map(Number);
  return zonedToUtc(date, h! * 60 + m!, tz);
};

const weekHours = (opens: string, closes: string, closedDays: number[] = [0]): HoursRow[] =>
  [0, 1, 2, 3, 4, 5, 6].map((weekday) =>
    closedDays.includes(weekday)
      ? { weekday, opens: null, closes: null, closed: true }
      : { weekday, opens, closes, closed: false },
  );

const chuy: StaffInput = { id: "chuy", name: "Chuy", active: true, serviceIds: ["corte", "fade"], hours: [] };
const beto: StaffInput = {
  id: "beto",
  name: "Beto",
  active: true,
  serviceIds: ["corte"],
  hours: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, opens: "14:00", closes: "18:00" })),
};

function input(overrides: Partial<AvailabilityInput> = {}): AvailabilityInput {
  return {
    timezone: TZ,
    now: at("2026-11-30", "08:00"),
    dateFrom: TUE,
    service: { id: "corte", durationMin: 30, bufferMin: 0 },
    staff: [chuy],
    businessHours: weekHours("10:00", "20:00"),
    closures: [],
    busy: [],
    minNoticeMin: 30,
    granularityMin: 15,
    minGapMin: 0,
    maxSlots: 100,
    ...overrides,
  };
}

const times = (slots: { start: Date }[]) => slots.map((s) => formatLocalTime(s.start, TZ));

describe("utilidades de intervalos", () => {
  it("fusiona tramos traslapados y contiguos", () => {
    expect(mergeIntervals([{ start: 0, end: 10 }, { start: 10, end: 20 }, { start: 30, end: 40 }])).toEqual([
      { start: 0, end: 20 },
      { start: 30, end: 40 },
    ]);
  });

  it("intersecta tramos", () => {
    expect(intersect([{ start: 0, end: 100 }], [{ start: 50, end: 150 }])).toEqual([{ start: 50, end: 100 }]);
    expect(intersect([{ start: 0, end: 10 }], [{ start: 20, end: 30 }])).toEqual([]);
  });

  it("convierte el horario local a UTC", () => {
    const [w] = windowsForDate(weekHours("10:00", "20:00"), TUE, TZ);
    expect(new Date(w!.start).toISOString()).toBe("2026-12-01T18:00:00.000Z");
    expect(new Date(w!.end).toISOString()).toBe("2026-12-02T04:00:00.000Z");
  });
});

describe("findAllSlots: horario básico", () => {
  it("genera slots cada 15 min dentro del horario", () => {
    const slots = findAllSlots(input());
    expect(times(slots).slice(0, 3)).toEqual(["10:00", "10:15", "10:30"]);
    expect(times(slots).at(-1)).toBe("19:30"); // 19:30 + 30 min = cierre
    expect(slots).toHaveLength(39);
  });

  it("un servicio largo termina antes del cierre", () => {
    const slots = findAllSlots(input({ service: { id: "corte", durationMin: 90, bufferMin: 0 } }));
    expect(times(slots).at(-1)).toBe("18:30");
  });

  it("no ofrece nada en un día cerrado (domingo)", () => {
    expect(findAllSlots(input({ dateFrom: "2026-12-06" }))).toEqual([]);
  });

  it("no ofrece nada en un día festivo (cierre)", () => {
    expect(findAllSlots(input({ closures: [TUE] }))).toEqual([]);
  });

  it("respeta un cierre dentro de un rango de varios días", () => {
    const slots = findAllSlots(input({ dateTo: WED, closures: [TUE] }));
    expect(new Set(slots.map((s) => formatLocalIso(s.start, TZ).slice(0, 10)))).toEqual(new Set([WED]));
  });

  it("admite dos tramos el mismo día (cierre para comer)", () => {
    const hours: HoursRow[] = [
      { weekday: 2, opens: "10:00", closes: "13:00" },
      { weekday: 2, opens: "15:00", closes: "18:00" },
    ];
    const t = times(findAllSlots(input({ businessHours: hours })));
    expect(t).toContain("12:30");
    expect(t).not.toContain("12:45"); // terminaría 13:15
    expect(t).not.toContain("14:00");
    expect(t).toContain("15:00");
  });
});

describe("findAllSlots: staff y servicios", () => {
  it("intersecta el horario del staff con el del negocio", () => {
    const slots = findAllSlots(input({ staff: [beto] }));
    expect(times(slots)[0]).toBe("14:00");
    expect(times(slots).at(-1)).toBe("17:30");
  });

  it("el staff que no hace el servicio no aparece", () => {
    const slots = findAllSlots(input({ staff: [beto], service: { id: "fade", durationMin: 45, bufferMin: 0 } }));
    expect(slots).toEqual([]);
  });

  it("el staff inactivo no aparece", () => {
    expect(findAllSlots(input({ staff: [{ ...chuy, active: false }] }))).toEqual([]);
  });

  it("filtra por el staff que pidió el cliente", () => {
    const slots = findAllSlots(input({ staff: [chuy, beto], staffId: "beto" }));
    expect(new Set(slots.map((s) => s.staffId))).toEqual(new Set(["beto"]));
  });

  it("el staff que trabaja un día que el negocio cierra no genera slots", () => {
    const sunday: StaffInput = { ...chuy, hours: [{ weekday: 0, opens: "10:00", closes: "14:00" }] };
    expect(findAllSlots(input({ staff: [sunday], dateFrom: "2026-12-06" }))).toEqual([]);
  });

  it("el staff sin horario propio usa el del negocio", () => {
    expect(times(findAllSlots(input({ staff: [chuy] })))[0]).toBe("10:00");
  });

  it("varios staff a la misma hora generan un slot por cada uno", () => {
    const slots = findAllSlots(input({ staff: [chuy, beto] }));
    expect(slots.filter((s) => formatLocalTime(s.start, TZ) === "14:00").map((s) => s.staffName)).toEqual([
      "Beto",
      "Chuy",
    ]);
  });
});

describe("findAllSlots: citas existentes y buffers", () => {
  it("excluye horarios traslapados con una cita", () => {
    const busy = [{ staffId: "chuy", start: at(TUE, "11:00"), end: at(TUE, "11:30") }];
    const t = times(findAllSlots(input({ busy })));
    expect(t).toContain("10:30"); // termina justo a las 11:00
    expect(t).not.toContain("10:45");
    expect(t).not.toContain("11:00");
    expect(t).not.toContain("11:15");
    expect(t).toContain("11:30");
  });

  it("el buffer del servicio nuevo evita pegarse a la siguiente cita", () => {
    const busy = [{ staffId: "chuy", start: at(TUE, "11:00"), end: at(TUE, "11:30") }];
    const t = times(findAllSlots(input({ busy, service: { id: "corte", durationMin: 30, bufferMin: 15 } })));
    expect(t).toContain("10:15");
    expect(t).not.toContain("10:30"); // 10:30 + 30 + 15 > 11:00
  });

  it("el buffer de la cita existente (blocked_until) bloquea después de ella", () => {
    const busy = [{ staffId: "chuy", start: at(TUE, "11:00"), end: at(TUE, "11:45") }];
    const t = times(findAllSlots(input({ busy })));
    expect(t).not.toContain("11:30");
    expect(t).toContain("11:45");
  });

  it("la cita de un staff no bloquea a otro", () => {
    const busy = [{ staffId: "chuy", start: at(TUE, "14:00"), end: at(TUE, "15:00") }];
    const slots = findAllSlots(input({ staff: [chuy, beto], busy }));
    expect(slots.filter((s) => formatLocalTime(s.start, TZ) === "14:00").map((s) => s.staffId)).toEqual(["beto"]);
  });

  it("al reprogramar ignora la propia cita", () => {
    const start = at(TUE, "11:00");
    const busy = [{ staffId: "chuy", start, end: at(TUE, "11:30") }];
    const t = times(findAllSlots(input({ busy, ignoreAppointmentStart: { staffId: "chuy", start } })));
    expect(t).toContain("11:00");
  });

  it("el buffer puede pasar del cierre", () => {
    const t = times(findAllSlots(input({ service: { id: "corte", durationMin: 30, bufferMin: 15 } })));
    expect(t.at(-1)).toBe("19:30");
  });
});

describe("findAllSlots: tiempo", () => {
  it("no ofrece horarios pasados ni con menos de 30 min de anticipación", () => {
    const slots = findAllSlots(input({ now: at(TUE, "12:05") }));
    expect(times(slots)[0]).toBe("12:45"); // 12:35 → siguiente múltiplo de 15
  });

  it("la anticipación mínima es configurable", () => {
    const slots = findAllSlots(input({ now: at(TUE, "12:05"), minNoticeMin: 120 }));
    expect(times(slots)[0]).toBe("14:15");
  });

  it("una fecha pasada se recorre a hoy", () => {
    const slots = findAllSlots(input({ now: at(TUE, "18:00"), dateFrom: "2026-11-01" }));
    expect(times(slots)).toEqual(["18:30", "18:45", "19:00", "19:15", "19:30"]);
  });

  it("no ofrece más allá del horizonte de reserva", () => {
    expect(findAllSlots(input({ dateFrom: "2027-06-01", horizonDays: 60 }))).toEqual([]);
  });

  it("limita el rango a 14 días", () => {
    const slots = findAllSlots(input({ dateTo: "2027-01-31" }));
    const days = new Set(slots.map((s) => formatLocalIso(s.start, TZ).slice(0, 10)));
    expect([...days].every((d) => d <= "2026-12-14")).toBe(true);
  });

  it("filtra por parte del día", () => {
    const manana = times(findAllSlots(input({ partOfDay: "mañana" })));
    expect(manana.at(-1)).toBe("11:45");
    const tarde = times(findAllSlots(input({ partOfDay: "tarde" })));
    expect(tarde[0]).toBe("12:00");
    expect(tarde.at(-1)).toBe("18:45");
    const noche = times(findAllSlots(input({ partOfDay: "noche" })));
    expect(noche).toEqual(["19:00", "19:15", "19:30"]);
  });

  it("un horario que cruza medianoche ofrece slots después de las 00:00", () => {
    const hours: HoursRow[] = [{ weekday: 5, opens: "20:00", closes: "02:00" }]; // viernes
    const slots = findAllSlots(input({ businessHours: hours, dateFrom: "2026-12-04" }));
    const iso = slots.map((s) => formatLocalIso(s.start, TZ));
    expect(iso[0]).toBe("2026-12-04T20:00");
    expect(iso.at(-1)).toBe("2026-12-05T01:30");
  });

  it("un horario que cierra a medianoche (00:00) es válido", () => {
    const hours: HoursRow[] = [{ weekday: 2, opens: "18:00", closes: "00:00" }];
    expect(times(findAllSlots(input({ businessHours: hours }))).at(-1)).toBe("23:30");
  });

  it("después de medianoche cuenta como noche", () => {
    const hours: HoursRow[] = [{ weekday: 5, opens: "20:00", closes: "02:00" }];
    const slots = findAllSlots(input({ businessHours: hours, dateFrom: "2026-12-04", partOfDay: "noche" }));
    expect(formatLocalIso(slots.at(-1)!.start, TZ)).toBe("2026-12-05T01:30");
  });
});

describe("zona horaria y horario de verano", () => {
  it("devuelve instantes UTC correctos en invierno (UTC-8)", () => {
    expect(findAllSlots(input())[0]!.start.toISOString()).toBe("2026-12-01T18:00:00.000Z");
  });

  it("en verano Tijuana está en UTC-7", () => {
    const slots = findAllSlots(input({ now: at("2027-06-01", "06:00"), dateFrom: "2027-06-01", horizonDays: 365 }));
    expect(slots[0]!.start.toISOString()).toBe("2027-06-01T17:00:00.000Z");
  });

  it("el día del cambio a horario de verano conserva el horario local", () => {
    // 2027-03-14 (domingo): a las 2:00 se adelanta a 3:00.
    const slots = findAllSlots(
      input({
        now: at("2027-03-13", "06:00"),
        dateFrom: "2027-03-14",
        businessHours: weekHours("10:00", "14:00", []),
        horizonDays: 365,
      }),
    );
    expect(times(slots)[0]).toBe("10:00");
    expect(slots[0]!.start.toISOString()).toBe("2027-03-14T17:00:00.000Z");
    expect(slots).toHaveLength(15);
  });

  it("el día del regreso al horario estándar conserva el horario local", () => {
    // 2026-11-01 (domingo): a las 2:00 se atrasa a 1:00.
    const slots = findAllSlots(
      input({
        now: at("2026-10-31", "06:00"),
        dateFrom: "2026-11-01",
        businessHours: weekHours("10:00", "14:00", []),
      }),
    );
    expect(slots[0]!.start.toISOString()).toBe("2026-11-01T18:00:00.000Z");
    expect(slots).toHaveLength(15);
  });

  it("funciona en otra zona (Ciudad de México, sin horario de verano)", () => {
    const tz = "America/Mexico_City";
    const slots = findAllSlots(input({ timezone: tz, now: zonedToUtc("2026-11-30", 8 * 60, tz) }));
    expect(slots[0]!.start.toISOString()).toBe("2026-12-01T16:00:00.000Z");
  });
});

describe("findAvailability (lo que se le ofrece al cliente)", () => {
  it("devuelve máximo 5 horarios", () => {
    expect(findAvailability(input({ maxSlots: undefined, minGapMin: 0 }))).toHaveLength(5);
  });

  it("un solo staff por hora cuando no pidió a nadie", () => {
    const slots = findAvailability(input({ staff: [chuy, beto], dateFrom: TUE, now: at(TUE, "13:30"), minGapMin: 0 }));
    const starts = slots.map((s) => s.start.getTime());
    expect(new Set(starts).size).toBe(starts.length);
  });

  it("separa los horarios ofrecidos al menos 30 min", () => {
    const slots = findAvailability(input({ maxSlots: 3, minGapMin: 30 }));
    expect(times(slots)).toEqual(["10:00", "10:30", "11:00"]);
  });

  it("sin disponibilidad devuelve lista vacía", () => {
    expect(findAvailability(input({ closures: [TUE] }))).toEqual([]);
  });
});

describe("isSlotAvailable", () => {
  it("confirma un horario libre y rechaza uno ocupado", () => {
    const busy = [{ staffId: "chuy", start: at(TUE, "11:00"), end: at(TUE, "11:30") }];
    expect(isSlotAvailable(input({ busy }), at(TUE, "10:00"), "chuy")).toBe(true);
    expect(isSlotAvailable(input({ busy }), at(TUE, "11:00"), "chuy")).toBe(false);
  });

  it("rechaza un horario fuera de la cuadrícula de 15 min", () => {
    expect(isSlotAvailable(input(), at(TUE, "10:10"), "chuy")).toBe(false);
  });

  it("rechaza un staff que no hace el servicio", () => {
    expect(isSlotAvailable(input({ staff: [beto], service: { id: "fade", durationMin: 45, bufferMin: 0 } }), at(TUE, "14:00"), "beto")).toBe(false);
  });
});
