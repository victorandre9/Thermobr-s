import { expect, test } from "@playwright/test";
import { entrar, primeiroCliente } from "./apoio";

/** Design PR 6: OS com kit agendada → "Entregar kit" na visita entrega tudo ao técnico em 1 toque. */
test("entregar o kit da visita em 1 toque", async ({ page }) => {
  await entrar(page, "gestor@demo.polaros.local");
  await page.goto("/os/nova");
  await page.selectOption("#cliente", { value: await primeiroCliente(page) });
  await expect(page.locator("#local")).toBeVisible();
  await page.selectOption("#tipo", { label: "Preventiva split" });
  const d = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
  await page.fill("#dia", d);
  await page.getByRole("button", { name: /Manhã 08:00/ }).click();
  await expect(page.getByText("Recalculando a recomendação…")).toBeHidden();
  await page.getByRole("button", { name: "Criar OS e agendar" }).click();
  await page.waitForURL(/\/os\/[0-9a-f-]{36}/);
  const bt = page.locator("#visitas").getByRole("button", { name: /^Entregar kit \(\d+\)$/ });
  await expect(bt).toBeVisible();
  await bt.click();
  await expect(page.locator("#visitas").getByText(/item\(ns\) entregue\(s\) ao técnico/)).toBeVisible();
});
