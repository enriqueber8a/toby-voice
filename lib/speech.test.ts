import { describe, expect, it } from "vitest";
import { normalizePhone } from "./phone";
import { joinOptions, numberToWords, spokenDay, spokenPrice, spokenTime, writtenTime } from "./speech";
import { zonedToUtc } from "./time";

const TZ = "America/Tijuana";
const at = (d: string, h: number, m = 0) => zonedToUtc(d, h * 60 + m, TZ);

describe("numberToWords / spokenPrice", () => {
  it.each([
    [0, "cero"], [16, "dieciséis"], [21, "veintiuno"], [35, "treinta y cinco"], [100, "cien"],
    [101, "ciento uno"], [250, "doscientos cincuenta"], [999, "novecientos noventa y nueve"],
    [1000, "mil"], [1500, "mil quinientos"], [21000, "veintiún mil"],
  ])("%i → %s", (n, w) => expect(numberToWords(n)).toBe(w));

  it("dice precios", () => {
    expect(spokenPrice(250)).toBe("doscientos cincuenta pesos");
    expect(spokenPrice(1)).toBe("un peso");
    expect(spokenPrice(21)).toBe("veintiún pesos");
    expect(spokenPrice(99.5)).toBe("noventa y nueve pesos con cincuenta centavos");
    expect(spokenPrice(null)).toBe("precio por confirmar");
  });
});

describe("spokenTime", () => {
  it.each([
    [16, 30, "a las cuatro y media de la tarde"],
    [13, 0, "a la una de la tarde"],
    [12, 0, "a las doce del día"],
    [10, 15, "a las diez y cuarto de la mañana"],
    [19, 45, "a las siete y cuarenta y cinco de la noche"],
    [9, 0, "a las nueve de la mañana"],
  ])("%i:%i → %s", (h, m, text) => expect(spokenTime(at("2026-12-01", h, m), TZ)).toBe(text));

  it("hora escrita", () => expect(writtenTime(at("2026-12-01", 16, 30), TZ)).toBe("4:30 p. m."));
});

describe("spokenDay", () => {
  const now = at("2026-11-30", 9);
  it("hoy, mañana y otra fecha", () => {
    expect(spokenDay(at("2026-11-30", 17), TZ, now)).toBe("hoy");
    expect(spokenDay(at("2026-12-01", 17), TZ, now)).toBe("mañana martes");
    expect(spokenDay(at("2026-12-03", 17), TZ, now)).toBe("el jueves 3 de diciembre");
  });
  it("une opciones", () => expect(joinOptions(["a", "b", "c"])).toBe("a, b o c"));
});

describe("normalizePhone", () => {
  it.each([
    ["664 123 4567", "+526641234567"],
    ["+52 664 123 4567", "+526641234567"],
    ["526641234567", "+526641234567"],
    ["+5216641234567", "+526641234567"],
    ["whatsapp:+526641234567", "+526641234567"],
    ["+1 (619) 555-0100", "+16195550100"],
    ["16195550100", "+16195550100"],
  ])("%s → %s", (input, out) => expect(normalizePhone(input)).toBe(out));

  it("rechaza basura", () => {
    expect(normalizePhone("hola")).toBeNull();
    expect(normalizePhone("123")).toBeNull();
    expect(normalizePhone(undefined)).toBeNull();
  });
});
