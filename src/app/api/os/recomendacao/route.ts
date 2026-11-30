import { db } from "@/server/db";
import { recomendarTecnicos, recomendarTecnicosPara } from "@/server/services/recomendacao";
import { ErroNegocio } from "@/server/erros";
import { instanteSP } from "@/lib/datas";
import { leituraJSON, lista, uuid, uuids } from "@/server/http/leitura";

/**
 * Recomendação de técnicos para o intervalo/recursos informados (recalculada a cada mudança na tela).
 * Com osId usa a OS gravada; sem osId usa os requisitos da Nova OS. Não agenda.
 */
export async function GET(req: Request) {
  return leituraJSON(async (ctx) => {
    const q = new URL(req.url).searchParams;
    const dia = q.get("dia"); const hi = q.get("hi"); const hf = q.get("hf");
    if (!dia || !/^\d{4}-\d{2}-\d{2}$/.test(dia) || !hi || !hf || !/^\d{2}:\d{2}$/.test(hi) || !/^\d{2}:\d{2}$/.test(hf)) throw new ErroNegocio("Informe dia, início e fim.", "dia");
    const inicio = instanteSP(dia, hi); const fim = instanteSP(dia, hf);
    const recursos = { veiculoId: uuid(q.get("veiculoId")), ferramentaIds: uuids(q.get("ferramentas")), visitaId: uuid(q.get("visitaId")) };
    const osId = uuid(q.get("osId"));
    if (osId) return recomendarTecnicos(db, ctx, osId, inicio, fim, recursos);
    const clienteId = uuid(q.get("clienteId"));
    if (!clienteId) throw new ErroNegocio("Escolha o cliente.", "clienteId");
    const qtd = Number(q.get("qtd") ?? "1");
    return recomendarTecnicosPara(db, ctx, { clienteId, localId: uuid(q.get("localId")), equipamentoIds: uuids(q.get("eq")), competencias: lista(q.get("comp")), qtdProfissionais: Number.isInteger(qtd) && qtd >= 1 && qtd <= 10 ? qtd : 1 }, inicio, fim, recursos);
  });
}
