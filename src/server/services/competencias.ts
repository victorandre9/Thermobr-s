/**
 * Catálogo de competências (lista fechada por empresa).
 * O código é gravado em profissional.competencias, ordem_servico.competencias_exigidas e tipo_servico.competencias.
 * Validação estrita (código precisa existir e estar ativo) só nos caminhos novos; os antigos apenas normalizam.
 */
import { and, asc, eq, inArray } from "drizzle-orm";
import type { DBOrTx } from "../db";
import { competencia } from "../db/schema";
import { type Ctx, exigir, pode } from "../auth/contexto";
import { ErroAcesso, ErroNegocio } from "../erros";
import { auditar } from "./auditoria";

/** Normaliza um código: minúsculas, sem espaços nas pontas, espaços internos viram "_". */
export function normalizarCodigo(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, "_");
}

/** Normaliza uma lista: códigos normalizados, sem vazios, sem repetição. */
export function normalizarCompetencias(lista: string[]): string[] {
  return [...new Set(lista.map(normalizarCodigo).filter(Boolean))];
}

function podeLer(ctx: Ctx) {
  return pode(ctx, "configuracao.gerenciar") || pode(ctx, "profissional.gerenciar") || pode(ctx, "os.gerenciar") || pode(ctx, "agenda.gerenciar");
}

export async function listarCompetencias(dbx: DBOrTx, ctx: Ctx, opts: { apenasAtivas?: boolean } = {}) {
  if (!podeLer(ctx)) throw new ErroAcesso();
  const conds = [eq(competencia.empresaId, ctx.empresaId)];
  if (opts.apenasAtivas) conds.push(eq(competencia.ativo, true));
  return dbx.select().from(competencia).where(and(...conds)).orderBy(asc(competencia.nome));
}

export async function salvarCompetencia(tx: DBOrTx, ctx: Ctx, id: string | null, d: { codigo?: string; nome: string; ativo?: boolean }) {
  exigir(ctx, "configuracao.gerenciar");
  const nome = d.nome.trim();
  if (!nome) throw new ErroNegocio("Informe o nome da competência.", "nome");
  if (id) {
    const [antes] = await tx.select().from(competencia).where(and(eq(competencia.id, id), eq(competencia.empresaId, ctx.empresaId)));
    if (!antes) throw new ErroAcesso();
    // o código não muda: ele é o valor gravado nos profissionais e nas OS
    const [r] = await tx.update(competencia).set({ nome, ativo: d.ativo ?? antes.ativo }).where(eq(competencia.id, id)).returning();
    await auditar(tx, ctx, { acao: "competencia.alterada", entidadeTipo: "competencia", entidadeId: id, antes, depois: r });
    return r;
  }
  const codigo = normalizarCodigo(d.codigo ?? nome);
  if (!codigo) throw new ErroNegocio("Informe o código da competência.", "codigo");
  const [existe] = await tx.select({ id: competencia.id }).from(competencia).where(and(eq(competencia.empresaId, ctx.empresaId), eq(competencia.codigo, codigo)));
  if (existe) throw new ErroNegocio(`Já existe a competência "${codigo}".`, "codigo");
  const [r] = await tx.insert(competencia).values({ empresaId: ctx.empresaId, codigo, nome, ativo: d.ativo ?? true }).returning();
  await auditar(tx, ctx, { acao: "competencia.criada", entidadeTipo: "competencia", entidadeId: r.id, depois: r });
  return r;
}

/**
 * Validação estrita: todos os códigos precisam existir no catálogo da empresa e estar ativos.
 * Devolve a lista normalizada. Usada pelos caminhos novos (tipo de serviço, OS completa).
 */
export async function validarCompetencias(dbx: DBOrTx, ctx: Pick<Ctx, "empresaId">, codigos: string[], campo = "competencias"): Promise<string[]> {
  const lista = normalizarCompetencias(codigos);
  if (!lista.length) return [];
  const rows = await dbx.select({ codigo: competencia.codigo }).from(competencia)
    .where(and(eq(competencia.empresaId, ctx.empresaId), eq(competencia.ativo, true), inArray(competencia.codigo, lista)));
  const ok = new Set(rows.map((r) => r.codigo));
  const fora = lista.filter((c) => !ok.has(c));
  if (fora.length) throw new ErroNegocio(`Competência fora da lista cadastrada: ${fora.join(", ")}. Cadastre em Configurações → Competências.`, campo);
  return lista;
}
