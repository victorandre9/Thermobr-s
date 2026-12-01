"use server";
import { executar, txt, req, int, moeda, lista, bool } from "@/server/acao";
import { criarOS, adicionarItem, atualizarOS, aprovarComercialmente, cancelarOS, conferirOS, decidirItemExtra, definirValoresItem, type ItemOS } from "@/server/services/os";
import { agendarVisita, cancelarVisita, criarVisita } from "@/server/services/agenda";
import { gerarRecebivelOS } from "@/server/services/financeiro";
import { emitirRelatorio, registrarCiencia } from "@/server/services/relatorio-atendimento";
import { liberarItemProntidao } from "@/server/services/prontidao";
import { reservarParaOS, autorizarCustodiaRemanescente } from "@/server/services/materiais";
import { definirValorAutonomo, adicionarAcordoAutonomo, marcarCoberto } from "@/server/services/autonomos";
import { ErroNegocio } from "@/server/erros";
import { criarOSCompleta } from "@/server/services/os-completa";
import { entregarKitVisita } from "@/server/services/entregar-kit";
import type { PayloadOSCompleta } from "./nova/tipos";
import { instanteSP, somarMeses } from "@/lib/datas";
import { dividirParcelas } from "@/lib/money";
import type { EstadoAcao } from "@/components/action-form";

const itemDe = (fd: FormData, p = ""): ItemOS | null => {
  const descricao = txt(fd, p + "descricao"); if (!descricao) return null;
  return { tipo: (txt(fd, p + "tipo") ?? "servico") as ItemOS["tipo"], descricao, materialId: txt(fd, p + "materialId"), quantidade: txt(fd, p + "quantidade") ?? "1", unidade: txt(fd, p + "unidade") ?? "un", precoUnitarioCentavos: moeda(fd, p + "preco", "preço"), custoUnitarioCentavos: moeda(fd, p + "custo", "custo"), incluidoContrato: bool(fd, p + "incluido") };
};

export async function acaoCriarOS(_: EstadoAcao, fd: FormData) {
  return executar(async (tx, ctx) => {
    const itens = [0, 1, 2, 3, 4].map((i) => itemDe(fd, `item${i}_`)).filter((x): x is ItemOS => !!x);
    const os = await criarOS(tx, ctx, { origem: req(fd, "origem", "origem") as "avulso", clienteId: req(fd, "clienteId", "cliente"), localId: txt(fd, "localId"), contatoId: txt(fd, "contatoId"), descricao: req(fd, "descricao", "descrição"), prioridade: txt(fd, "prioridade") ?? "normal", observacoes: txt(fd, "observacoes"), contratoId: txt(fd, "contratoId"), osOrigemId: txt(fd, "osOrigemId"), equipamentos: lista(fd, "equipamentos"), itens, aprovada: bool(fd, "aprovada") || undefined });
    const comp = lista(fd, "competencias"); const qtd = int(fd, "qtdProfissionais");
    if (comp.length || qtd) await atualizarOS(tx, ctx, os.id, { competenciasExigidas: comp, qtdProfissionais: qtd ?? 1 });
    return { msg: `OS ${os.numero} criada.`, redirecionar: `/os/${os.id}` };
  }, ["/os"]);
}

export async function acaoAtualizarOS(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => {
    await atualizarOS(tx, ctx, id, { descricao: txt(fd, "descricao") ?? undefined, prioridade: txt(fd, "prioridade") ?? undefined, observacoes: txt(fd, "observacoes"), situacaoMaterial: txt(fd, "situacaoMaterial") ?? undefined,
      responsavelResolucaoId: txt(fd, "responsavelResolucaoId"), proximaAcao: txt(fd, "proximaAcao"), proximaAcaoEm: txt(fd, "proximaAcaoEm"), motivoEtapa: txt(fd, "motivoEtapa"),
      ...(fd.has("competencias_form") ? { competenciasExigidas: lista(fd, "competencias") } : {}), qtdProfissionais: int(fd, "qtdProfissionais") ?? 1, versao: int(fd, "versao") ?? undefined });
    return "OS atualizada.";
  }, [`/os/${id}`]);
}

