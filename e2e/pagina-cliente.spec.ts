import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { entrar } from "./apoio";

/** Design PR 11 (D4/D5): link copiável → página do cliente sem login → avaliação 1–5 uma vez. */
test("gestor gera o link; cliente vê o atendimento sem login e avalia uma vez", async ({ page, browser }) => {
  await entrar(page, "gestor@demo.polaros.local");
  await page.goto("/visitas?filtro=finalizadas");
  await page.locator("table a[href^='/visitas/']").first().click();
  await page.waitForURL(/\/visitas\/[0-9a-f-]{36}/);
  await page.getByRole("link", { name: /^OS #\d+$/ }).first().click().catch(() => {});
  if (!/\/os\//.test(page.url())) await page.getByRole("link", { name: /OS #/ }).first().click();
  await page.waitForURL(/\/os\/[0-9a-f-]{36}/);
  await page.getByRole("button", { name: "Link para o cliente" }).first().click();
  const campo = page.getByLabel("Link da página do cliente").first();
  await expect(campo).toHaveValue(/\/c\/[A-Za-z0-9_-]{40,}$/);
  const url = await campo.inputValue();

  const cliente = await browser.newContext(); // sem cookie de sessão
  const p = await cliente.newPage();
  await p.goto(url);
  await expect(p.getByRole("heading", { name: "Seu atendimento" })).toBeVisible();
  await expect(p.locator("main")).not.toContainText(/\(\d{2}\)\s?\d{4,5}-\d{4}/); // sem telefone
  const r = await new AxeBuilder({ page: p as never }).include("main").analyze();
  expect(r.violations.filter((v) => v.impact === "critical" || v.impact === "serious").map((v) => v.id)).toEqual([]);
  const nota5 = p.getByRole("radio", { name: /5 de 5/ });
  if (await nota5.count()) {
    await nota5.check({ force: true });
    await p.getByRole("button", { name: "Enviar avaliação" }).click();
    await expect(p.getByText(/Obrigado! (Sua avaliação foi registrada|Você deu nota 5)/)).toBeVisible();
    await p.reload();
    await expect(p.getByRole("heading", { name: "Avaliação enviada" })).toBeVisible();
  }
  await p.goto(url.replace(/\/c\/.+$/, "/c/" + "x".repeat(43)));
  await expect(p.getByRole("heading", { name: "Link expirado" })).toBeVisible();
  await cliente.close();
});
