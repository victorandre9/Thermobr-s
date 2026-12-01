/**
 * Registros feitos sem internet (design PR 12, decisão D2): aplica a MESMA regra do registro online
 * (a caminho / check-in, com o horário do servidor ao receber) e guarda também a hora do celular,
 * marcada como "registrado sem internet" e auditada. Reenviar não duplica nem muda as horas.
 */
import { eq } from "drizzle-orm";
import type { DBOrTx } from "../db";
import { visita } from "../db/schema";
import type { Ctx } from "../auth/contexto";
import { ErroNegocio } from "../erros";
import { auditar } from "./auditoria";
import { checkin, marcarACaminho } from "./execucao";
import { horaAparelhoAceitavel, type TipoOffline } from "@/lib/fila-offline";

export async function registrarSemInternet(tx: DBOrTx, ctx: Ctx, d: { tipo: TipoOffline; visitaId: string; horaAparelho: Date }) {
  if (!horaAparelhoAceitavel(d.horaAparelho, new Date())) throw new ErroNegocio("Hora do celular fora do aceitável. Confira a data e a hora do aparelho.");
  let repetido: boolean;
  if (d.tipo === "a_caminho") {
    repetido = (await marcarACaminho(tx, ctx, d.visitaId)).repetido;
    if (!repetido) await tx.update(visita).set({ aCaminhoAparelhoEm: d.horaAparelho }).where(eq(visita.id, d.visitaId));
  } else {
    repetido = !!(await checkin(tx, ctx, d.visitaId)).repetido;
    if (!repetido) await tx.update(visita).set({ checkinAparelhoEm: d.horaAparelho }).where(eq(visita.id, d.visitaId));
  }
  if (!repetido) await auditar(tx, ctx, { acao: "visita.registro_sem_internet", entidadeTipo: "visita", entidadeId: d.visitaId, depois: { tipo: d.tipo, horaAparelho: d.horaAparelho, recebidoEm: new Date() } });
  return { repetido };
}
