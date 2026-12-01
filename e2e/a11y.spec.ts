import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { entrar, primeiroCliente } from "./apoio";

/** AC-012: Nova OS sem violações graves de acessibilidade e navegável pelo teclado. */
test("Nova OS acessível", async ({ page }) => {
  await entrar(page, "gestor@demo.polaros.local");
  await page.goto("/os/nova");
  await page.selectOption("#cliente", { value: await primeiroCliente(page) });
  await page.selectOption("#tipo", { label: "Preventiva split" });
  await expect(page.getByText("Recalculando a recomendação…")).toBeHidden();
  const r = await new AxeBuilder({ page: page as never }).include("main").analyze();
  const graves = r.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ") + " " + (n.any[0]?.message ?? "")).join(" | ")}`)).toEqual([]);
  // teclado: do campo cliente, Tab chega ao botão de salvar
  await page.locator("#cliente").focus();
  let chegou = false;
  for (let i = 0; i < 80 && !chegou; i++) { await page.keyboard.press("Tab"); chegou = await page.evaluate(() => (document.activeElement?.textContent ?? "").includes("Criar OS")); }
  expect(chegou).toBe(true);
});
