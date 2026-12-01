import { expect, test } from "@playwright/test";
import { entrar, primeiroCliente } from "./apoio";

/** hora "HH:MM" em America/Sao_Paulo, deslocada em `plusH` horas. */
function horaSP(plusH: number) {
  const d = new Date(Date.now() + plusH * 3600_000);
  const p = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
  return { h: Number(p.find((x) => x.type === "hour")!.value) % 24, texto: `${p.find((x) => x.type === "hour")!.value}:${p.find((x) => x.type === "minute")!.value}` };
}
const diaSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()); // YYYY-MM-DD

// PNG 1x1 válido
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const TECNICO = { email: "autonomo.c@demo.polaros.local", nome: "Técnico Autônomo C (demonstrativo)" };

test("fluxo completo: gestor cria OS → entrega kit → técnico executa → painel e conciliação", async ({ browser }) => {
  test.setTimeout(240_000);
  // Agenda "hoje" a partir da hora cheia atual + 3 (ex.: 11:45 → 14:00): livre para o Autônomo C, que tem uma visita de fixture em agora+5min..+65min, e no futuro; 2 h de duração do tipo.
  const inicio = `${String((horaSP(0).h + 3) % 24).padStart(2, "0")}:00`;
  const fim = `${String((horaSP(0).h + 5) % 24).padStart(2, "0")}:00`;
  test.skip(horaSP(0).h + 5 > 23, "Tarde demais em America/Sao_Paulo para agendar 2 h ainda hoje.");

  const ctxGestor = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const gestor = await ctxGestor.newPage();
  const ctxTec = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const tec = await ctxTec.newPage();
  let osUrl = "", visitaHref = "", cliente = "", gasInformado = "", nEquip = 0;

  await test.step("1. Gestor cria a OS de hoje para o Técnico Autônomo C como responsável", async () => {
    await entrar(gestor, "gestor@demo.polaros.local");
    await gestor.goto("/os/nova");
    const valor = await primeiroCliente(gestor);
    await gestor.selectOption("#cliente", { value: valor });
    cliente = ((await gestor.locator(`#cliente option[value="${valor}"]`).textContent()) ?? "").trim();
    await expect(gestor.locator("#local")).toBeVisible();
    // marca todos os equipamentos do cliente: cada um terá a sua ficha de execução
    const equips = gestor.getByRole("group", { name: "Equipamentos" }).getByRole("checkbox");
    await expect(equips.first()).toBeVisible();
    nEquip = await equips.count();
    for (let i = 0; i < nEquip; i++) await equips.nth(i).check();
    expect(nEquip).toBeGreaterThan(0);
    await gestor.selectOption("#tipo", { label: "Preventiva split" });
    await expect(gestor.locator("#descricao")).toHaveValue("Preventiva split");
    await expect(gestor.getByLabel("Material 1", { exact: true })).not.toHaveValue(""); // kit do tipo carregado (Gás refrigerante R-410A, Cabo PP)
    await expect(gestor.getByLabel("Material 2", { exact: true })).not.toHaveValue("");
    await gestor.fill("#dia", diaSP());
    await gestor.fill("#hi", inicio);
    await expect(gestor.locator("#hf")).toHaveValue(fim);
    await expect(gestor.getByText("Recalculando a recomendação…")).toBeHidden();
    // equipe = só o Autônomo C, como responsável
    const caixaA = gestor.getByRole("checkbox", { name: TECNICO.nome });
    await expect(caixaA).toBeVisible();
    const marcadas = gestor.locator("#sec-agenda ul li input[type=checkbox]:checked");
    for (let guarda = 0; guarda < 6; guarda++) {
      const outra = gestor.locator("#sec-agenda ul li").filter({ hasNot: gestor.getByRole("checkbox", { name: TECNICO.nome }) }).locator("input[type=checkbox]:checked").first();
      if (!(await outra.count())) break;
      await outra.uncheck();
    }
    await caixaA.check();
    await gestor.locator("#sec-agenda ul li").filter({ has: caixaA }).getByRole("radio", { name: "responsável" }).check();
    await expect(marcadas).toHaveCount(1);
    await expect(gestor.locator("#sec-salvar")).toContainText(`${inicio}–${fim} · responsável: ${TECNICO.nome}`);
    await gestor.getByRole("button", { name: "Criar OS e agendar" }).click();
    await gestor.waitForURL(/\/os\/[0-9a-f-]{36}/);
    osUrl = gestor.url();
    const visitas = gestor.locator("#visitas");
    await expect(visitas).toContainText("Visita 1");
    await expect(visitas).toContainText(inicio);
    await expect(visitas).toContainText(`${TECNICO.nome} (resp.)`);
    visitaHref = (await visitas.getByRole("link", { name: "Abrir" }).getAttribute("href"))!;
    expect(visitaHref).toMatch(/^\/visitas\/[0-9a-f-]{36}$/);
  });

  await test.step("2. Gestor entrega o kit; técnico confirma o recebimento em Materiais sob custódia", async () => {
    const botao = gestor.locator("#visitas").getByRole("button", { name: /^Entregar kit \(2\)$/ });
    await expect(botao).toBeVisible();
    await botao.click();
    await expect(gestor.locator("#visitas").getByText(/item\(ns\) entregue\(s\) ao técnico/)).toBeVisible();
    await expect(gestor.locator("#visitas").getByText("Kit entregue")).toBeVisible();

    await entrar(tec, TECNICO.email);
    await tec.goto("/materiais/minha-custodia");
    const recebi = tec.getByRole("button", { name: "Recebi", exact: true });
    // outros specs da suíte também entregam kits ao Autônomo C: confirma tudo o que estiver pendente (>= os 2 itens desta visita)
    await expect(tec.getByRole("heading", { name: /^Confirmar recebimento \(\d+\)$/ })).toBeVisible();
    const pendentes = await recebi.count();
    expect(pendentes).toBeGreaterThanOrEqual(2);
    for (let restantes = pendentes; restantes > 0; restantes--) {
      await recebi.first().click();
      await expect(recebi).toHaveCount(restantes - 1);
    }
    const comigo = tec.getByRole("region").or(tec.locator("main"));
    await expect(comigo.getByText(/Gás refrigerante R-410A/).first()).toBeVisible();
    await expect(comigo.getByText(/Cabo PP/).first()).toBeVisible();
  });

  await test.step("3. Técnico vê a visita em Hoje, abre, inicia deslocamento e chega", async () => {
    await tec.goto("/");
    await expect(tec.getByRole("heading", { level: 1 })).toHaveText(/^Hoje, /);
    const link = tec.locator(`main a[href="${visitaHref}"]`).first();
    await expect(link).toBeVisible();
    await expect(tec.locator("main").getByText(cliente).first()).toBeVisible();
    await link.click();
    await tec.waitForURL(/\/visitas\/[0-9a-f-]{36}/);
    await expect(tec.getByRole("heading", { level: 1 })).toHaveText(cliente);
    const barra = tec.getByRole("group", { name: "Próxima etapa da visita" });
    await barra.getByRole("button", { name: "Iniciar deslocamento" }).click();
    await expect(tec.getByText("A caminho", { exact: true }).first()).toBeVisible();
    await barra.getByRole("button", { name: "Cheguei — iniciar atendimento" }).click();
    await expect(barra.getByRole("link", { name: "Preencher ficha" })).toBeVisible();
    await expect(tec.getByText("Em atendimento", { exact: true }).first()).toBeVisible();
  });

  await test.step("4. Técnico preenche fichas, envia foto, informa material e encerra como Concluída", async () => {
    await expect(tec.locator("#ficha")).toBeAttached();
    const forms = tec.locator("form").filter({ has: tec.getByRole("button", { name: "Salvar ficha" }) });
    const n = await forms.count();
    expect(n).toBe(nEquip); // uma ficha por equipamento escolhido na OS
    for (let i = 0; i < n; i++) {
      const f = forms.nth(i);
      await f.getByLabel("Diagnóstico").fill(`Filtros sujos e dreno parcialmente obstruído (equip. ${i + 1})`);
      await f.getByLabel("Serviço realizado").fill(`Limpeza completa, dreno desobstruído, gás conferido (equip. ${i + 1})`);
      await f.getByLabel("Teste de funcionamento").selectOption({ label: "Funcionando" });
      await f.getByLabel("Resultado neste equipamento").selectOption({ label: "Concluído" });
      await f.getByRole("button", { name: "Salvar ficha" }).click();
      await expect(f.getByLabel("Serviço realizado")).toHaveValue(/Limpeza completa/);
    }
    // após salvar, cada ficha ganha o botão de foto; a barra deixa de pedir ficha
    await expect(tec.getByText("Foto deste equipamento")).toHaveCount(n);
    await tec.locator('input[type=file]').first().setInputFiles({ name: "equipamento.png", mimeType: "image/png", buffer: PNG });
    await expect(tec.getByText("1 arquivo(s) enviado(s).")).toBeVisible();
    await expect(tec.getByRole("img", { name: "equipamento.png" })).toBeVisible();
    const barra = tec.getByRole("group", { name: "Próxima etapa da visita" });
    await expect(barra.getByRole("link", { name: "Informar material" })).toBeVisible();

    // material: o sugerido vem do kit; ajusta com − / + e envia uma vez
    const card = tec.locator("#material");
    await expect(card).toBeVisible();
    const saidas = card.locator("li").filter({ hasText: "Gás refrigerante R-410A" }).locator("output");
    const gas = card.getByRole("button", { name: /^Diminuir Gás/ });
    const antes = (await saidas.first().textContent())!.trim();
    await gas.click();
    await expect(saidas.first()).not.toHaveText(antes);
    const depois = (await saidas.first().textContent())!.trim();
    await card.getByRole("button", { name: /^Aumentar Gás/ }).click();
    await expect(saidas.first()).toHaveText(antes);
    await gas.click();
    await expect(saidas.first()).toHaveText(depois);
    gasInformado = depois;
    await card.getByRole("button", { name: "Informar material usado" }).click();
    await expect(tec.getByText(/material\(is\) informado\(s\)\. Aguarda conferência/)).toBeVisible();

    // encerra: Concluída (ficha OK + foto)
    const enc = tec.locator("#encerrar");
    await enc.getByLabel("Resultado").selectOption({ label: "Concluída" });
    await enc.getByLabel("O que foi feito e o que ficou pendente").fill("Preventiva concluída sem pendências.");
    tec.once("dialog", (d) => { expect(d.message()).toBe("Encerrar o atendimento agora?"); void d.accept(); });
    await enc.getByRole("button", { name: "Encerrar atendimento" }).click();
    const resultado = tec.getByRole("heading", { name: "Resultado" });
    await expect(resultado).toBeVisible();
    await expect(tec.getByText("Concluída", { exact: true }).first()).toBeVisible();
  });

  await test.step("5. Gestor vê Concluída no Painel e o consumo informado na conciliação da OS", async () => {
    await gestor.goto("/painel");
    const linha = gestor.locator("li[data-linha-prof]").filter({ hasText: TECNICO.nome });
    const bloco = linha.locator(`a[href="${visitaHref}"]`);
    await expect(bloco).toBeVisible();
    await expect(bloco).toContainText(cliente);
    await expect(bloco).toContainText("Concluída");
    await expect(gestor.getByRole("heading", { name: /^Atrasadas \(\d+\)$/ })).toBeVisible();

    await gestor.goto(osUrl);
    await expect(gestor.locator("#visitas")).toContainText("Concluída");
    const conc = gestor.getByRole("heading", { name: "Materiais da OS — conciliação" }).locator("xpath=ancestor::*[contains(@class,'card')][1]");
    const linhaGas = conc.locator("tbody tr").filter({ hasText: "Gás refrigerante R-410A" });
    await expect(linhaGas).toBeVisible();
    // colunas: Material, Previsto, Reservado, Entregue, "Consumo inf. / validado", ...
    const consumo = (await linhaGas.locator("td").nth(4).textContent())!;
    const informado = consumo.split("/")[0].trim();
    expect(Number(informado.replace(",", ".").replace(/[^\d.]/g, ""))).toBeGreaterThan(0);
    expect(Number(informado.replace(",", ".").replace(/[^\d.]/g, ""))).toBe(Number(gasInformado.replace(",", ".").replace(/[^\d.]/g, "")));
    await expect(conc.locator("tbody tr").filter({ hasText: "Cabo PP" })).toBeVisible();
  });

  await ctxGestor.close();
  await ctxTec.close();
});
