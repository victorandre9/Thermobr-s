import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { entrar } from "./apoio";

test("Desempenho: indicadores com definição, sem estouro no celular, acessível", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await entrar(page, "gestor@demo.polaros.local");
  await page.goto("/desempenho?dias=90");
  await expect(page.getByRole("heading", { level: 1, name: "Desempenho" })).toBeVisible();
  await expect(page.getByText("Como cada número é calculado")).toBeVisible();
  await expect(page.getByText(/Visitas com chegada \(check-in\) até 15 min/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  const r = await new AxeBuilder({ page: page as never }).include("main").analyze();
  expect(r.violations.filter((v) => v.impact === "critical" || v.impact === "serious").map((v) => v.id)).toEqual([]);
});

test("técnico não abre o Desempenho da equipe", async ({ page }) => {
  await entrar(page, "proprio1@demo.polaros.local");
  await page.goto("/desempenho");
  await expect(page.getByText("Como cada número é calculado")).toHaveCount(0);
});
