import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Sección 11: contraste AA, navegación con teclado, foco visible.
async function audit(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const summary = r.violations.map((v) => `${v.id}: ${v.nodes.length} → ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
  expect(summary, summary.join("\n")).toEqual([]);
}

test("landing, login y privacidad sin violaciones AA", async ({ page }) => {
  for (const path of ["/", "/login", "/registro", "/privacidad"]) {
    await page.goto(path);
    await audit(page);
  }
});

test("panel sin violaciones AA", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Correo").fill("dueno@donchuy.test");
  await page.getByLabel("Contraseña").fill("toby-demo-2026");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  for (const path of ["/dashboard", "/llamadas", "/agenda", "/recados", "/agente", "/negocio", "/uso"]) {
    await page.goto(path);
    await audit(page);
  }
});
