import { expect, test } from "@playwright/test";
import { entrar } from "./apoio";

/** AC-011: tipos de serviço cadastráveis, competências de uma lista. */
test("gestor cadastra tipo de serviço com kit", async ({ page }) => {
  await entrar(page, "gestor@demo.polaros.local");
  await page.goto("/configuracoes/tipos-servico");
  const novo = page.locator("section.card", { has: page.getByRole("heading", { name: "Novo tipo de serviço" }) }).locator("form");
  await novo.getByLabel("Nome").fill("Higienização cassete (E2E)");
  await novo.getByLabel("Cassete").check();
  await novo.getByLabel("Material 1 do kit").selectOption({ index: 1 });
  await novo.getByLabel("Quantidade 1 do kit").fill("1");
  await novo.getByRole("button", { name: "Cadastrar tipo de serviço" }).click();
  await expect(page.getByText("Higienização cassete (E2E)")).toBeVisible();
  await page.goto("/os/nova");
  await expect(page.locator("#tipo option", { hasText: "Higienização cassete (E2E)" })).toHaveCount(1);
});
