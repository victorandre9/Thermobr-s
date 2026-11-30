import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { ferramenta, material, veiculo } from "@/server/db/schema";
import { exigirCtx } from "@/server/auth/sessao";
import { exigir, pode } from "@/server/auth/contexto";
import { opcoesClientes } from "@/server/services/cadastros";
import { listarCompetencias } from "@/server/services/competencias";
import { listarTiposServico } from "@/server/services/tipos-servico";
import { listarVagas } from "@/server/services/agenda";
import { PageHeader } from "@/components/ui";
import { hojeSP, somarDias } from "@/lib/datas";
import { NovaOSCompleta } from "./nova-os-completa";

export const metadata = { title: "Nova OS" };

/** Nova OS em uma tela: cliente → tipo de serviço (preenche kit e competências) → vaga → técnico sugerido → salvar. */
export default async function NovaOS({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await exigirCtx(); exigir(ctx, "os.gerenciar");
  const sp = await searchParams;
  const agenda = pode(ctx, "agenda.gerenciar");
  const [clientes, tipos, catalogo, vagas, veiculos, exclusivas, materiais] = await Promise.all([
    opcoesClientes(db, ctx), listarTiposServico(db, ctx, { apenasAtivos: true }), listarCompetencias(db, ctx, { apenasAtivas: true }),
    agenda ? listarVagas(db, ctx) : Promise.resolve([]),
    agenda ? db.select({ id: veiculo.id, nome: veiculo.identificacao }).from(veiculo).where(and(eq(veiculo.empresaId, ctx.empresaId), eq(veiculo.ativo, true))) : Promise.resolve([]),
    agenda ? db.select({ id: ferramenta.id, nome: ferramenta.nome }).from(ferramenta).where(and(eq(ferramenta.empresaId, ctx.empresaId), eq(ferramenta.exclusiva, true), eq(ferramenta.ativo, true))) : Promise.resolve([]),
    db.select({ id: material.id, nome: material.nome, especificacao: material.especificacao, unidade: material.unidade }).from(material).where(and(eq(material.empresaId, ctx.empresaId), eq(material.ativo, true))).orderBy(asc(material.nome)),
  ]);
  const clienteInicial = sp.clienteId && clientes.some((c) => c.id === sp.clienteId) ? sp.clienteId : null;
  return (
    <div className="max-w-4xl">
      <PageHeader titulo="Nova ordem de serviço" voltar={{ href: "/os", rotulo: "Ordens de serviço" }}
        subtitulo={<>Cliente, tipo de serviço, data e técnico em uma tela. Pedidos externos devem ser programados pela fila de Pedidos. <Link href="/os/nova/classica" className="text-ice-strong underline">Formulário clássico</Link></>} />
      <NovaOSCompleta clientes={clientes} catalogo={catalogo.map((c) => ({ codigo: c.codigo, nome: c.nome }))}
        tipos={tipos.map((t) => ({ id: t.id, nome: t.nome, competencias: t.competencias, qtdProfissionais: t.qtdProfissionais, duracaoMin: t.duracaoMin, referencia: t.referencia, kit: t.kit.map((k) => ({ materialId: k.materialId, quantidade: k.quantidade })) }))}
        vagas={vagas.map((g) => ({ id: g.id, nome: g.nome, horaInicio: g.horaInicio, horaFim: g.horaFim }))} veiculos={veiculos} exclusivas={exclusivas} materiais={materiais}
        perms={{ agenda, material: pode(ctx, "material.movimentar"), verMaterial: pode(ctx, "material.ver") }}
        inicial={{ clienteId: clienteInicial, dia: somarDias(hojeSP(), 1) }} />
    </div>
  );
}
