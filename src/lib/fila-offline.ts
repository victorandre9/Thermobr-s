/**
 * Fila no celular para o técnico sem internet (design PR 12, D2). Pura: o armazenamento é injetado
 * (localStorage no navegador, memória nos testes). Só ações em que a hora importa: a caminho e check-in.
 */
export type TipoOffline = "a_caminho" | "checkin";
export type ItemFila = { id: string; tipo: TipoOffline; visitaId: string; horaAparelho: string };
export type Armazem = { ler: () => string | null; gravar: (v: string) => void };

export function criarFila(a: Armazem) {
  const listar = (): ItemFila[] => {
    try { const v = JSON.parse(a.ler() ?? "[]"); return Array.isArray(v) ? v.filter((i) => i && typeof i.visitaId === "string" && (i.tipo === "a_caminho" || i.tipo === "checkin")) : []; } catch { return []; }
  };
  const salvar = (l: ItemFila[]) => a.gravar(JSON.stringify(l));
  return {
    listar,
    /** mesma ação na mesma visita não duplica: vale o primeiro toque */
    adicionar(i: Omit<ItemFila, "id">) {
      const l = listar();
      if (l.some((x) => x.tipo === i.tipo && x.visitaId === i.visitaId)) return;
      salvar([...l, { ...i, id: `${i.tipo}:${i.visitaId}` }]);
    },
    remover(id: string) { salvar(listar().filter((x) => x.id !== id)); },
  };
}

/** Aceita a hora do celular de até 48 h atrás e no máximo 5 min no futuro (relógio do aparelho adiantado). */
export function horaAparelhoAceitavel(h: Date, agora: Date): boolean {
  const t = h.getTime();
  return Number.isFinite(t) && t <= agora.getTime() + 5 * 60000 && t >= agora.getTime() - 48 * 3600_000;
}

/** POST com cookie só da própria origem (o envio da fila é JSON via fetch). */
export function origemPermitida(origin: string | null, host: string | null): boolean {
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}
