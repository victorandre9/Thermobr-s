import { expect, test } from "@playwright/test";
import { entrar, primeiroCliente } from "./apoio";

/** AC-005: salvar sem data → visita na fila "Sem técnico" da agenda. */
test("OS sem data vai para a fila Sem técnico", async ({ page }) => {
  await entrar(page, "gestor@demo.polaros.local");
  await page.goto("/os/nova");
  await page.selectOption("#cliente", { value: await primeiroCliente(page) });
  await page.selectOption("#tipo", { label: "Corretiva VRF" });
  await page.getByLabel(/Ainda sem data/).check();
  await page.getByRole("button", { name: "Criar OS", exact: true }).click();
  await page.waitForURL(/\/os\/[0-9a-f-]{36}/);
  const titulo = (await page.locator("h1").first().textContent()) ?? "";
  const numero = titulo.match(/\d+/)?.[0];
  await page.goto("/agenda");
  await expect(page.locator("#sem-tecnico")).toContainText(`OS ${numero}`);
});
