import { expect, test } from "@playwright/test";
import { entrar } from "./apoio";

/** Design PR 12 (D2): sem internet, "Iniciar deslocamento" fica no celular e é enviado quando a conexão volta. */
test("deslocamento sem internet: guarda, mostra aguardando envio e envia ao voltar", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await entrar(page, "autonomo.c@demo.polaros.local");
  const agora = page.locator("section[aria-labelledby=sec-agora]");
  await agora.waitFor();
  const bt = agora.getByRole("button", { name: "Iniciar deslocamento" });
  test.skip(await bt.count() === 0, "técnico sem visita agendada como responsável agora");
  await context.setOffline(true);
  await bt.click();
  await expect(agora.getByText("Guardado no celular com a hora de agora.")).toBeVisible();
  await expect(page.getByText(/Sem conexão\. 1 registro aguardando envio\./)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/aguardando envio/)).toBeHidden({ timeout: 15000 });
  await page.reload();
  await expect(agora.getByText("A caminho", { exact: true })).toBeVisible();
  await agora.getByRole("link", { name: "Abrir visita" }).click();
  await expect(page.getByText(/A caminho \d{2}:\d{2} \(registrado sem internet\)/)).toBeVisible();
});
