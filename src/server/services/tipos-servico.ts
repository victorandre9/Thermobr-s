/**
 * Tipos de serviço: modelo mínimo (nome, competências, nº de técnicos, duração, kit de material)
 * usado para preencher a Nova OS. O kit é COPIADO para a OS na criação; editar o tipo depois
 * não altera OS existentes. Tipo desativado some da Nova OS, mas continua nas OS antigas.
 */
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { DBOrTx } from "../db";
import { qc } from "../db/sql";
import { competencia, material, materialMovimento, ordemServico, tipoServico, tipoServicoKitItem } from "../db/schema";
import { type Ctx, exigir, pode } from "../auth/contexto";
import { ErroAcesso, ErroNegocio } from "../erros";
import { fromMilli, parseQtdInput, toMilli, UNIDADES } from "@/lib/quantidade";
import { MODELOS_SERVICO } from "@/lib/modelos-servico";
import { auditar } from "./auditoria";
import { validarCompetencias } from "./competencias";

export interface KitItemEntrada { materialId: string; quantidade: string }
export interface DadosTipoServico {
  nome: string; competencias: string[]; qtdProfissionais: number; duracaoMin: number; ativo?: boolean;
  kit: KitItemEntrada[]; versao?: number; referencia?: string | null;
}

function podeLer(ctx: Ctx) {
  return pode(ctx, "configuracao.gerenciar") || pode(ctx, "os.gerenciar");
}

/** Valida e normaliza o kit (material ativo da empresa, quantidade conforme a unidade, sem repetição). */
export async function validarKit(dbx: DBOrTx, ctx: Pick<Ctx, "empresaId">, kit: KitItemEntrada[], campo = "kit") {
  const linhas = kit.filter((k) => k.materialId);
  if (!linhas.length) return [] as Array<{ materialId: string; quantidade: string; nome: string; unidade: string }>;
  const ids = linhas.map((k) => k.materialId);
  if (new Set(ids).size !== ids.length) throw new ErroNegocio("O mesmo material aparece mais de uma vez no kit.", campo);
  const mats = await dbx.select().from(material).where(and(eq(material.empresaId, ctx.empresaId), inArray(material.id, ids)));
  return linhas.map((k) => {
    const m = mats.find((x) => x.id === k.materialId);
    if (!m) throw new ErroNegocio("Material do kit inválido.", campo);
    if (!m.ativo) throw new ErroNegocio(`Material inativo no kit: ${m.nome}.`, campo);
    let q: string;
    try { q = parseQtdInput(String(k.quantidade ?? ""), m.unidade); } catch (e) { throw new ErroNegocio(`${m.nome}: ${(e as Error).message}.`, campo); }
    return { materialId: m.id, quantidade: q, nome: m.nome, unidade: m.unidade };
  });
}

export async function listarTiposServico(dbx: DBOrTx, ctx: Ctx, opts: { apenasAtivos?: boolean } = {}) {
  if (!podeLer(ctx)) throw new ErroAcesso();
  const conds = [eq(tipoServico.empresaId, ctx.empresaId)];
  if (opts.apenasAtivos) conds.push(eq(tipoServico.ativo, true));
  const tipos = await dbx.select().from(tipoServico).where(and(...conds)).orderBy(asc(tipoServico.nome));
  if (!tipos.length) return [];
  const itens = await dbx.select({ k: tipoServicoKitItem, nome: material.nome, especificacao: material.especificacao, unidade: material.unidade })
    .from(tipoServicoKitItem).innerJoin(material, eq(material.id, tipoServicoKitItem.materialId))
    .where(inArray(tipoServicoKitItem.tipoServicoId, tipos.map((t) => t.id))).orderBy(asc(tipoServicoKitItem.ordem));
  return tipos.map((t) => ({
    ...t,
    kit: itens.filter((i) => i.k.tipoServicoId === t.id).map((i) => ({ materialId: i.k.materialId, quantidade: i.k.quantidade, nome: i.nome, especificacao: i.especificacao, unidade: i.unidade })),
  }));
}

export async function obterTipoServico(dbx: DBOrTx, ctx: Ctx, id: string) {
  if (!podeLer(ctx)) throw new ErroAcesso();
  const [t] = await dbx.select().from(tipoServico).where(and(eq(tipoServico.id, id), eq(tipoServico.empresaId, ctx.empresaId)));
  if (!t) throw new ErroAcesso();
  const kit = await dbx.select({ materialId: tipoServicoKitItem.materialId, quantidade: tipoServicoKitItem.quantidade }).from(tipoServicoKitItem)
    .where(eq(tipoServicoKitItem.tipoServicoId, id)).orderBy(asc(tipoServicoKitItem.ordem));
  return { ...t, kit };
}

