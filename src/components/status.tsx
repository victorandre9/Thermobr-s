import { Badge, type Tom } from "./ui";
import { OS_ETAPAS, PRIORIDADES, rotulo } from "@/lib/dominio";
import { SeloStatus, situacaoVisitaStatus } from "./campo";

const TOM_ETAPA: Record<string, Tom> = { aberta: "neutro", em_planejamento: "info", aguardando_material: "atencao", pronta_para_atendimento: "info", em_atendimento: "info", pendente_retorno: "alerta", servico_concluido: "atencao", encerrada: "ok", cancelada: "neutro" };
export const EtapaOS = ({ e }: { e: string }) => <Badge tom={TOM_ETAPA[e] ?? "neutro"}>{rotulo(OS_ETAPAS, e)}</Badge>;
export const SituacaoVisita = ({ s, r, aCaminho }: { s: string; r?: string | null; aCaminho?: boolean }) => {
  const { st, rotulo: texto } = situacaoVisitaStatus(s, r, { aCaminho });
  return <SeloStatus st={st}>{texto}</SeloStatus>;
};
export const Prioridade = ({ p }: { p: string }) => p === "normal" || p === "baixa" ? <span className="text-[12.5px] text-muted">{rotulo(PRIORIDADES, p)}</span> : <Badge tom={p === "urgente" ? "critico" : "alerta"}>{rotulo(PRIORIDADES, p)}</Badge>;
