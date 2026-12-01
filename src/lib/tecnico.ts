/**
 * Regras puras da tela do técnico (design v3, PR 2). Sem banco: só decidem o que mostrar.
 * Não mudam regra de negócio — os serviços continuam validando check-in, ficha, foto e checklist.
 */

export type EstadoEtapa = {
  situacao: string;
  /** responsável pela visita (ou quem executa pela empresa) */
  podeConduzir: boolean;
  /** checklist do veículo de hoje obrigatório e ainda não feito */
  precisaChecklist: boolean;
  souEquipe: boolean;
  chegadaEm: Date | null;
  saidaEm: Date | null;
  /** todas as fichas (por equipamento, ou a geral) com o serviço realizado preenchido */
  fichasCompletas: boolean;
  temFoto: boolean;
};

export type CodigoEtapa = "checklist" | "checkin" | "chegada" | "saida" | "ficha" | "foto" | "encerrar";
export type Etapa = { codigo: CodigoEtapa; rotulo: string; href?: string };

/** Próxima ação do técnico nesta visita — o botão único da barra do polegar. `null` = nada a fazer agora. */
export function proximaEtapaVisita(e: EstadoEtapa): Etapa | null {
  if (e.situacao === "agendada") {
    if (e.podeConduzir) return e.precisaChecklist ? { codigo: "checklist", rotulo: "Fazer checklist do veículo", href: "/checklist-hoje" } : { codigo: "checkin", rotulo: "Iniciar atendimento" };
    if (e.souEquipe && !e.chegadaEm) return { codigo: "chegada", rotulo: "Registrar chegada", href: "#participacao" };
    return null;
  }
  if (e.situacao === "em_atendimento") {
    if (e.podeConduzir) {
      if (!e.fichasCompletas) return { codigo: "ficha", rotulo: "Preencher ficha", href: "#ficha" };
      if (!e.temFoto) return { codigo: "foto", rotulo: "Adicionar foto", href: "#fotos" };
      return { codigo: "encerrar", rotulo: "Encerrar atendimento", href: "#encerrar" };
    }
    if (e.souEquipe && !e.chegadaEm) return { codigo: "chegada", rotulo: "Registrar chegada", href: "#participacao" };
    if (e.souEquipe && !e.saidaEm) return { codigo: "saida", rotulo: "Registrar saída", href: "#participacao" };
  }
  return null;
}

type VisitaDia = { id: string; situacao: string; inicio: Date | null };

/** Agora (em atendimento, senão a próxima pendente) / Depois / Concluídas + progresso do dia. */
export function organizarDia<T extends VisitaDia>(doDia: T[], emAndamento: T[]) {
  const ids = new Set(doDia.map((v) => v.id));
  const todas = [...emAndamento.filter((v) => !ids.has(v.id)), ...doDia];
  const concluidas = todas.filter((v) => v.situacao === "finalizada");
  const pendentes = todas.filter((v) => v.situacao !== "finalizada" && v.situacao !== "cancelada");
  const agora = pendentes.find((v) => v.situacao === "em_atendimento") ?? pendentes[0] ?? null;
  return { agora, depois: pendentes.filter((v) => v !== agora), concluidas, total: concluidas.length + pendentes.length, feitas: concluidas.length };
}

/** Link de discagem. Número brasileiro com DDD (10–11 dígitos) ganha +55. */
export function linkTelefone(tel: string | null | undefined): string | null {
  if (!tel) return null;
  const d = tel.replace(/\D/g, "");
  if (d.length < 8) return null;
  if (tel.trim().startsWith("+")) return `tel:+${d}`;
  return d.length === 10 || d.length === 11 ? `tel:+55${d}` : `tel:${d}`;
}

export type Plataforma = "android" | "ios" | "outro";
export function plataformaDe(userAgent: string | null | undefined): Plataforma {
  const ua = userAgent ?? "";
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  return "outro";
}

/**
 * Rota pelo app de navegação do aparelho. Só o endereço sai do sistema, e só quando o técnico toca.
 * Android: geo: abre a escolha de app (Waze aparece se instalado). iPhone: Apple Maps + Waze. Outros: Google Maps + Waze.
 */
export function linksRota(endereco: string | null | undefined, plataforma: Plataforma): { principal: string; waze?: string } | null {
  const e = endereco?.trim();
  if (!e) return null;
  const q = encodeURIComponent(e);
  const waze = `https://waze.com/ul?q=${q}&navigate=yes`;
  if (plataforma === "android") return { principal: `geo:0,0?q=${q}` };
  if (plataforma === "ios") return { principal: `https://maps.apple.com/?q=${q}`, waze };
  return { principal: `https://www.google.com/maps/search/?api=1&query=${q}`, waze };
}

const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** "Hoje, ter 1 dez" a partir de YYYY-MM-DD. */
export function tituloHoje(dia: string): string {
  const [y, m, d] = dia.split("-").map(Number);
  return `Hoje, ${DIAS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MESES[m - 1]}`;
}

/** Endereço numa linha (rua, número, bairro, cidade). */
export function enderecoLinha(l: { logradouro?: string | null; numero?: string | null; bairro?: string | null; cidade?: string | null }): string {
  return [[l.logradouro, l.numero].filter(Boolean).join(", "), l.bairro, l.cidade].filter(Boolean).join(" · ");
}
