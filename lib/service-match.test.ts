import { describe, expect, it } from "vitest";
import { matchService, matchStaff, normalize, similarity } from "./service-match";

const services = [
  { id: "corte", name: "Corte de caballero", aliases: ["corte", "corte de pelo", "corte clásico"] },
  { id: "fade", name: "Fade / degradado", aliases: ["fade", "degradado", "desvanecido", "taper"] },
  { id: "barba", name: "Arreglo de barba", aliases: ["barba", "perfilado", "rasurado"] },
  { id: "combo", name: "Corte + barba", aliases: ["corte y barba", "combo"] },
  { id: "nino", name: "Corte infantil", aliases: ["niño", "corte de niño", "infantil"] },
  { id: "tinte", name: "Tinte", aliases: ["color", "canas", "pintar el pelo"] },
];

const id = (q: string) => {
  const r = matchService(q, services);
  return r.kind === "match" ? r.service.id : r.kind;
};

describe("matchService", () => {
  it("normaliza acentos y mayúsculas", () => {
    expect(normalize("  DESVANECÍDO! ")).toBe("desvanecido");
  });

  it.each([
    ["fade", "fade"],
    ["un degradado", "fade"],
    ["Desvanecido", "fade"],
    ["corte de caballero", "corte"],
    ["quiero un corte", "corte"],
    ["corte y barba", "combo"],
    ["un combo", "combo"],
    ["corte para mi niño", "nino"],
    ["me quiero pintar las canas", "tinte"],
    ["arreglo de barba", "barba"],
    ["desvanesido", "fade"], // error de dictado
    ["tinte", "tinte"],
  ])("'%s' → %s", (q, expected) => {
    expect(id(q)).toBe(expected);
  });

  it("no inventa servicios que no existen", () => {
    expect(id("uñas acrílicas")).toBe("none");
    expect(id("manicure")).toBe("none");
  });

  it("vacío no coincide", () => {
    expect(id("   ")).toBe("none");
  });

  it("calcula similitud de trigramas como pg_trgm", () => {
    expect(similarity("fade", "fade")).toBe(1);
    expect(similarity("fade", "zzzz")).toBe(0);
  });
});

describe("matchStaff", () => {
  const staff = [
    { id: "1", name: "Chuy" },
    { id: "2", name: "Beto Ramírez" },
    { id: "3", name: "Memo" },
  ];
  it.each([
    ["Chuy", "1"],
    ["con el beto", "2"],
    ["beto", "2"],
    ["memo", "3"],
    ["Chui", "1"],
  ])("'%s' → %s", (q, expected) => {
    expect(matchStaff(q, staff)?.id).toBe(expected);
  });
  it("desconocido → null", () => {
    expect(matchStaff("Panchito", staff)).toBeNull();
  });
});