export async function acaoItem(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => { const it = itemDe(fd); if (!it) throw new ErroNegocio("Descreva o item."); await adicionarItem(tx, ctx, id, it); return "Item incluído."; }, [`/os/${id}`]);
}
export async function acaoValoresItem(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => { await definirValoresItem(tx, ctx, req(fd, "itemId"), { ...(fd.has("preco") ? { precoUnitarioCentavos: moeda(fd, "preco") } : {}), ...(fd.has("custo") ? { custoUnitarioCentavos: moeda(fd, "custo") } : {}) }, txt(fd, "motivo") ?? undefined); return "Valores atualizados."; }, [`/os/${id}`]);
}
export async function acaoExtra(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => { const aprovar = fd.get("decisao") === "aprovar"; await decidirItemExtra(tx, ctx, req(fd, "itemId"), aprovar, moeda(fd, "preco"), txt(fd, "motivo") ?? undefined); return aprovar ? "Extra aprovado." : "Extra recusado."; }, [`/os/${id}`]);
}
export async function acaoAprovarOS(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => { await aprovarComercialmente(tx, ctx, id); return "OS aprovada."; }, [`/os/${id}`]);
}
export async function acaoCancelarOS(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => { await cancelarOS(tx, ctx, id, req(fd, "motivo", "motivo")); return "OS cancelada."; }, [`/os/${id}`]);
}
export async function acaoConferirOS(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => { await conferirOS(tx, ctx, id, txt(fd, "observacao") ?? undefined, txt(fd, "excecao") ?? undefined); return "OS conferida e encerrada."; }, [`/os/${id}`]);
}
export async function acaoNovaVisita(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => {
    const dia = txt(fd, "dia"); const hi = txt(fd, "horaInicio"); const hf = txt(fd, "horaFim"); const equipe = lista(fd, "profissionais");
    const agendar = dia && hi && hf && equipe.length;
    const v = await criarVisita(tx, ctx, id, { instrucoes: txt(fd, "instrucoes"), ...(agendar ? { inicio: instanteSP(dia!, hi!), fim: instanteSP(dia!, hf!), equipe: { profissionalIds: equipe, responsavelId: txt(fd, "responsavelId"), veiculoId: txt(fd, "veiculoId"), ferramentaIds: lista(fd, "ferramentas") } } : {}) });
    // sem data: vai direto para a programação desta visita (CP-01)
    return agendar ? "Visita criada e agendada." : { msg: "Visita criada. Escolha data e técnicos.", redirecionar: `/os/${id}/programar?visitaId=${v.id}` };
  }, [`/os/${id}`, "/agenda"]);
}
export async function acaoAgendar(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => {
    await agendarVisita(tx, ctx, req(fd, "visitaId"), instanteSP(req(fd, "dia", "dia"), req(fd, "horaInicio", "início")), instanteSP(req(fd, "dia"), req(fd, "horaFim", "fim")),
      { profissionalIds: lista(fd, "profissionais"), responsavelId: txt(fd, "responsavelId"), veiculoId: txt(fd, "veiculoId"), ferramentaIds: lista(fd, "ferramentas") }, txt(fd, "motivo"));
    // volta para a OS, na seção de visitas/material (CP-02)
    return { msg: "Agenda atualizada.", redirecionar: `/os/${id}#visitas` };
  }, [`/os/${id}`, "/agenda"]);
}
export async function acaoCancelarVisita(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => { await cancelarVisita(tx, ctx, req(fd, "visitaId"), req(fd, "motivo", "motivo")); return "Visita cancelada."; }, [`/os/${id}`]);
}
export async function acaoLiberarProntidao(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => { await liberarItemProntidao(tx, ctx, req(fd, "visitaId"), req(fd, "item"), req(fd, "justificativa", "justificativa")); return "Exceção registrada."; }, [`/os/${id}`]);
}
export async function acaoCobranca(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => {
    const total = moeda(fd, "total", "total") ?? 0; const n = int(fd, "parcelas") ?? 1; const venc = req(fd, "vencimento", "1º vencimento");
    const desconto = moeda(fd, "desconto") ?? 0;
    const valores = dividirParcelas(total - desconto, n);
    const ob = await gerarRecebivelOS(tx, ctx, id, { parcelas: valores.map((v, i) => ({ vencimento: somarMeses(venc, i), valorCentavos: v })), descontoCentavos: desconto, itemExtraId: txt(fd, "itemExtraId") });
    return { msg: "Conta a receber gerada.", redirecionar: `/financeiro/obrigacoes/${ob.id}` };
  }, [`/os/${id}`]);
}
export async function acaoReservarMaterial(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => { await reservarParaOS(tx, ctx, { osId: id, materialId: req(fd, "materialId"), quantidade: req(fd, "quantidade"), posicaoId: req(fd, "posicaoId") }); return "Material reservado."; }, [`/os/${id}`]);
}
export async function acaoCustodiaRemanescente(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => { await autorizarCustodiaRemanescente(tx, ctx, { osId: id, materialId: req(fd, "materialId"), quantidade: req(fd, "quantidade"), profissionalId: req(fd, "profissionalId", "custodiante"), justificativa: req(fd, "justificativa", "justificativa") }); return "Custódia remanescente autorizada."; }, [`/os/${id}`]);
}
export async function acaoAutonomo(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => {
    const op = fd.get("op");
    if (op === "coberto") { await marcarCoberto(tx, ctx, req(fd, "servicoId"), txt(fd, "cobertoPorId"), req(fd, "motivo", "motivo")); return "Marcado como coberto pelo acordo original."; }
    if (op === "adicional") { await adicionarAcordoAutonomo(tx, ctx, { osId: id, profissionalId: req(fd, "profissionalId"), base: req(fd, "base") as "visita", visitaId: txt(fd, "visitaId"), descricao: req(fd, "descricao", "descrição"), valorCentavos: moeda(fd, "valor", "valor") ?? 0, motivo: req(fd, "motivo", "justificativa") }); return "Acordo adicional registrado."; }
    await definirValorAutonomo(tx, ctx, req(fd, "servicoId"), moeda(fd, "valor", "valor") ?? 0, txt(fd, "descricao"), txt(fd, "motivo")); return "Valor combinado definido.";
  }, [`/os/${id}`]);
}
export async function acaoEmitirRelatorio(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => { const r = await emitirRelatorio(tx, ctx, { osId: id, visitaId: txt(fd, "visitaId"), anexosIds: lista(fd, "anexos") }); return `Relatório versão ${r.versao} emitido.`; }, [`/os/${id}`]);
}
export async function acaoCiencia(_: EstadoAcao, fd: FormData) {
  const id = String(fd.get("osId"));
  return executar(async (tx, ctx) => { await registrarCiencia(tx, ctx, req(fd, "relatorioId"), { situacao: req(fd, "situacao") as "registrada", nome: txt(fd, "nome"), observacao: txt(fd, "observacao"), assinatura: txt(fd, "assinatura") }); return "Ciência registrada."; }, [`/os/${id}`]);
}

