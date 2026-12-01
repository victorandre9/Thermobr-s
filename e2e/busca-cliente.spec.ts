import { expect, test } from "@playwright/test";
import { entrar } from "./apoio";

/** Design PR 4: buscar cliente por parte do nome (sem acento) e ver o histórico do equipamento. */
test("Nova OS: busca de cliente preenche o cliente e mostra o histórico dos equipamentos", async ({ page }) => {
  await entrar(page, "gestor@demo.polaros.local");
  await page.goto("/os/nova");
  await page.getByLabel("Buscar cliente").fill("clinica odonto");
  const achado = page.getByRole("list", { name: "Clientes encontrados" }).getByRole("button").first();
  await expect(achado).toContainText("Clínica Odonto Sorriso");
  await achado.click();
  await expect(page.locator("#cliente option:checked")).toHaveText("Clínica Odonto Sorriso");
  await expect(page.locator("fieldset", { hasText: "Equipamentos" }).getByText(/Último:|Sem serviço anterior registrado/).first()).toBeVisible();
});
