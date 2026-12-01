import Link from "next/link";
import { Info } from "lucide-react";
import { db } from "@/server/db";
import { exigirCtx } from "@/server/auth/sessao";
import { exigir, pode } from "@/server/auth/contexto";
import { desempenho } from "@/server/services/desempenho";
import { Card, ChipLink, Filtros, PageHeader, Vazio } from "@/components/ui";
import { SeloStatus } from "@/components/campo";
import { fmtDia, hojeSP, somarDias } from "@/lib/datas";
import { DEFINICOES } from "@/lib/desempenho";

export const metadata = { title: "Desempenho" };

const Num = ({ v, suf = "%" }: { v: number | null; suf?: string }) => <span className="num font-semibold text-navy">{v === null ? "—" : `${v}${suf}`}</span>;

/** Desempenho v2: indicadores calculados dos registros, cada um com sua definição; sem nota, sem ranking com poucos dados. */
export default async function Desempenho({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await exigirCtx(); exigir(ctx, "agenda.ver", "empresa");
  const sp = await searchParams;
  const dias = ["7", "30", "90"].includes(sp.dias ?? "") ? Number(sp.dias) : 30;
  const ate = hojeSP(), de = somarDias(ate, -(dias - 1));
  const r = await desempenho(db, ctx, de, ate);
  const comVisitas = r.tecnicos.filter((t) => t.finalizadas > 0);
  return (
    <div className="space-y-5">
      <PageHeader titulo="Desempenho" subtitulo={`${fmtDia(de)} a ${fmtDia(ate)} · calculado das visitas finalizadas, ninguém digita`} />
      <Filtros>{[7, 30, 90].map((d) => <ChipLink key={d} href={`/desempenho?dias=${d}`} ativo={dias === d}>Últimos {d} dias</ChipLink>)}</Filtros>

      <Card titulo="Por técnico" pad={false}>
        {comVisitas.length === 0 ? <Vazio titulo="Sem visitas finalizadas no período" /> : (
          <div className="tbl-wrap" role="region" aria-label="Desempenho por técnico (role para o lado)" tabIndex={0}><table className="tbl">
            <thead><tr><th>Técnico</th><th>Finalizadas</th><th>Pontualidade</th><th>Retrabalho 30 dias</th><th>Tempo médio</th></tr></thead>
            <tbody>{comVisitas.map((t) => (
              <tr key={t.profissionalId}>
                <td><div className="font-semibold text-navy">{t.nome}</div>{t.amostra === "poucos" && <SeloStatus st="atencao">Poucos dados</SeloStatus>}</td>
                <td className="num">{t.finalizadas}</td>
                <td><Num v={t.pontualidade} /> <span className="text-[12px] text-muted">({t.pontuais}/{t.finalizadas})</span></td>
                <td><Num v={t.retrabalho} /> <span className="text-[12px] text-muted">({t.retrabalhos}/{t.concluidas})</span></td>
                <td><Num v={t.minutosMedio} suf=" min" /></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>

      <Card titulo="Por tipo de serviço" pad={false}>
        {r.tipos.length === 0 ? <Vazio titulo="Nenhuma visita de OS com tipo de serviço no período" /> : (
          <div className="tbl-wrap" role="region" aria-label="Desempenho por tipo de serviço (role para o lado)" tabIndex={0}><table className="tbl">
            <thead><tr><th>Tipo</th><th>Visitas</th><th>Tempo real × cadastrado</th><th>Material acima do kit</th></tr></thead>
            <tbody>{r.tipos.map((t) => {
              const dif = t.minutosMedio !== null && t.duracaoCadastrada ? t.minutosMedio - t.duracaoCadastrada : null;
              return (
                <tr key={t.tipoId}>
                  <td><div className="font-semibold text-navy">{t.nome}</div>{t.amostra === "poucos" && <SeloStatus st="atencao">Poucos dados</SeloStatus>}</td>
                  <td className="num">{t.visitas}</td>
                  <td><Num v={t.minutosMedio} suf=" min" /> × {t.duracaoCadastrada ?? "—"} min
                    {dif !== null && Math.abs(dif) >= 15 && t.amostra === "ok" && pode(ctx, "configuracao.gerenciar") && <div className="text-[12.5px]"><Link href="/configuracoes/tipos-servico" className="text-ice-strong underline">Sugestão: ajustar a duração para {t.minutosMedio} min</Link></div>}</td>
                  <td><Num v={t.acimaKit} /> <span className="text-[12px] text-muted">({t.osAcimaKit}/{t.osComConsumo} OS)</span></td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </Card>

      <Card titulo="Como cada número é calculado" icone={Info}>
        <dl className="grid gap-2 text-[13.5px] sm:grid-cols-2">
          <div><dt className="font-semibold text-navy">Pontualidade</dt><dd className="text-text-2">{DEFINICOES.pontualidade}</dd></div>
          <div><dt className="font-semibold text-navy">Retrabalho em 30 dias</dt><dd className="text-text-2">{DEFINICOES.retrabalho}</dd></div>
          <div><dt className="font-semibold text-navy">Tempo médio</dt><dd className="text-text-2">{DEFINICOES.tempo}</dd></div>
          <div><dt className="font-semibold text-navy">Material acima do kit</dt><dd className="text-text-2">{DEFINICOES.acimaKit}</dd></div>
          <div className="sm:col-span-2"><dt className="font-semibold text-navy">Poucos dados</dt><dd className="text-text-2">{DEFINICOES.amostra}</dd></div>
        </dl>
      </Card>
    </div>
  );
}