export async function salvarTipoServico(tx: DBOrTx, ctx: Ctx, id: string | null, d: DadosTipoServico) {
  exigir(ctx, "configuracao.gerenciar");
  const nome = d.nome.trim();
  if (!nome) throw new ErroNegocio("Informe o nome do tipo de serviço.", "nome");
  if (!Number.isInteger(d.qtdProfissionais) || d.qtdProfissionais < 1 || d.qtdProfissionais > 10) throw new ErroNegocio("Profissionais necessários: de 1 a 10.", "qtdProfissionais");
  if (!Number.isInteger(d.duracaoMin) || d.duracaoMin < 15 || d.duracaoMin > 1440) throw new ErroNegocio("Duração: de 15 minutos a 24 horas.", "duracaoMin");
  const competencias = await validarCompetencias(tx, ctx, d.competencias);
  const kit = await validarKit(tx, ctx, d.kit);
  const [mesmoNome] = await tx.select({ id: tipoServico.id }).from(tipoServico).where(and(eq(tipoServico.empresaId, ctx.empresaId), sql`lower(${qc(tipoServico.nome)}) = lower(${nome})`));
  if (mesmoNome && mesmoNome.id !== id) throw new ErroNegocio(`Já existe um tipo de serviço chamado "${nome}".`, "nome");
  const dados = { nome, competencias, qtdProfissionais: d.qtdProfissionais, duracaoMin: d.duracaoMin, ativo: d.ativo ?? true, ...(d.referencia !== undefined ? { referencia: d.referencia?.trim() || null } : {}) };

  let r: typeof tipoServico.$inferSelect;
  if (id) {
    const [antes] = await tx.select().from(tipoServico).where(and(eq(tipoServico.id, id), eq(tipoServico.empresaId, ctx.empresaId))).for("update");
    if (!antes) throw new ErroAcesso();
    if (d.versao !== undefined && d.versao !== antes.versao) throw new ErroNegocio("Este tipo de serviço foi alterado por outro usuário. Recarregue a tela e refaça a alteração.");
    [r] = await tx.update(tipoServico).set({ ...dados, versao: antes.versao + 1 }).where(eq(tipoServico.id, id)).returning();
    await tx.delete(tipoServicoKitItem).where(eq(tipoServicoKitItem.tipoServicoId, id));
    await auditar(tx, ctx, { acao: "tipo_servico.alterado", entidadeTipo: "tipo_servico", entidadeId: id, antes, depois: { ...r, kit } });
  } else {
    [r] = await tx.insert(tipoServico).values({ ...dados, empresaId: ctx.empresaId }).returning();
    await auditar(tx, ctx, { acao: "tipo_servico.criado", entidadeTipo: "tipo_servico", entidadeId: r.id, depois: { ...r, kit } });
  }
  if (kit.length) await tx.insert(tipoServicoKitItem).values(kit.map((k, i) => ({ tipoServicoId: r.id, materialId: k.materialId, quantidade: k.quantidade, ordem: i })));
  return r;
}

// ---------------------------------------------------------------- modelos de partida (genéricos)
/**
 * Cria tipos a partir dos modelos genéricos: INATIVOS e SEM KIT (a empresa revisa e ativa).
 * Competências que faltarem no catálogo são criadas. Nome já existente é pulado (idempotente).
 */
export async function criarTiposDeModelos(tx: DBOrTx, ctx: Ctx, chaves: string[]) {
  exigir(ctx, "configuracao.gerenciar");
  const escolhidos = MODELOS_SERVICO.filter((m) => chaves.includes(m.chave));
  if (!escolhidos.length) throw new ErroNegocio("Escolha ao menos um modelo.");
  const criados: string[] = []; const pulados: string[] = [];
  for (const m of escolhidos) {
    for (const c of m.competencias) await tx.insert(competencia).values({ empresaId: ctx.empresaId, codigo: c.codigo, nome: c.nome }).onConflictDoNothing();
    const [ja] = await tx.select({ id: tipoServico.id }).from(tipoServico).where(and(eq(tipoServico.empresaId, ctx.empresaId), sql`lower(${qc(tipoServico.nome)}) = lower(${m.nome})`));
    if (ja) { pulados.push(m.nome); continue; }
    const [r] = await tx.insert(tipoServico).values({ empresaId: ctx.empresaId, nome: m.nome, competencias: m.competencias.map((c) => c.codigo), qtdProfissionais: m.qtdProfissionais, duracaoMin: m.duracaoMin, ativo: false, modelo: m.chave, referencia: m.referencia.join("\n") }).returning();
    await auditar(tx, ctx, { acao: "tipo_servico.criado_de_modelo", entidadeTipo: "tipo_servico", entidadeId: r.id, depois: { modelo: m.chave, nome: m.nome } });
    criados.push(m.nome);
  }
  return { criados, pulados };
}

