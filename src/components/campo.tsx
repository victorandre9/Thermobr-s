import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { AlarmClock, AlertTriangle, ArrowRight, Ban, CalendarDays, Check, Wrench, type LucideIcon } from "lucide-react";
import { VISITA_RESULTADOS, VISITA_SITUACOES, rotulo } from "@/lib/dominio";
import { cx } from "./ui";

/** Status visuais do desenho (docs/design/DESIGN.md): cada um com cor, ícone e texto — nunca só cor. */
export const STATUS_VISUAIS = ["agendada", "a-caminho", "execucao", "concluida", "atrasada", "atencao", "cancelada"] as const;
export type StatusVisual = (typeof STATUS_VISUAIS)[number];

const ICONE: Record<StatusVisual, LucideIcon> = {
  agendada: CalendarDays, "a-caminho": ArrowRight, execucao: Wrench, concluida: Check, atrasada: AlarmClock, atencao: AlertTriangle, cancelada: Ban,
};
// classes escritas por extenso para o Tailwind gerar (não montar por interpolação)
const COR: Record<StatusVisual, string> = {
  agendada: "text-st-agendada bg-st-agendada-bg",
  "a-caminho": "text-st-a-caminho bg-st-a-caminho-bg",
  execucao: "text-st-execucao bg-st-execucao-bg",
  concluida: "text-st-concluida bg-st-concluida-bg",
  atrasada: "text-st-atrasada bg-st-atrasada-bg",
  atencao: "text-st-atencao bg-st-atencao-bg",
  cancelada: "text-st-cancelada bg-st-cancelada-bg",
};

/** Selo de status: ícone + texto sobre fundo do próprio status. `campo` aumenta para o celular do técnico. */
export function SeloStatus({ st, children, campo = false }: { st: StatusVisual; children: ReactNode; campo?: boolean }) {
  const I = ICONE[st];
  return (
    <span className={cx("inline-flex h-fit shrink-0 items-center gap-1 self-start whitespace-nowrap rounded-full font-semibold", COR[st], campo ? "px-2.5 py-1 text-campo-sm" : "px-2 py-0.5 text-[12px]")}>
      <I size={campo ? 16 : 12} strokeWidth={2.4} aria-hidden="true" />{children}
    </span>
  );
}

/**
 * Regra única: situação/resultado da visita → status visual.
 * Agendada com início já passado (sem check-in) aparece como "Atrasada" quando a tela informa `inicio`.
 */
export function situacaoVisitaStatus(s: string, r?: string | null, quando?: { inicio?: Date | null; agora?: Date; aCaminho?: boolean }): { st: StatusVisual; rotulo: string } {
  if (s === "finalizada") {
    const st: StatusVisual = r === "concluida" ? "concluida" : r === "parcial" ? "atencao" : "atrasada";
    return { st, rotulo: rotulo(VISITA_RESULTADOS, r) };
  }
  if (s === "agendada" && quando?.aCaminho) return { st: "a-caminho", rotulo: "A caminho" };
  if (s === "agendada" && quando?.inicio && quando.inicio.getTime() < (quando.agora ?? new Date()).getTime()) return { st: "atrasada", rotulo: "Atrasada" };
  const st: StatusVisual = s === "em_atendimento" ? "execucao" : s === "agendada" ? "agendada" : s === "cancelada" ? "cancelada" : "atencao";
  return { st, rotulo: rotulo(VISITA_SITUACOES, s) };
}

type BaseBotao = { principal?: boolean; children: ReactNode; className?: string };
/** Botão do técnico: 56px (ação principal 64px), texto 17px, largura total. Com `href` vira link. */
export function BotaoCampo(props: BaseBotao & ({ href: string } | ({ href?: undefined } & Omit<ComponentProps<"button">, "children" | "className">))) {
  const { principal = false, children, className } = props;
  const cls = cx("btn btn-campo", principal ? "btn-primary btn-campo-principal" : "btn-ghost", className);
  if (props.href !== undefined) return <Link href={props.href} className={cls}>{children}</Link>;
  const { principal: _p, children: _c, className: _cn, href: _h, type = "button", ...resto } = props;
  return <button type={type} className={cls} {...resto}>{children}</button>;
}

/** Barra de ação do polegar: presa embaixo da tela, acima da área segura do celular. */
export function BarraAcao({ rotulo: nome, children }: { rotulo: string; children: ReactNode }) {
  return <div role="group" aria-label={nome} className="barra-acao">{children}</div>;
}
