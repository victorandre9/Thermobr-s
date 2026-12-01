/** Regras puras do Painel do dia (design PR 5). */
import { fmtHora, intervaloDiaSP } from "./datas";

export const HORA_INI = 7;
export const HORA_FIM = 19;
const MIN_LARGURA = 4; // % — bloco curto continua tocável e legível

/** Posição do bloco na linha do tempo do dia (7h–19h, horário de São Paulo), em %. */
export function blocoTimeline(inicio: Date, fim: Date, dia: string): { esquerda: number; largura: number } {
  const [d0] = intervaloDiaSP(dia);
  const a = d0.getTime() + HORA_INI * 3600_000, b = d0.getTime() + HORA_FIM * 3600_000, total = b - a;
  const passo = total / (HORA_FIM - HORA_INI);
  let i = Math.max(a, Math.min(inicio.getTime(), b - passo));
  let f = Math.min(b, Math.max(fim.getTime(), a + passo));
  if (f <= i) f = i + passo;
  i = Math.max(a, i); f = Math.min(b, f);
  const esquerda = ((i - a) / total) * 100;
  const largura = Math.max(MIN_LARGURA, ((f - i) / total) * 100);
  return { esquerda: Math.min(esquerda, 100 - largura), largura };
}

/** Motivo do atraso (ou null): agendada que passou do início; em atendimento que passou do fim previsto. */
export function atrasoVisita(v: { situacao: string | null; inicio: Date; fim: Date }, agora: Date): string | null {
  if (v.situacao === "agendada" && v.inicio < agora) return `Não iniciada — previsto ${fmtHora(v.inicio)}`;
  if (v.situacao === "em_atendimento" && v.fim < agora) return `Passou do fim previsto (${fmtHora(v.fim)})`;
  return null;
}

/** Arrastar para reatribuir: só visita agendada, para outro técnico. */
export function podeSoltar(origem: { profissionalId: string; situacao: string | null; visitaId: string | null }, destinoProfissionalId: string): boolean {
  return !!origem.visitaId && origem.situacao === "agendada" && origem.profissionalId !== destinoProfissionalId;
}
