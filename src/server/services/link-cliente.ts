/**
 * Página do cliente (design PR 11, decisões D4/D5). Sem login: o acesso é o token do link.
 * - só o hash do token fica no banco; um link ativo por visita; validade até 7 dias após o fim previsto;
 * - a leitura devolve só os dados do atendimento (sem telefone, endereço, documento ou valores);
 * - a avaliação (1 a 5) é de uso único e só depois do atendimento concluído.
 */
import { and, eq, gt, isNull } from "drizzle-orm";
import type { DBOrTx } from "../db";
import { agendaReserva, avaliacaoAtendimento, empresa, linkCliente, ordemServico, profissional, tipoServico, visita } from "../db/schema";
import { type Ctx, pode } from "../auth/contexto";
import { ErroAcesso, ErroNegocio } from "../erros";
import { exigirAcessoVisita } from "./escopo";
import { auditar } from "./auditoria";
import { gerarToken, hashToken } from "../auth/senha";
import { situacaoVisitaStatus } from "@/components/campo";

const VALIDADE_DIAS = 7;
const ROTULO_CLIENTE: Record<string, string> = { agendada: "Visita confirmada", "a-caminho": "Técnico a caminho", execucao: "Em atendimento", concluida: "Atendimento concluído", atencao: "Atendimento parcial", atrasada: "Atendimento não realizado", cancelada: "Visita cancelada" };

export async function gerarLinkCliente(tx: DBOrTx, ctx: Ctx, visitaId: string) {
  if (!pode(ctx, "os.gerenciar")) { // técnico responsável pela visita (D4); ajudante não troca o link já enviado
    await exigirAcessoVisita(tx, ctx, visitaId, "visita.executar");
    const [r] = await tx.select({ id: agendaReserva.id }).from(agendaReserva).where(and(eq(agendaReserva.visitaId, visitaId), eq(agendaReserva.ativo, true), eq(agendaReserva.papelNaVisita, "responsavel"), eq(agendaReserva.profissionalId, ctx.profissional?.id ?? "00000000-0000-0000-0000-000000000000")));
    if (!r) throw new ErroAcesso();
  }
  const [v] = await tx.select({ id: visita.id, fim: visita.fimPrevisto, checkout: visita.checkoutEm, situacao: visita.situacao }).from(visita).where(and(eq(visita.id, visitaId), eq(visita.empresaId, ctx.empresaId)));
  if (!v) throw new ErroAcesso();
  if (v.situacao === "cancelada") throw new ErroNegocio("Visita cancelada não tem página para o cliente.");
  const agora = new Date();
  // validade: 7 dias depois do fim REAL (check-out), senão do fim previsto; gerar de novo não estica o prazo
  const base = v.checkout ?? v.fim ?? agora;
  const expiraEm = new Date(base.getTime() + VALIDADE_DIAS * 86400_000); // prazo fixo: regerar não estica
  if (expiraEm <= agora) throw new ErroNegocio(`O prazo do link do cliente (${VALIDADE_DIAS} dias depois da visita) já passou.`);
  await tx.update(linkCliente).set({ revogadoEm: agora }).where(and(eq(linkCliente.visitaId, v.id), isNull(linkCliente.revogadoEm)));
  const token = gerarToken();
  const [l] = await tx.insert(linkCliente).values({ empresaId: ctx.empresaId, visitaId: v.id, tokenHash: hashToken(token), expiraEm, criadoPor: ctx.usuarioId }).returning({ id: linkCliente.id });
  await auditar(tx, ctx, { acao: "link_cliente.gerado", entidadeTipo: "visita", entidadeId: v.id, depois: { linkId: l.id, expiraEm } });
  return { token, expiraEm };
}

async function linkValido(dbx: DBOrTx, token: string) {
  if (!token || token.length < 20 || token.length > 100) return null;
  const [l] = await dbx.select().from(linkCliente).where(and(eq(linkCliente.tokenHash, hashToken(token)), isNull(linkCliente.revogadoEm), gt(linkCliente.expiraEm, new Date())));
  return l ?? null;
}

