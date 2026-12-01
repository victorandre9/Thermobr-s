/**
 * OS completa em uma tela: cria OS + 1ª visita + (agendamento) + previsão do kit + reserva, tudo numa transação.
 * Tudo ou nada: qualquer erro (ex.: conflito de agenda) desfaz tudo, inclusive o número da OS.
 *
 * Permissões por seção (AC-009):
 *  - os.gerenciar: obrigatório (cria a OS e prevê o kit);
 *  - agenda.gerenciar: cria a visita e agenda; enviar agenda sem a permissão é recusado (seção forjada);
 *    sem a permissão, só a OS é criada, com o kit previsto na OS (R-ag-04 preservada);
 *  - material.movimentar: reserva o kit quando há data; sem a permissão o material fica só previsto.
 * Nunca agenda sem o envio do gestor (R-ag-11).
 */
import { and, eq, sql } from "drizzle-orm";
import type { DBOrTx } from "../db";
import { qc } from "../db/sql";
import { ordemServico, osItem, tipoServico, visita } from "../db/schema";
import { type Ctx, exigir, pode } from "../auth/contexto";
import { ErroAcesso, ErroNegocio } from "../erros";
import { auditar } from "./auditoria";
import { criarOS, recalcularEtapa, type ItemOS, type NovaOS } from "./os";
import { agendarVisita, criarVisita } from "./agenda";
import { validarCompetencias } from "./competencias";
import { validarKit, type KitItemEntrada } from "./tipos-servico";
import { atualizarSituacaoMaterialOS, type FaltaKit } from "./reservas-visita";

export interface NovaOSCompleta {
  /** Chave do envio (_idem): repetir a mesma chave devolve a OS já criada. */
  chave: string;
  os: Pick<NovaOS, "origem" | "clienteId" | "localId" | "contatoId" | "descricao" | "prioridade" | "observacoes" | "contratoId" | "osOrigemId" | "equipamentos" | "aprovada"> & {
    tipoServicoId?: string | null; competencias: string[]; qtdProfissionais: number;
  };
  /** Linhas que não são material de estoque (serviços, peças avulsas). */
  servicos?: ItemOS[];
  /** Kit editado na tela (cópia do tipo de serviço, com ajustes). */
  kit: KitItemEntrada[];
  instrucoes?: string | null;
  agenda?: { inicio: Date; fim: Date; profissionalIds: string[]; responsavelId?: string | null; veiculoId?: string | null; ferramentaIds?: string[] } | null;
}

export interface ResultadoOSCompleta { os: typeof ordemServico.$inferSelect; visita: typeof visita.$inferSelect | null; faltas: FaltaKit[]; repetido: boolean }

export async function criarOSCompleta(tx: DBOrTx, ctx: Ctx, d: NovaOSCompleta): Promise<ResultadoOSCompleta> {
  exigir(ctx, "os.gerenciar");
  const chave = d.chave?.trim();
  if (!chave || chave.length > 100) throw new ErroNegocio("Envio inválido. Recarregue a tela e tente de novo.");
  if (d.agenda && !pode(ctx, "agenda.gerenciar")) throw new ErroAcesso();

  // 1) idempotência: trava pela chave ANTES do contador; repetir devolve a OS já criada
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`${ctx.empresaId}:os-completa:${chave}`}, 0))`);
  const [ja] = await tx.select().from(ordemServico).where(and(eq(ordemServico.empresaId, ctx.empresaId), eq(ordemServico.chaveIdempotencia, chave)));
  if (ja) {
    const [v] = await tx.select().from(visita).where(and(eq(visita.osId, ja.id), eq(visita.sequencia, 1)));
    return { os: ja, visita: v ?? null, faltas: [], repetido: true };
  }

  // 2) validações dos caminhos novos (estritas)
  if (d.os.tipoServicoId) {
    const [t] = await tx.select().from(tipoServico).where(and(eq(tipoServico.id, d.os.tipoServicoId), eq(tipoServico.empresaId, ctx.empresaId)));
    if (!t) throw new ErroAcesso();
    if (!t.ativo) throw new ErroNegocio("Tipo de serviço inativo. Escolha outro.", "tipoServicoId");
  }
  const competencias = await validarCompetencias(tx, ctx, d.os.competencias, "competencias");
  if (!Number.isInteger(d.os.qtdProfissionais) || d.os.qtdProfissionais < 1 || d.os.qtdProfissionais > 10) throw new ErroNegocio("Profissionais necessários: de 1 a 10.", "qtdProfissionais");
  const kit = await validarKit(tx, ctx, d.kit, "kit");
  if (d.agenda) {
    if (!(d.agenda.fim > d.agenda.inicio)) throw new ErroNegocio("O fim deve ser posterior ao início.", "agenda");
    if (!d.agenda.profissionalIds.length) throw new ErroNegocio("Escolha ao menos um técnico ou salve sem data (vai para a fila Sem técnico).", "equipe");
  }

  // 3) OS com serviços + CÓPIA do kit (editar o tipo depois não altera esta OS)
  const itens: ItemOS[] = [
    ...(d.servicos ?? []),
    ...kit.map((k) => ({ tipo: "material" as const, descricao: k.nome, materialId: k.materialId, quantidade: k.quantidade, unidade: k.unidade })),
  ];
  const os = await criarOS(tx, ctx, { ...d.os, competenciasExigidas: competencias, qtdProfissionais: d.os.qtdProfissionais, tipoServicoId: d.os.tipoServicoId ?? null, itens, chaveIdempotencia: chave });

  // 4) visita 1 (só com agenda.gerenciar) — o kit fica ligado a ela; agenda se vier data e equipe
  let v: typeof visita.$inferSelect | null = null;
  if (pode(ctx, "agenda.gerenciar")) {
    v = await criarVisita(tx, ctx, os.id, { instrucoes: d.instrucoes ?? null });
    if (!d.os.tipoServicoId) {
      // sem tipo, criarVisita não adota o kit: liga os itens de material desta OS à visita 1
      await tx.update(osItem).set({ visitaId: v.id }).where(and(eq(osItem.osId, os.id), eq(osItem.tipo, "material"), sql`${qc(osItem.materialId)} is not null`, sql`${qc(osItem.visitaId)} is null`));
    }
    if (d.agenda) {
      // erro de conflito NÃO é capturado aqui: precisa desfazer a transação inteira (tudo ou nada)
      await agendarVisita(tx, ctx, v.id, d.agenda.inicio, d.agenda.fim, { profissionalIds: d.agenda.profissionalIds, responsavelId: d.agenda.responsavelId ?? null, veiculoId: d.agenda.veiculoId ?? null, ferramentaIds: d.agenda.ferramentaIds ?? [] }, null);
      [v] = await tx.select().from(visita).where(eq(visita.id, v.id));
    }
  }

  // 5) situação do material: kit vazio = sem necessidade; senão calculada pelas visitas (a reserva já ocorreu ao agendar)
  let faltas: FaltaKit[] = [];
  if (!kit.length) await tx.update(ordemServico).set({ situacaoMaterial: "sem_necessidade" }).where(eq(ordemServico.id, os.id));
  else faltas = await atualizarSituacaoMaterialOS(tx, ctx, os.id);
  await recalcularEtapa(tx, os.id);
  await auditar(tx, ctx, { acao: "os.criada_completa", entidadeTipo: "os", entidadeId: os.id, depois: { visitaId: v?.id ?? null, agendada: !!d.agenda, kit: kit.length, faltas: faltas.length } });
  const [final] = await tx.select().from(ordemServico).where(eq(ordemServico.id, os.id));
  return { os: final, visita: v, faltas, repetido: false };
}
