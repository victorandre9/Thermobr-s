import { expect, test } from "@playwright/test";
import { entrar, primeiroCliente } from "./apoio";

/** AC-009 (tela): sem agenda.gerenciar a seção de data/técnicos fica travada e a OS é criada sem visita. */
test("sem permissão de agenda: seção travada e OS sem visita", async ({ page }) => {
  await entrar(page, "os.sem.agenda@demo.polaros.local");
  await page.goto("/os/nova");
  await expect(page.locator("#sec-agenda")).toContainText("Você não tem permissão de agenda");
  await expect(page.locator("#dia")).toHaveCount(0);
  await page.selectOption("#cliente", { value: await primeiroCliente(page) });
  await page.selectOption("#tipo", { label: "Preventiva split" });
  await page.getByRole("button", { name: "Criar OS", exact: true }).click();
  await page.waitForURL(/\/os\/[0-9a-f-]{36}/);
});

test("técnico não abre a Nova OS nem a leitura de recomendação", async ({ page }) => {
  await entrar(page, "proprio1@demo.polaros.local");
  const r = await page.request.get("/api/os/recomendacao?clienteId=00000000-0000-0000-0000-000000000000&dia=2030-01-01&hi=08:00&hf=10:00");
  expect(r.status()).toBe(403);
  await page.goto("/os/nova");
  await expect(page.locator("#cliente")).toHaveCount(0);
});