/** Dados mínimos do atendimento para o cliente, ou null (link inválido, revogado ou expirado — sem dizer qual). */
export async function lerLinkCliente(dbx: DBOrTx, token: string) {
  const l = await linkValido(dbx, token);
  if (!l) return null;
  const [v] = await dbx.select({ situacao: visita.situacao, resultado: visita.resultado, inicio: visita.inicioPrevisto, fim: visita.fimPrevisto, aCaminhoEm: visita.aCaminhoEm, checkoutEm: visita.checkoutEm, servico: tipoServico.nome, empresaNome: empresa.nome })
    .from(visita).innerJoin(ordemServico, eq(ordemServico.id, visita.osId)).innerJoin(empresa, eq(empresa.id, visita.empresaId)).leftJoin(tipoServico, eq(tipoServico.id, ordemServico.tipoServicoId)).where(eq(visita.id, l.visitaId));
  if (!v) return null;
  const [resp] = await dbx.select({ nome: profissional.nome }).from(agendaReserva).innerJoin(profissional, eq(profissional.id, agendaReserva.profissionalId))
    .where(and(eq(agendaReserva.visitaId, l.visitaId), eq(agendaReserva.ativo, true), eq(agendaReserva.papelNaVisita, "responsavel")));
  const [av] = await dbx.select({ nota: avaliacaoAtendimento.nota }).from(avaliacaoAtendimento).where(eq(avaliacaoAtendimento.visitaId, l.visitaId));
  const { st } = situacaoVisitaStatus(v.situacao, v.resultado, { aCaminho: !!v.aCaminhoEm });
  return {
    // só o nome do tipo de serviço: a descrição da OS é texto livre do escritório e pode ter dados internos
    empresa: v.empresaNome, servico: v.servico ?? "Atendimento técnico", inicio: v.inicio, fim: v.fim, concluidoEm: v.situacao === "finalizada" ? v.checkoutEm : null,
    tecnico: resp?.nome.split(" ")[0] ?? null, status: { st, rotulo: ROTULO_CLIENTE[st] ?? "Atendimento" },
    avaliacao: av?.nota ?? null, podeAvaliar: v.situacao === "finalizada" && !av,
  };
}

/** Avaliação do cliente (1 a 5) — uma vez por visita, só depois do atendimento concluído. */
export async function avaliarPorLink(tx: DBOrTx, token: string, d: { nota: number; comentario?: string | null }) {
  const l = await linkValido(tx, token);
  if (!l) throw new ErroNegocio("Este link expirou ou não é mais válido. Peça um novo ao escritório.");
  if (!Number.isInteger(d.nota) || d.nota < 1 || d.nota > 5) throw new ErroNegocio("Escolha uma nota de 1 a 5.", "nota");
  const [v] = await tx.select({ situacao: visita.situacao }).from(visita).where(eq(visita.id, l.visitaId)).for("update");
  if (v?.situacao !== "finalizada") throw new ErroNegocio("A avaliação abre quando o atendimento for concluído.");
  // confere de novo o link depois de travar a visita (pode ter sido revogado no meio)
  const [aindaValido] = await tx.select({ id: linkCliente.id }).from(linkCliente).where(and(eq(linkCliente.id, l.id), isNull(linkCliente.revogadoEm), gt(linkCliente.expiraEm, new Date()))).for("update");
  if (!aindaValido) throw new ErroNegocio("Este link expirou ou não é mais válido. Peça um novo ao escritório.");
  const [ja] = await tx.select({ id: avaliacaoAtendimento.id }).from(avaliacaoAtendimento).where(eq(avaliacaoAtendimento.visitaId, l.visitaId));
  if (ja) throw new ErroNegocio("Este atendimento já foi avaliado. Obrigado!");
  const comentario = d.comentario?.trim().slice(0, 500) || null;
  await tx.insert(avaliacaoAtendimento).values({ empresaId: l.empresaId, visitaId: l.visitaId, linkId: l.id, nota: d.nota, comentario });
  await tx.update(linkCliente).set({ usadoEm: new Date() }).where(eq(linkCliente.id, l.id));
}