/** OS completa em uma tela (AC-001..009). Recebe o estado da tela em JSON ("payload") + _idem. */
export async function acaoCriarOSCompleta(_: EstadoAcao, fd: FormData) {
  return executar(async (tx, ctx) => {
    const chave = req(fd, "_idem", "envio");
    let p: PayloadOSCompleta;
    try { p = JSON.parse(String(fd.get("payload") ?? "")); } catch { throw new ErroNegocio("Envio inválido. Recarregue a tela."); }
    if (!p?.os?.clienteId) throw new ErroNegocio("Escolha o cliente.", "clienteId");
    const ag = p.agenda;
    const r = await criarOSCompleta(tx, ctx, {
      chave,
      os: { origem: (["avulso", "contrato", "retorno_garantia"].includes(p.os.origem) ? p.os.origem : "avulso") as "avulso", clienteId: p.os.clienteId, localId: p.os.localId || null, contatoId: p.os.contatoId || null,
        descricao: String(p.os.descricao ?? ""), prioridade: p.os.prioridade || "normal", observacoes: p.os.observacoes || null, contratoId: p.os.contratoId || null, osOrigemId: p.os.osOrigemId || null,
        equipamentos: Array.isArray(p.os.equipamentos) ? p.os.equipamentos.map(String) : [], aprovada: !!p.os.aprovada || undefined,
        tipoServicoId: p.os.tipoServicoId || null, competencias: Array.isArray(p.os.competencias) ? p.os.competencias.map(String) : [], qtdProfissionais: Number(p.os.qtdProfissionais) || 1 },
      kit: Array.isArray(p.kit) ? p.kit.map((k) => ({ materialId: String(k.materialId ?? ""), quantidade: String(k.quantidade ?? "") })) : [],
      instrucoes: p.instrucoes || null,
      agenda: ag && ag.dia && ag.horaInicio && ag.horaFim ? { inicio: instanteSP(ag.dia, ag.horaInicio), fim: instanteSP(ag.dia, ag.horaFim), profissionalIds: Array.isArray(ag.profissionais) ? ag.profissionais.map(String) : [], responsavelId: ag.responsavelId || null, veiculoId: ag.veiculoId || null, ferramentaIds: Array.isArray(ag.ferramentas) ? ag.ferramentas.map(String) : [] } : null,
    });
    const falta = r.faltas.length ? ` Atenção: material em falta (${r.faltas.map((f) => f.nome).join(", ")}) — OS aguardando material.` : "";
    const msg = r.repetido ? `OS ${r.os.numero} já tinha sido criada.` : r.visita?.situacao === "agendada" ? `OS ${r.os.numero} criada e agendada.${falta}` : r.visita ? `OS ${r.os.numero} criada; visita na fila "Sem técnico".` : `OS ${r.os.numero} criada (sem visita: você não tem permissão de agenda).`;
    return { msg, redirecionar: `/os/${r.os.id}` };
  }, ["/os", "/agenda", "/visitas"]);
}


/** Design PR 6: entregar o kit da visita em 1 toque (almoxarifado). */
export async function acaoEntregarKit(_: EstadoAcao, fd: FormData) {
  const osId = String(fd.get("osId"));
  return executar(async (tx, ctx) => {
    const r = await entregarKitVisita(tx, ctx, { visitaId: req(fd, "visitaId"), chave: txt(fd, "_idem") });
    const falta = r.faltam.length ? ` Falta no estoque: ${r.faltam.map((f) => `${f.nome} (${f.quantidade.replace(/\.?0+$/, "")} ${f.unidade})`).join(", ")}.` : "";
    return r.entregues ? `${r.entregues} item(ns) entregue(s) ao técnico. Ficam em trânsito até ele confirmar o recebimento.${falta}` : `Nada novo para entregar.${falta}`;
  }, [`/os/${osId}`]);
}
