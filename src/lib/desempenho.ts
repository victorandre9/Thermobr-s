/** Definições do Desempenho v2 (design PR 7) — mostradas na tela junto de cada número. */
export const TOLERANCIA_MIN = 15;
export const JANELA_RETRABALHO_DIAS = 30;
export const AMOSTRA_MINIMA = 10;
export const amostra = (n: number): "poucos" | "ok" => (n < AMOSTRA_MINIMA ? "poucos" : "ok");
export const pct = (a: number, b: number): number | null => (b ? Math.round((a / b) * 100) : null);

export const DEFINICOES = {
  pontualidade: `Visitas com chegada (check-in) até ${TOLERANCIA_MIN} min depois do início previsto, sobre as finalizadas.`,
  retrabalho: `Visitas concluídas em que o mesmo equipamento recebeu outra visita em até ${JANELA_RETRABALHO_DIAS} dias, sobre as concluídas.`,
  tempo: "Média do check-in ao check-out das visitas finalizadas.",
  acimaKit: "OS do tipo em que algum material consumido (informado) passou do previsto, ou não estava no kit.",
  amostra: `Com menos de ${AMOSTRA_MINIMA} visitas o número muda muito com um caso só: aparece "poucos dados" e não entra em comparação.`,
} as const;
