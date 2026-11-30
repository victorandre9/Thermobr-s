import { db } from "@/server/db";
import { exigirCtx } from "@/server/auth/sessao";
import { exigir } from "@/server/auth/contexto";
import { listarCompetencias } from "@/server/services/competencias";
import { ActionForm, Enviar } from "@/components/action-form";
import { Badge, Card, PageHeader } from "@/components/ui";
import { acaoCompetencia } from "../actions";

export const metadata = { title: "Competências" };
export default async function Competencias() {
  const ctx = await exigirCtx(); exigir(ctx, "configuracao.gerenciar");
  const cs = await listarCompetencias(db, ctx);
  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader titulo="Competências" voltar={{ href: "/configuracoes", rotulo: "Configurações" }} subtitulo="Lista fechada usada nos profissionais, nos tipos de serviço e nas OS. A recomendação de técnicos compara exatamente estes códigos. Desative em vez de apagar." />
      <Card pad={false}><ul className="divide-y divide-white">{cs.length === 0 ? <li className="p-4 text-[13px] text-muted">Nenhuma competência cadastrada.</li> : cs.map((c) => (
        <li key={c.id} className="p-3">
          <ActionForm action={acaoCompetencia} className="grid items-center gap-2 sm:grid-cols-[160px_1fr_130px_auto]"><input type="hidden" name="id" value={c.id} />
            <code className="text-[12.5px] text-muted">{c.codigo}{!c.ativo && <> <Badge tom="neutro">inativa</Badge></>}</code>
            <input name="nome" defaultValue={c.nome} className="input" aria-label={`Nome de ${c.codigo}`} required />
            <select name="ativo" defaultValue={c.ativo ? "1" : "0"} className="select" aria-label={`Situação de ${c.codigo}`}><option value="1">Ativa</option><option value="0">Inativa</option></select>
            <Enviar className="btn btn-ghost btn-sm">Salvar</Enviar>
          </ActionForm>
        </li>))}</ul></Card>
      <Card titulo="Nova competência">
        <ActionForm action={acaoCompetencia} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]" resetar>
          <input name="nome" placeholder="Nome (ex.: Instalação de split)" className="input" required aria-label="Nome" />
          <input name="codigo" placeholder="Código (opcional, ex.: split)" className="input" aria-label="Código" />
          <Enviar className="btn btn-primary btn-sm">Cadastrar</Enviar>
        </ActionForm>
        <p className="hint mt-2">O código não muda depois de criado (é o que fica gravado nos profissionais e nas OS). Sem código, ele é gerado a partir do nome.</p>
      </Card>
    </div>
  );
}
