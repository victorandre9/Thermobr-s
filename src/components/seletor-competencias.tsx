/**
 * Caixas de marcar com o catálogo de competências (lista fechada).
 * Competência inativa ou fora da lista que já estava marcada continua visível e marcada,
 * para não sumir sem aviso ao salvar.
 */
export type OpcaoCompetencia = { codigo: string; nome: string; ativo: boolean };

export function SeletorCompetencias({ catalogo, selecionadas = [], nome = "competencias", legenda = "Competências", disabled = false }: {
  catalogo: OpcaoCompetencia[]; selecionadas?: string[]; nome?: string; legenda?: string; disabled?: boolean;
}) {
  const marcadas = new Set(selecionadas);
  const conhecidas = new Set(catalogo.map((c) => c.codigo));
  const opcoes = [
    ...catalogo.filter((c) => c.ativo || marcadas.has(c.codigo)),
    ...selecionadas.filter((s) => !conhecidas.has(s)).map((s) => ({ codigo: s, nome: s, ativo: false, fora: true })),
  ] as Array<OpcaoCompetencia & { fora?: boolean }>;
  return (
    <fieldset disabled={disabled}>
      <legend className="label">{legenda}</legend>
      {opcoes.length === 0 ? (
        <p className="hint">Nenhuma competência cadastrada. Cadastre em Configurações → Competências.</p>
      ) : (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {opcoes.map((c) => (
            <label key={c.codigo} className="flex items-center gap-1.5 text-[13px]">
              <input type="checkbox" name={nome} value={c.codigo} defaultChecked={marcadas.has(c.codigo)} />
              {c.nome}
              {!c.ativo && <span className="text-[11.5px] text-warn">({c.fora ? "fora da lista" : "inativa"})</span>}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}
