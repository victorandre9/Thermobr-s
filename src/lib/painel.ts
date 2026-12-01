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

/** Mapa por bairro (D6: sem GPS — posição pelo bairro do endereço). Bairros com atraso primeiro, depois por nome. */
export function agruparPorBairro(
  linhas: Array<{ visitaId: string | null; bairro: string | null; situacao: string | null; resultado: string | null; aCaminho: boolean; tecnico: string; inicio: Date; fim: Date }>,
  agora: Date,
) {
  const mapa = new Map<string, { bairro: string; visitas: Set<string>; tecnicos: Set<string>; porStatus: Record<string, number> }>();
  const contadas = new Set<string>();
  for (const l of linhas) {
    if (!l.visitaId || l.situacao === "cancelada") continue;
    const nome = l.bairro?.trim() || "Sem bairro";
    const chave = nome.toLocaleLowerCase("pt-BR");
    const g = mapa.get(chave) ?? { bairro: nome, visitas: new Set(), tecnicos: new Set(), porStatus: {} };
    g.tecnicos.add(l.tecnico);
    if (!contadas.has(l.visitaId)) {
      contadas.add(l.visitaId); g.visitas.add(l.visitaId);
      const st = l.situacao === "agendada" && l.aCaminho ? "a-caminho" : atrasoVisita({ situacao: l.situacao, inicio: l.inicio, fim: l.fim }, agora) ? "atrasada"
        : l.situacao === "em_atendimento" ? "execucao" : l.situacao === "finalizada" ? (l.resultado === "concluida" ? "concluida" : "atencao") : l.situacao === "agendada" ? "agendada" : "atencao";
      g.porStatus[st] = (g.porStatus[st] ?? 0) + 1;
    }
    mapa.set(chave, g);
  }
  return [...mapa.values()].map((g) => ({ bairro: g.bairro, total: g.visitas.size, tecnicos: [...g.tecnicos].sort(), porStatus: g.porStatus }))
    .sort((a, b) => (b.porStatus.atrasada ? 1 : 0) - (a.porStatus.atrasada ? 1 : 0) || (a.bairro === "Sem bairro" ? 1 : 0) - (b.bairro === "Sem bairro" ? 1 : 0) || a.bairro.localeCompare(b.bairro, "pt-BR"));
}
