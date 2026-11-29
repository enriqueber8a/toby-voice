import { describe, expect, it } from "vitest";
import { contentVariables, parseReply, renderTemplate } from "./messaging-templates";

describe("plantillas", () => {
  it("renderiza la confirmación", () => {
    expect(renderTemplate("cita_confirmada", ["Ricardo", "fade", "Chuy", "martes 1 de diciembre", "4:30 p. m.", "Barbería Don Chuy"])).toBe(
      "¡Listo, Ricardo! Tu cita de fade con Chuy es el martes 1 de diciembre a las 4:30 p. m. en Barbería Don Chuy. Responde CANCELAR si no puedes asistir.",
    );
  });
  it("arma ContentVariables numeradas", () => {
    expect(JSON.parse(contentVariables(["a", "b"]))).toEqual({ "1": "a", "2": "b" });
  });
  it.each([
    ["CANCELAR", "cancel"], ["cancelar por favor", "cancel"], ["No puedo ir", "cancel"],
    ["Confirmar", "confirm"], ["sí", "confirm"], ["Ok", "confirm"],
    ["BAJA", "stop"], ["¿A qué hora abren?", null],
  ])("'%s' → %s", (text, intent) => expect(parseReply(text)).toBe(intent));
});
