/**
 * Modelos de partida GENÉRICOS de tipos de serviço para empresas de ar-condicionado.
 * Servem para começar e treinar — não são a prática de nenhuma empresa.
 * - Criados INATIVOS e SEM KIT (kit inventado reservaria estoque à toa).
 * - "referencia" lista materiais típicos de mercado só como texto, para a empresa revisar e montar o kit real.
 * - O kit real deve vir do uso: "Sugestão pelo uso" em Configurações → Tipos de serviço.
 * Fontes gerais: kits de instalação vendidos por metragem (2–10 m) para 9.000–12.000 BTU com/sem suporte;
 * bitolas usuais 1/4" (líquido) e 3/8" (gás) — confirmar no manual do aparelho; periodicidade de preventiva
 * anual (residência) / semestral (uso coletivo). Ver docs/referencias.md.
 */
export interface ModeloServico {
  chave: string; nome: string; competencias: Array<{ codigo: string; nome: string }>;
  qtdProfissionais: number; duracaoMin: number; referencia: string[];
}

const C = {
  split: { codigo: "split", nome: "Split (instalação/manutenção)" },
  limpeza: { codigo: "limpeza", nome: "Limpeza e higienização" },
  eletrica: { codigo: "eletrica", nome: "Elétrica" },
  refrigeracao: { codigo: "refrigeracao", nome: "Refrigeração (vácuo, carga de gás, solda)" },
  pmoc: { codigo: "pmoc", nome: "PMOC" },
  cassete: { codigo: "cassete", nome: "Cassete" },
};

export const MODELOS_SERVICO: ModeloServico[] = [
  { chave: "preventiva_split", nome: "Preventiva split (modelo)", competencias: [C.split, C.limpeza], qtdProfissionais: 1, duracaoMin: 90,
    referencia: ["Produto de limpeza/higienização de serpentina", "Bactericida para bandeja e dreno", "Filtro de ar (se precisar trocar)", "Fita isolante / autofusão (retoques)"] },
  { chave: "higienizacao_split", nome: "Higienização completa split (modelo)", competencias: [C.split, C.limpeza], qtdProfissionais: 1, duracaoMin: 120,
    referencia: ["Produto de limpeza de serpentina (evaporadora e condensadora)", "Bactericida", "Capa/bolsa coletora de limpeza", "Mangueira de dreno (se danificada)"] },
  { chave: "instalacao_split_12k", nome: "Instalação split 9.000–12.000 BTU (modelo)", competencias: [C.split, C.refrigeracao, C.eletrica], qtdProfissionais: 2, duracaoMin: 240,
    referencia: ["Tubo de cobre 1/4\" (líquido) — por metro", "Tubo de cobre 3/8\" (gás) — por metro (confirmar no manual)", "Isolamento térmico esponjoso — por metro", "Cabo PP — por metro (bitola conforme potência/distância)", "Mangueira de dreno — por metro", "Suporte da condensadora (ex.: 450 mm) ou base", "Fita de acabamento, abraçadeiras, buchas e parafusos"] },
  { chave: "instalacao_split_24k", nome: "Instalação split 18.000–24.000 BTU (modelo)", competencias: [C.split, C.refrigeracao, C.eletrica], qtdProfissionais: 2, duracaoMin: 300,
    referencia: ["Tubo de cobre 1/4\" ou 3/8\" (líquido) e 1/2\" ou 5/8\" (gás) — conforme manual", "Isolamento térmico esponjoso — por metro", "Cabo PP — por metro", "Mangueira de dreno — por metro", "Suporte da condensadora (ex.: 500–600 mm) ou base", "Disjuntor dedicado (se o ponto elétrico não existir)", "Fita, abraçadeiras, buchas e parafusos"] },
  { chave: "carga_gas", nome: "Carga de gás / vazamento (modelo)", competencias: [C.refrigeracao], qtdProfissionais: 1, duracaoMin: 120,
    referencia: ["Gás refrigerante do aparelho (R-410A, R-32 ou R-22) — por kg", "Porcas flange e vedações", "Material de solda (se houver reparo)"] },
  { chave: "corretiva", nome: "Corretiva / diagnóstico (modelo)", competencias: [C.split, C.eletrica], qtdProfissionais: 1, duracaoMin: 120,
    referencia: ["Depende do defeito: capacitor, placa, sensor, motor — usar o pedido de material em campo"] },
  { chave: "pmoc_visita", nome: "Visita PMOC (modelo)", competencias: [C.pmoc, C.limpeza], qtdProfissionais: 1, duracaoMin: 120,
    referencia: ["Produto de limpeza e bactericida", "Filtros de reposição conforme plano", "Registro com fotos e checklist do plano (evidências)"] },
  { chave: "desinstalacao", nome: "Desinstalação / recolhimento de gás (modelo)", competencias: [C.split, C.refrigeracao], qtdProfissionais: 2, duracaoMin: 120,
    referencia: ["Fita para vedar tubulação", "Tampões/porcas para as linhas"] },
];
