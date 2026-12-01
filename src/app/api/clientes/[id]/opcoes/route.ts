import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { cliente, clienteContato, clienteLocal, contrato, equipamento } from "@/server/db/schema";
import { exigir } from "@/server/auth/contexto";
import { ErroAcesso } from "@/server/erros";
import { opcoesOS } from "@/server/services/os";
import { historicoEquipamentos } from "@/server/services/busca-cliente";
import { leituraJSON, uuid } from "@/server/http/leitura";

/** Locais, contatos, equipamentos, contratos ativos e OS (para retorno) do cliente — Nova OS sem recarregar a página. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return leituraJSON(async (ctx) => {
    exigir(ctx, "os.gerenciar");
    const id = uuid((await params).id);
    if (!id) throw new ErroAcesso();
    const [cli] = await db.select({ id: cliente.id }).from(cliente).where(and(eq(cliente.id, id), eq(cliente.empresaId, ctx.empresaId)));
    if (!cli) throw new ErroAcesso();
    const [locais, contatos, equipamentos, contratos, oss, historico] = await Promise.all([
      db.select({ id: clienteLocal.id, nome: clienteLocal.nome, logradouro: clienteLocal.logradouro, numero: clienteLocal.numero, bairro: clienteLocal.bairro }).from(clienteLocal).where(eq(clienteLocal.clienteId, id)),
      db.select({ id: clienteContato.id, nome: clienteContato.nome, telefone: clienteContato.telefone }).from(clienteContato).where(eq(clienteContato.clienteId, id)),
      db.select({ id: equipamento.id, localId: equipamento.localId, identificacao: equipamento.identificacao, tipo: equipamento.tipo, marca: equipamento.marca, modelo: equipamento.modelo }).from(equipamento).where(and(eq(equipamento.clienteId, id), eq(equipamento.ativo, true))),
      db.select({ id: contrato.id, numero: contrato.numero }).from(contrato).where(and(eq(contrato.clienteId, id), eq(contrato.status, "ativo"))),
      opcoesOS(db, ctx, id),
      // histórico é só apoio: se falhar, a Nova OS segue com locais/equipamentos (e o erro vai para o log)
      historicoEquipamentos(db, ctx, id).catch((e) => { console.error("[opcoes] histórico indisponível", (e as Error)?.message); return null; }),
    ]);
    return { locais, contatos, equipamentos, contratos, oss, historico };
  });
}
