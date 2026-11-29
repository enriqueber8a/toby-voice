import { expect, test, type Page } from "@playwright/test";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill("dueno@donchuy.test");
  await page.getByLabel("Contraseña").fill("toby-demo-2026");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

test("el dueño recorre inicio, llamadas, detalle, agenda y recados", async ({ page }) => {
  await login(page);
  await expect(page.getByText("Llamadas hoy")).toBeVisible();

  await page.goto("/llamadas");
  await page.getByRole("link", { name: "Ricardo Pérez" }).first().click();
  await expect(page.getByRole("heading", { name: "Ricardo Pérez" })).toBeVisible();
  await expect(page.getByText("Transcripción")).toBeVisible();
  await expect(page.getByText("Cita vinculada")).toBeVisible();

  await page.goto("/agenda?vista=semana");
  await expect(page.getByText("Agendar a mano")).toBeVisible();

  await page.goto("/recados");
  await expect(page.getByText(/cotizar servicio a domicilio/)).toBeVisible();
});

test("login con contraseña incorrecta muestra un error claro", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Correo").fill("dueno@donchuy.test");
  await page.getByLabel("Contraseña").fill("incorrecta-123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText(/Correo o contraseña incorrectos/)).toBeVisible();
});
