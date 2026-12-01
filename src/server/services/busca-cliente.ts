/**
 * Nova OS (design PR 4): busca de cliente por nome, telefone, documento ou endereço,
 * e histórico dos equipamentos do cliente (últimos serviços). Só leitura.
 */
import { and, eq, inArray, sql, type SQL } from "drizzle-orm";
import type { DBOrTx } from "../db";
import { cliente, clienteContato, clienteLocal, equipamento, ordemServico, visita, visitaExecucao } from "../db/schema";
import { type Ctx, exigir } from "../auth/contexto";
import { ErroAcesso } from "../erros";
import { qc } from "../db/sql";

const COM = "áàâãäéèêëíìîïóòôõöúùûüç";
const SEM = "aaaaaeeeeiiiiooooouuuuc";
/** minúsculas e sem acento, no banco */
const norm = (col: unknown) => sql`translate(lower(coalesce(${col}, '')), ${COM}, ${SEM})`;
const normJS = (s: string) => [...s.toLowerCase()].map((ch) => { const i = COM.indexOf(ch); return i >= 0 ? SEM[i] : ch; }).join("");
const digitos = (col: unknown) => sql`regexp_replace(coalesce(${col}, ''), '\\D', '', 'g')`;

export async function buscarClientes(dbx: DBOrTx, ctx: Ctx, q: string, limite = 8) {
  exigir(ctx, "cliente.ver", "empresa");
  const t = normJS(q.trim());
  if (t.length < 2) return [];
  const like = `%${t.replace(/[%_\\]/g, (m) => "\\" + m)}%`;
  const dig = t.replace(/\D/g, "");
  const conds: SQL[] = [
    sql`${norm(qc(cliente.nome))} like ${like}`,
    sql`exists (select 1 from ${clienteLocal} l where l.cliente_id = ${qc(cliente.id)} and (${norm(sql`l.logradouro`)} like ${like} or ${norm(sql`l.bairro`)} like ${like} or ${norm(sql`l.cidade`)} like ${like} or ${norm(sql`l.nome`)} like ${like}))`,
  ];
  if (dig.length >= 3) {
    const dl = `%${dig}%`;
    conds.push(sql`${digitos(qc(cliente.documento))} like ${dl}`, sql`${digitos(qc(cliente.telefone))} like ${dl}`,
      sql`exists (select 1 from ${clienteContato} ct where ct.cliente_id = ${qc(cliente.id)} and ${digitos(sql`ct.telefone`)} like ${dl})`);
  }
  const rows = await dbx.select({
    id: cliente.id, nome: cliente.nome, telefone: cliente.telefone,
    bairro: sql<string | null>`(select l.bairro from ${clienteLocal} l where l.cliente_id = ${qc(cliente.id)} order by l.nome limit 1)`,
  }).from(cliente).where(and(eq(cliente.empresaId, ctx.empresaId), eq(cliente.ativo, true), sql`(${sql.join(conds, sql` or `)})`))
    .orderBy(cliente.nome).limit(limite);
  return rows.map((r) => ({ id: r.id, nome: r.nome, detalhe: [r.telefone, r.bairro].filter(Boolean).join(" · ") }));
}

/** Últimos serviços de cada equipamento ativo do cliente (até `porEquipamento`). */
export async function historicoEquipamentos(dbx: DBOrTx, ctx: Ctx, clienteId: string, porEquipamento = 3) {
  exigir(ctx, "os.gerenciar");
  const [cli] = await dbx.select({ id: cliente.id }).from(cliente).where(and(eq(cliente.id, clienteId), eq(cliente.empresaId, ctx.empresaId)));
  if (!cli) throw new ErroAcesso();
  const eqs = await dbx.select({ id: equipamento.id, identificacao: equipamento.identificacao, tipo: equipamento.tipo })
    .from(equipamento).where(and(eq(equipamento.clienteId, clienteId), eq(equipamento.ativo, true)));
  if (!eqs.length) return [];
  const ex = await dbx.select({ equipamentoId: visitaExecucao.equipamentoId, servico: visitaExecucao.servicoRealizado, resultado: visitaExecucao.resultado, quando: visita.checkoutEm, osNumero: ordemServico.numero })
    .from(visitaExecucao).innerJoin(visita, eq(visita.id, visitaExecucao.visitaId)).innerJoin(ordemServico, eq(ordemServico.id, visita.osId))
    .where(and(inArray(visitaExecucao.equipamentoId, eqs.map((e) => e.id)), eq(visita.situacao, "finalizada")))
    .orderBy(sql`${visita.checkoutEm} desc nulls last`);
  return eqs.map((e) => ({ equipamentoId: e.id, nome: [e.identificacao, e.tipo].filter(Boolean).join(" · "), servicos: ex.filter((x) => x.equipamentoId === e.id).slice(0, porEquipamento) }));
}
