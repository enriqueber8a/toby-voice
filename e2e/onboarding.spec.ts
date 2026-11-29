import { expect, test } from "@playwright/test";

// Sección 10: E2E del onboarding completo (sin ElevenLabs: el agente queda pendiente).
test("un negocio nuevo pasa de registro a su panel", async ({ page }) => {
  test.setTimeout(90_000);
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@toby.test`;
  await page.goto("/registro");
  await page.getByLabel("Tu nombre").fill("Ana Prueba");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill("prueba-segura-123");
  await page.getByRole("button", { name: "Crear cuenta" }).click();

  // Paso 1
  await expect(page.getByRole("heading", { name: "Tu negocio" })).toBeVisible();
  await page.getByLabel("Nombre del negocio").fill("Barbería E2E");
  await page.getByLabel(/Tu celular/).fill("664 555 0001");
  await page.getByRole("button", { name: "Continuar" }).click();

  // Paso 2: servicios sugeridos
  await expect(page.getByRole("heading", { name: "Servicios" })).toBeVisible();
  await page.getByRole("button", { name: "Agregar seleccionados" }).click();
  await expect(page.getByText("Fade / degradado").first()).toBeVisible();
  await page.getByRole("button", { name: "Continuar" }).click();

  // Paso 3: equipo
  await expect(page.getByRole("heading", { name: "Equipo y horarios" })).toBeVisible();
  await page.getByLabel("Nombre", { exact: true }).fill("Chava");
  await page.getByRole("button", { name: "Agregar al equipo" }).click();
  await expect(page.getByText("Equipo actualizado.")).toBeVisible();
  await page.getByRole("button", { name: "Continuar" }).click();

  // Paso 4: voz y saludo
  await expect(page.getByRole("heading", { name: "Voz y saludo" })).toBeVisible();
  await page.getByRole("button", { name: "Continuar" }).click();

  // Paso 5
  await expect(page.getByRole("heading", { name: "Número y prueba" })).toBeVisible();
  await page.getByRole("button", { name: "Terminar y ver mi panel" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("heading", { name: "Hoy", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Negocio" }).first().click();
  await expect(page.getByText("Chava")).toBeVisible();
});

test("sin sesión, el panel manda al login", async ({ page }) => {
  await page.goto("/llamadas");
  await expect(page).toHaveURL(/\/login\?next=%2Fllamadas/);
});
