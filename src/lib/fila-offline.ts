/**
 * Fila no celular para o técnico sem internet (design PR 12, D2). Pura: o armazenamento é injetado
 * (localStorage no navegador, memória nos testes). Só ações em que a hora importa: a caminho e check-in.
 * Nada some calado: falha ao guardar é informada; item recusado fica na fila com o motivo até o técnico descartar.
 */
export type TipoOffline = "a_caminho" | "checkin";
export type ItemFila = { id: string; tipo: TipoOffline; visitaId: string; horaAparelho: string; /** usuário que registrou: só ele envia */ dono: string; /** motivo da recusa do servidor (fica na fila até descartar) */ erro?: string };
/** gravar devolve false quando o aparelho não guardou (cota cheia, modo privado…) */
export type Armazem = { ler: () => string | null; gravar: (v: string) => boolean | void };

export function criarFila(a: Armazem) {
  const valido = (i: ItemFila) => i && typeof i.visitaId === "string" && typeof i.dono === "string" && (i.tipo === "a_caminho" || i.tipo === "checkin");
  const ler = (): { itens: ItemFila[]; corrompido: string | null } => {
    const bruto = a.ler();
    try { const v = JSON.parse(bruto ?? "[]"); return { itens: Array.isArray(v) ? v.filter(valido) : [], corrompido: Array.isArray(v) ? null : bruto }; }
    catch { return { itens: [], corrompido: bruto }; }
  };
  const salvar = (l: ItemFila[]) => { const s = JSON.stringify(l); return a.gravar(s) !== false && a.ler() === s; };
  return {
    listar: () => ler().itens,
    /** itens de um usuário (outro usuário no mesmo celular não envia nem apaga os registros de quem saiu) */
    doDono: (dono: string) => ler().itens.filter((x) => x.dono === dono),
    /** true quando ficou guardado (ou já estava); false se o aparelho não guardou ou a fila está corrompida */
    adicionar(i: Omit<ItemFila, "id" | "erro">): boolean {
      const { itens, corrompido } = ler();
      if (corrompido !== null || !i.dono) return false; // não sobrescreve dados ilegíveis
      if (itens.some((x) => x.tipo === i.tipo && x.visitaId === i.visitaId && x.dono === i.dono)) return true;
      return salvar([...itens, { ...i, id: `${i.dono}:${i.tipo}:${i.visitaId}` }]);
    },
    remover(id: string) { return salvar(ler().itens.filter((x) => x.id !== id)); },
    marcarErro(id: string, erro: string) { return salvar(ler().itens.map((x) => (x.id === id ? { ...x, erro } : x))); },
    limparErro(id: string) { return salvar(ler().itens.map((x) => (x.id === id ? { ...x, erro: undefined } : x))); },
    tem: (dono: string, tipo: TipoOffline, visitaId: string) => ler().itens.some((x) => x.dono === dono && x.tipo === tipo && x.visitaId === visitaId),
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

export const ROTULO_TIPO: Record<TipoOffline, string> = { a_caminho: "A caminho", checkin: "Início do atendimento" };
