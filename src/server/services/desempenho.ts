/**
 * Desempenho v2 (design PR 7): só indicadores calculados dos registros, qualidade antes de volume, sem nota.
 * Período pelo início previsto da visita (dia de São Paulo).
 */
import { sql } from "drizzle-orm";
import type { DBOrTx } from "../db";
import { type Ctx, exigir } from "../auth/contexto";
import { intervaloDiaSP } from "@/lib/datas";
import { JANELA_RETRABALHO_DIAS, TOLERANCIA_MIN, amostra, pct } from "@/lib/desempenho";

const rowsDe = (r: unknown) => (r as { rows: Array<Record<string, unknown>> }).rows;

export async function desempenho(dbx: DBOrTx, ctx: Ctx, de: string, ate: string) {
  exigir(ctx, "agenda.ver", "empresa");
  const ini = intervaloDiaSP(de)[0].toISOString(), fim = intervaloDiaSP(ate)[1].toISOString();
  const tec = rowsDe(await dbx.execute(sql`
    with vis as (
      select distinct ar.profissional_id, v.id, v.resultado, v.inicio_previsto, v.checkin_em, v.checkout_em
      from agenda_reserva ar join visita v on v.id = ar.visita_id
      where ar.empresa_id = ${ctx.empresaId} and ar.ativo and ar.tipo = 'visita' and v.situacao = 'finalizada'
        and v.inicio_previsto >= ${ini} and v.inicio_previsto < ${fim}
    ), rt as (
      select vis.id from vis
      where vis.resultado = 'concluida' and vis.checkout_em is not null and exists (
        select 1 from visita_execucao e1 join visita_execucao e2 on e2.equipamento_id = e1.equipamento_id and e2.visita_id <> e1.visita_id
        join visita v2 on v2.id = e2.visita_id
        where e1.visita_id = vis.id and e1.equipamento_id is not null and v2.situacao <> 'cancelada'
          and coalesce(v2.checkin_em, v2.inicio_previsto) > vis.checkout_em
          and coalesce(v2.checkin_em, v2.inicio_previsto) <= vis.checkout_em + make_interval(days => ${JANELA_RETRABALHO_DIAS}))
    )
    select p.id, p.nome, p.vinculo,
      count(vis.id)::int as finalizadas,
      count(vis.id) filter (where vis.resultado = 'concluida')::int as concluidas,
      count(vis.id) filter (where vis.checkin_em is not null and vis.checkin_em <= vis.inicio_previsto + make_interval(mins => ${TOLERANCIA_MIN}))::int as pontuais,
      count(vis.id) filter (where vis.id in (select id from rt))::int as retrabalhos,
      round(avg(extract(epoch from (vis.checkout_em - vis.checkin_em)) / 60) filter (where vis.checkin_em is not null and vis.checkout_em > vis.checkin_em))::int as minutos
    from profissional p left join vis on vis.profissional_id = p.id
    where p.empresa_id = ${ctx.empresaId} and p.ativo and p.funcao in ('tecnico','ajudante')
    group by p.id, p.nome, p.vinculo order by p.nome`));
  const tipos = rowsDe(await dbx.execute(sql`
    with vis as (
      select v.id, os.id as os_id, os.tipo_servico_id, v.checkin_em, v.checkout_em
      from visita v join ordem_servico os on os.id = v.os_id
      where v.empresa_id = ${ctx.empresaId} and v.situacao = 'finalizada' and os.tipo_servico_id is not null
        and v.inicio_previsto >= ${ini} and v.inicio_previsto < ${fim}
    ), cons as (
      select m.os_id, m.material_id, sum(m.quantidade) as q from material_movimento m
      where m.empresa_id = ${ctx.empresaId} and m.tipo = 'consumo' and m.status <> 'recusado' and m.os_id in (select os_id from vis) group by 1, 2
    ), prev as (
      select i.os_id, i.material_id, sum(i.quantidade) as q from os_item i where i.material_id is not null and i.os_id in (select os_id from vis) group by 1, 2
    ), acima as (
      select distinct c.os_id from cons c left join prev p on p.os_id = c.os_id and p.material_id = c.material_id where p.q is null or c.q > p.q
    )
    select t.id, t.nome, t.duracao_min,
      count(vis.id)::int as visitas,
      round(avg(extract(epoch from (vis.checkout_em - vis.checkin_em)) / 60) filter (where vis.checkin_em is not null and vis.checkout_em > vis.checkin_em))::int as minutos,
      count(distinct vis.os_id) filter (where vis.os_id in (select os_id from cons))::int as os_com_consumo,
      count(distinct vis.os_id) filter (where vis.os_id in (select os_id from acima))::int as os_acima
    from tipo_servico t join vis on vis.tipo_servico_id = t.id
    where t.empresa_id = ${ctx.empresaId}
    group by t.id, t.nome, t.duracao_min order by count(vis.id) desc, t.nome`));
  return {
    de, ate,
    tecnicos: tec.map((x) => {
      const fin = Number(x.finalizadas), conc = Number(x.concluidas), pont = Number(x.pontuais), rtb = Number(x.retrabalhos);
      return { profissionalId: String(x.id), nome: String(x.nome), vinculo: String(x.vinculo), finalizadas: fin, concluidas: conc, pontuais: pont, pontualidade: pct(pont, fin),
        retrabalhos: rtb, retrabalho: pct(rtb, conc), minutosMedio: x.minutos === null ? null : Number(x.minutos), amostra: amostra(fin) };
    }),
    tipos: tipos.map((x) => ({ tipoId: String(x.id), nome: String(x.nome), visitas: Number(x.visitas), minutosMedio: x.minutos === null ? null : Number(x.minutos),
      duracaoCadastrada: x.duracao_min === null ? null : Number(x.duracao_min), osComConsumo: Number(x.os_com_consumo), osAcimaKit: Number(x.os_acima), acimaKit: pct(Number(x.os_acima), Number(x.os_com_consumo)), amostra: amostra(Number(x.visitas)) })),
  };
}