// ---------------------------------------------------------------- sugestão de kit pelo uso
export const MINIMO_OS_SUGESTAO = 3;
export interface LinhaSugestaoKit { materialId: string; nome: string; unidade: string; presenca: number; mediana: string; media: string; sugerida: string; incluir: boolean }

/**
 * Sugere o kit a partir do consumo CONFERIDO nas últimas OS concluídas deste tipo.
 * Entra no kit o material usado em pelo menos metade das OS; a quantidade é a mediana de quando foi usado
 * (arredondada para cima em unidades inteiras). Com menos de 3 OS, só mostra os dados (sem sugerir).
 */
export async function sugestaoKitPorUso(dbx: DBOrTx, ctx: Ctx, tipoId: string, limite = 10) {
  if (!podeLer(ctx)) throw new ErroAcesso();
  const [t] = await dbx.select({ id: tipoServico.id }).from(tipoServico).where(and(eq(tipoServico.id, tipoId), eq(tipoServico.empresaId, ctx.empresaId)));
  if (!t) throw new ErroAcesso();
  const oss = await dbx.select({ id: ordemServico.id }).from(ordemServico)
    .where(and(eq(ordemServico.empresaId, ctx.empresaId), eq(ordemServico.tipoServicoId, tipoId), inArray(ordemServico.etapa, ["servico_concluido", "encerrada"])))
    .orderBy(desc(ordemServico.criadoEm)).limit(Math.max(1, Math.min(limite, 50)));
  const n = oss.length;
  if (!n) return { osAnalisadas: 0, minimo: MINIMO_OS_SUGESTAO, suficiente: false, linhas: [] as LinhaSugestaoKit[] };
  const usos = await dbx.select({ osId: materialMovimento.osId, materialId: materialMovimento.materialId, q: sql<string>`sum(${qc(materialMovimento.quantidade)})` }).from(materialMovimento)
    .where(and(inArray(materialMovimento.osId, oss.map((o) => o.id)), eq(materialMovimento.tipo, "consumo"), eq(materialMovimento.status, "confirmado")))
    .groupBy(materialMovimento.osId, materialMovimento.materialId);
  const ids = [...new Set(usos.map((u) => u.materialId))];
  const mats = ids.length ? await dbx.select({ id: material.id, nome: material.nome, unidade: material.unidade }).from(material).where(inArray(material.id, ids)) : [];
  const suficiente = n >= MINIMO_OS_SUGESTAO;
  const linhas = ids.map((id) => {
    const valores = usos.filter((u) => u.materialId === id).map((u) => toMilli(u.q)).filter((v) => v > 0n).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const m = mats.find((x) => x.id === id)!;
    const meio = Math.floor(valores.length / 2);
    const mediana = valores.length % 2 ? valores[meio] : (valores[meio - 1] + valores[meio]) / 2n;
    const media = valores.reduce((a, b) => a + b, 0n) / BigInt(n);
    const inteira = !UNIDADES[m.unidade]?.fracionavel;
    const sugerida = inteira ? ((mediana + 999n) / 1000n) * 1000n : mediana;
    return { materialId: id, nome: m.nome, unidade: m.unidade, presenca: valores.length, mediana: fromMilli(mediana), media: fromMilli(media), sugerida: fromMilli(sugerida), incluir: suficiente && valores.length * 2 >= n };
  }).sort((a, b) => b.presenca - a.presenca || a.nome.localeCompare(b.nome));
  return { osAnalisadas: n, minimo: MINIMO_OS_SUGESTAO, suficiente, linhas };
}

/** Troca o kit do tipo pelas linhas escolhidas da sugestão (mesmas validações do cadastro). */
export async function aplicarSugestaoKit(tx: DBOrTx, ctx: Ctx, tipoId: string, materialIds: string[], versao: number) {
  exigir(ctx, "configuracao.gerenciar");
  const sug = await sugestaoKitPorUso(tx, ctx, tipoId);
  if (!sug.suficiente) throw new ErroNegocio(`São necessárias ao menos ${sug.minimo} OS concluídas deste tipo para sugerir o kit.`);
  const escolhidas = sug.linhas.filter((l) => materialIds.includes(l.materialId));
  if (!escolhidas.length) throw new ErroNegocio("Marque ao menos um material da sugestão.");
  const t = await obterTipoServico(tx, ctx, tipoId);
  return salvarTipoServico(tx, ctx, tipoId, { nome: t.nome, competencias: t.competencias, qtdProfissionais: t.qtdProfissionais, duracaoMin: t.duracaoMin, ativo: t.ativo, versao,
    kit: escolhidas.map((l) => ({ materialId: l.materialId, quantidade: l.sugerida })) });
}
