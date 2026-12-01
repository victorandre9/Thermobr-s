import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { exigirCtx } from "@/server/auth/sessao";
import { exigir } from "@/server/auth/contexto";
import { listarVagas } from "@/server/services/agenda";
import { obterOS } from "@/server/services/os";
import { ferramenta, veiculo } from "@/server/db/schema";
import { Aviso, PageHeader } from "@/components/ui";
import { hojeSP, somarDias, diaSP, fmtHora } from "@/lib/datas";
import { ProgramarVisita } from "./programar-visita";

export const metadata = { title: "Programar visita" };

export default async function Programar({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await exigirCtx(); exigir(ctx, "agenda.gerenciar");
  const { id } = await params; const sp = await searchParams;
  const d = await obterOS(db, ctx, id);
  const v = d.visitas.find((x) => x.id === sp.visitaId) ?? d.visitas.find((x) => x.situacao === "nao_agendada");
  if (!v) return <div><PageHeader titulo="Programar visita" voltar={{ href: `/os/${id}`, rotulo: `OS #${d.os.numero}` }} /><Aviso tom="atencao">Crie uma visita na OS antes de programar.</Aviso></div>;
  const vagas = await listarVagas(db, ctx);
  const dia = v.inicioPrevisto ? diaSP(v.inicioPrevisto) : somarDias(hojeSP(), 1);
  const hi = v.inicioPrevisto ? fmtHora(v.inicioPrevisto) : vagas[0]?.horaInicio.slice(0, 5) ?? "08:00";
  const hf = v.fimPrevisto ? fmtHora(v.fimPrevisto) : vagas[0]?.horaFim.slice(0, 5) ?? "12:00";
  const [veiculos, exclusivas] = await Promise.all([
    db.select({ id: veiculo.id, nome: veiculo.identificacao }).from(veiculo).where(and(eq(veiculo.empresaId, ctx.empresaId), eq(veiculo.ativo, true))),
    db.select({ id: ferramenta.id, nome: ferramenta.nome }).from(ferramenta).where(and(eq(ferramenta.empresaId, ctx.empresaId), eq(ferramenta.exclusiva, true), eq(ferramenta.ativo, true))),
  ]);
  return (
    <div className="max-w-5xl space-y-5">
      <PageHeader titulo={`Programar visita ${v.sequencia} — OS #${d.os.numero}`} voltar={{ href: `/os/${id}`, rotulo: `OS #${d.os.numero}` }} subtitulo={`${d.cliente.nome} · ${d.os.descricao.slice(0, 90)}`} />
      <ProgramarVisita osId={id} visitaId={v.id} reagendamento={v.situacao === "agendada"}
        vagas={vagas.map((g) => ({ id: g.id, nome: g.nome, horaInicio: g.horaInicio, horaFim: g.horaFim }))} veiculos={veiculos} exclusivas={exclusivas}
        inicial={{ dia, hi, hf }} atuais={v.participantes.map((p) => p.profissionalId)} />
    </div>
  );
}
