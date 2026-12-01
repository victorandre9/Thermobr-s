# Plano de execução — Thermobrás Gestão

Arquivo vivo. Atualize o checklist ao concluir cada item para permitir retomada se a sessão cair.

## Arquitetura

| Camada | Escolha | Motivo |
|---|---|---|
| Web | Next.js 16 (App Router) + React 19 + TypeScript | Vercel nativo, server components/actions |
| Estilo | Tailwind CSS 4 + tokens CSS próprios | Tema claro "Galato empresarial" adaptado com azul-gelo |
| Banco | PostgreSQL (Neon) via `pg` + Drizzle ORM | Migrações versionadas, transações, SQL explícito |
| Auth | Sessão própria: senha bcrypt, token aleatório em cookie httpOnly, hash SHA-256 no banco | Sem dependência externa; recuperação por link de uso único emitido pelo gestor |
| Autorização | Matriz `recurso.ação` × escopo (`proprio`/`empresa`) por papel + concessões individuais; checada nos serviços | Nunca só na UI |
| Anexos | Driver `local` (dev) / `s3` (S3 compatível privado); download só por rota autorizada | Sem links públicos permanentes |
| Testes | Vitest contra Postgres real (`thermobras_test`) | Regras de concorrência/unicidade dependem do banco |

Pastas:

```
src/app            rotas (UI + route handlers)
src/server/db      schema Drizzle e conexão
src/server/auth    sessão, contexto, matriz de permissões
src/server/services regras de negócio (toda escrita passa aqui, com ctx)
src/lib            utilidades puras (dinheiro, quantidade, datas BR)
src/components     UI reutilizável
drizzle/           migrações SQL versionadas
scripts/           migrate, seed-demo, bootstrap-admin
tests/             testes de aceite e regras
```

Princípios de consistência:
- Dinheiro em centavos inteiros (`bigint`); quantidades `numeric(14,3)` + unidade do material.
- Instantes `timestamptz` (UTC); datas de vencimento/competência `date` sem fuso; exibição America/Sao_Paulo.
- Agenda: `agenda_reserva` com `EXCLUDE USING gist` impede sobreposição de profissional no banco.
- Materiais: razão de movimentos + `material_saldo` com `CHECK (quantidade >= 0)`; confirmação por `UPDATE ... WHERE status = pendente`.
- Financeiro: obrigação → parcelas → baixas; só baixa confirmada altera realizado; estorno é baixa inversa; chave de unicidade por origem.
- Auditoria em toda mudança relevante (autor, ação, motivo, antes/depois).

## Fases e checklist

### Fase 0 — Base
- [x] Inspeção (repositório vazio; tema Galato lido como referência visual)
- [x] Scaffold Next/TS/Tailwind/Drizzle/Vitest
- [x] Schema completo + migração inicial (+ SQL de exclusão/checks)
- [x] Conexão, transações, auditoria
- [x] Autenticação (login, sessão, logout, troca/redefinição de senha, bloqueio por tentativas)
- [x] Matriz de permissões + papéis padrão + vínculo profissional
- [x] Layout (menu lateral desktop, navegação curta mobile), tema, estados vazios/erro

### Fase 1 — Cadastros e acessos
- [x] Usuários/papéis/permissões (gestor), sem autopromoção, desativação preserva histórico
- [x] Profissionais (vínculo autônomo/próprio, veículo designado)
- [x] Clientes, contatos, locais, equipamentos
- [x] Fornecedores, contratos
- [x] Configurações (vagas de agenda, prazos, políticas)

### Fase 2 — Pedidos, OS, agenda, visitas
- [x] Adaptador de pedidos (Treeunfe "aguardando validação", demo identificado), idempotência, histórico de sync, conferência de alterações
- [x] OS (numeração, origens, itens com preço/custo restritos, dimensões de status separadas)
- [x] Agenda dia/semana, vagas configuráveis, reserva atômica de equipe, reagendamento com histórico, indisponibilidades
- [x] Fluxo técnico mobile: minhas visitas, check-in/out idempotente, ficha por equipamento, resultado e motivos, solicitações (extra, retorno, material)
- [x] Conferência administrativa, retorno/garantia vinculada

### Fase 3 — Ativos
- [x] Ferramentas: custódia, movimentos com confirmação, transferência, checklist saída/retorno reutilizável, pendências
- [x] Veículos: cadastro, odômetro (redução só com correção autorizada), checklist (elegibilidade!), irregularidades/tratativas, manutenções, pneus, alertas data/KM
- [x] Materiais: unidades, posições (almoxarifado/veículo/profissional/segregado), reserva, entrega/confirmação, consumo/devolução informados e conferidos, transferência, retalhos, divergências, perdas aprovadas, conciliação por OS, compras

### Fase 4 — Financeiro operacional
- [x] Contas financeiras e saldo inicial (gestor)
- [x] Obrigações a receber/pagar, parcelas, baixas parciais, conferência, estorno, transferência entre contas
- [x] Aprovações (autoaprovação explícita, dupla aprovação configurável, categorias restritas)
- [x] Contratos: mensalidade por competência única
- [x] Autônomos: valor combinado, conferência, liberação, resumo semanal, adiantamentos
- [x] Cobrança: contatos, próxima ação
- [x] Fluxo realizado/previsto 7/15/30/60/90 com premissas e lacunas

### Fase 5 — Dashboards, notificações, relatórios
- [x] Balões por perfil com lista filtrada de mesmo total
- [x] Notificações agrupadas
- [x] Relatórios 1–11 com CSV autorizado e paginação; acompanhamento 6/12 meses
- [x] Auditoria consultável

### Fase 6 — Validação
- [x] Testes de aceite (seção 16)
- [x] Revisão desktop/mobile (screenshots)
- [x] Documentação final (README, ACESSOS, FLUXOS, OPERACAO)

## Pendências externas (bloqueantes só para a parte indicada)
- Logo oficial em arquivo (enviar `public/brand/thermobras-logo.png`). Até lá, o nome aparece em texto simples.
- API de pedidos Treeunfe: confirmar documentação oficial e permissão do plano contratado.
- Credenciais Neon / bucket privado S3 compatível / domínio — configuração na Vercel.
- Estrutura real da equipe (nomes, vínculos), valores combinados com autônomos, parâmetros de manutenção por veículo.

## Aditivo (recebido durante a Fase 5) — checklist
- [x] A1 Recomendação de técnicos (competências, regiões, disponibilidade, qtd, recursos exclusivos, continuidade; motivos e dados faltantes; confirmação humana)
- [x] A2 Prontidão da visita (pronta / com pendências; impeditivo × alerta; exceção autorizada com justificativa)
- [x] A4 Pagamento realizado sem aprovação prévia = exceção com comprovante e revisão; política configurável sinalizada se indefinida
- [x] A5 Origem única das cobranças; bloqueio explícito de dividir pedido em várias OS; cancelamento com recebimento exige estorno/devolução
- [x] A6 Base da remuneração do autônomo (serviço/visita/pacote), adicional de retorno autorizado, "coberto pelo acordo"
- [x] A7 Checklists versionados; snapshot na resposta; reutilização por recurso+responsável+validade+composição do kit; componentes de conjuntos
- [x] A8 Estoque inicial conferido; sem conversão de unidades
- [x] A9 Recursos exclusivos (veículo/ferramenta) sem conflito; responsável inicia/encerra; participação individual dos demais
- [x] A10 Central de pendências: críticas/vencidas, hoje, semana, aguardando terceiro; próxima ação
- [x] A11 Data esperada de recebimento ≠ vencimento; vencidos sem previsão à parte; implantação (data de corte, legado, estoque/custódia inicial)
- [x] A12 Relatório de atendimento em PDF (visita ou OS), campos externos explícitos, ciência registrada (não é assinatura)
- [x] A13 Controle de versão otimista; rotinas agendadas registradas e idempotentes (Vercel Cron)
- [x] A15 Backlog de evoluções documentado
- [x] A17 Testes do aditivo

## Ajuste das telas iniciais por perfil
- [x] Gestor "Visão geral": hoje na operação, financeiro por período (hoje/semana/mês/personalizado), próximos 7/15/30 dias, decisões dos donos (até 5 + ver todas), indicadores 30 dias
- [x] Administrativo "Operação de hoje": agenda do dia com ações, resumo compacto, o que precisa ser resolvido (prioridade + próxima ação), ações rápidas; sem valores financeiros
- [x] Financeiro "Financeiro": compromissos de hoje (abertos × confirmados), cobranças e atrasos, pagamentos × conferências, caixa previsto 7/15/30, ações rápidas
- [x] Central de pendências mantida como tela secundária
- [x] Usuário com mais de um perfil escolhe a visão inicial (cookie `tb_visao`); não concede permissão
- [x] Aviso de configuração: "Configurar" só para quem configura; financeiro vê limitação; administrativo não vê
- [x] Celular: KPIs 2 por linha, sem rolagem horizontal, botões curtos
- [x] Mensagem prática de conflito de agenda; texto de implementação removido
- [x] Teste: indicadores batem com listas de destino e respeitam permissões
- [x] Massa de dados de teste fictícia (`scripts/seed-massa.ts`)

## Auditoria de perfis e navegação
- [x] Menu por foco: financeiro sem Pendências (todas operacionais), Materiais e lista operacional de OS; ganha "OS para cobrar"
- [x] OS no financeiro: sem visitas/materiais; abre direto na cobrança
- [x] Cliente: nome clicável em contas a receber, cobrança, detalhe da conta e tela inicial → cadastro com "Financeiro do cliente"
- [x] Contas a receber/pagar: filtro "A vencer"; filtro por cliente com "limpar"
- [x] Indicadores do gestor clicáveis
- [x] Robô de cliques: 5 perfis, ~430 páginas, 0 erro/acesso negado; fluxos financeiros de ponta a ponta

## Checklist diário do veículo (equipe própria)
- [x] Botão "Fazer checklist de hoje" na tela inicial do técnico próprio (autônomo não tem)
- [x] Técnico escolhe a placa do dia; a placa vira o veículo designado (auditado)
- [x] Modelo "Checklist diário — veículo leve" (21 itens essenciais, criticidade, foto obrigatória quando irregular)
- [x] Validade até o fim do dia (São Paulo); check-in bloqueado sem checklist do dia
- [x] Irregularidade crítica continua bloqueando o veículo até liberação do gestor
- [x] Testes: bloqueio sem checklist, escolha de placa, reutilização no dia, check-in com veículo do dia

## Indicadores e custos (cobertura das artes Mafra)
- [x] Despesas e diárias: técnico próprio lança pelo celular com comprovante; gestor aprova; financeiro paga (categorias "Diárias de equipe" e "Reembolso a técnico")
- [x] Despesa ligada à OS (técnico e lançamento do financeiro)
- [x] Relatório 13 — Custos por técnico, OS e categoria
- [x] Relatório 12 — Produtividade por técnico (agendadas x realizadas, cumprimento, tempo em campo, média) + card no painel do gestor
- [x] Filtro de região na agenda e nas visitas (regiões dos técnicos + bairros dos clientes)
- [ ] Localização (GPS) no check-in/check-out — aguardando autorização da Thermobrás (dado pessoal do funcionário)

## Reformulação — OS completa em uma tela (ver `docs/reformulacao-os.md`)
Decisões aprovadas pelo Victor (2026-11-30): D1–D4 do council e Q1–Q8 com as recomendações; Q9 (tipos/kits reais) pendente — dados demo usam exemplos.
- [x] PR-1 Competências viram lista (catálogo, normalização Q7, seletor no profissional e na OS, recomendação sem diferenciar maiúsculas)
- [x] PR-2 Tipo de serviço + kit (cadastro em Configurações → Tipos de serviço; kit copiado para a OS na criação)
- [x] PR-3a Reserva por visita (estrutura, sincronizar, liberar ao cancelar visita/OS, finalizar visita e conferir OS; cancelar OS também libera veículo/ferramenta; almoxarifado padrão em Implantação)
- [x] PR-3b Entrega e prontidão por visita (entrega nunca consome reserva de outra visita; só entregue e confirmado conta como pronto)
- [x] PR-4 Recomendação por requisitos + recálculo automático (programar sem "Verificar" nem campos ocultos; leituras GET em /api/os/recomendacao, /api/clientes/[id]/opcoes, /api/materiais/disponibilidade)
- [x] PR-5 `criarOSCompleta` (tudo ou nada; idempotente pela chave do envio; erro de conflito aponta a seção da equipe)
- [x] PR-6 Fila "Sem técnico" (agenda, sem OS encerradas/canceladas) + "Nova visita" abre a programação + agendar volta para a OS
- [x] PR-7a/7b Tela única "Nova OS" (formulário antigo em /os/nova/classica)
- [x] PR-8 Dados demo + Playwright + E2E (`npm run e2e`, banco `thermobras_e2e`; 7 cenários; caminho feliz = 4 interações, servidor 88 ms no build de produção)
- [x] Kits sem conhecer o trabalho: tipo sem kit, modelos de partida genéricos (inativos, sem kit) e sugestão do kit pelo uso (consumo conferido, ≥ 3 OS)
- [x] PR-9 Documentação final (FLUXOS, ACESSOS, diagnóstico §3, reformulacao-os §7)

## Design e usabilidade v3 (ver `docs/design-review.md`)
Proposta e decisões aprovadas pelo Victor (2026-12-01), com as recomendações:
- D1 "A caminho" = campo novo `a_caminho_em` (a sequência agendada → em atendimento → finalizada não muda).
- D2 Sem internet: guardar a hora do celular e a hora em que o servidor recebeu, marcar "registrado sem internet" e auditar.
- D3 Assinatura desenhada opcional; "ciência não é aprovação" continua.
- D4 Cliente recebe link copiável agora; WhatsApp/SMS só com provedor e custo aprovados.
- D5 Página do cliente sem login por link de uso único com validade; passa por revisão de segurança.
- D6 "Mais perto" = bairro/região até o GPS ser autorizado.

- [x] 1 Componentes de campo: `SeloStatus` (cor + ícone + texto, tokens `st-*`), `BotaoCampo` (56/64 px), `BarraAcao`, toque mínimo 48 px em todo botão (`btn-sm` com área estendida)
- [x] 2 Técnico "Hoje" (Agora / Depois / Concluídas, progresso do dia) + 1 botão por etapa na barra do polegar + Ligar e Rota (Android escolhe o app, ex.: Waze; iPhone abre Apple Maps com link do Waze)
- [x] 3 Material do técnico com − / + a partir do kit da visita (sugestão = kit − já informado, limitada ao que está com ele; OS sem kit por visita usa o material previsto da OS; envio único, cada item vira consumo informado; sobra/perda/divergência continuam no formulário completo; etapa "Informar material" na barra)
- [x] 4 Nova OS: busca de cliente (nome sem acento, telefone do cliente ou contato, CPF/CNPJ, endereço) + último serviço de cada equipamento + "por quê" do técnico em uma linha (critérios completos em "Ver todos")
- [x] 5 Painel do dia (`/painel`): atrasadas no topo (Ligar, Reatribuir), linha do tempo 7h–19h por técnico com selo de status, "Atualizado às…", atalho "Sem técnico"; reatribuir = mesmo horário, motivo obrigatório (R-ag-05), veículo e ferramentas mantidos; filtros da Agenda quebram linha no celular (sem estouro)
- [x] 6 Entregar o kit da visita em 1 toque (botão na visita da OS: entrega ao responsável tudo o que está reservado para ela, em trânsito até ele confirmar; avisa o que falta no estoque; repetir não duplica)
- [x] 7 Desempenho v2 (`/desempenho`): pontualidade (check-in ≤ início + 15 min), retrabalho em 30 dias (mesmo equipamento), tempo médio, por tipo de serviço tempo real × cadastrado (com sugestão de ajuste) e material acima do kit; "poucos dados" (< 10) em vez de ranking; definições na tela; sem nota
- [x] 8 Status "a caminho" (D1: coluna nova `visita.a_caminho_em`, migração 0012 só acrescenta; situação continua agendada até o check-in; só o responsável marca, horário do servidor, auditado, repetir não muda; selo "A caminho"; "Iniciar deslocamento" no cartão Agora e na barra; checklist do veículo pendente vem antes; aviso ao cliente fica para a página do cliente, passo 11)
- [x] 9 Arrastar para reatribuir (bloco agendado → linha de outro técnico abre o mesmo diálogo com ele escolhido; motivo continua obrigatório; botão "Reatribuir" segue como alternativa por toque/teclado — WCAG 2.5.7)
- [x] 10 Assinatura opcional (D3: coluna nova `relatorio_atendimento.ciencia_assinatura`, migração 0013 só acrescenta; caminho SVG só com M/L e números, validado no servidor e no PDF; só com ciência registrada; nome continua bastando; "ciência não é aprovação" mantido; aparece no PDF)
- [x] 11 Página do cliente + avaliação (D4/D5: `/c/<token>` sem login; tabelas novas `link_cliente` e `avaliacao_atendimento`, migrações 0014–0015 só acrescentam; token de 256 bits, só o hash no banco; um link ativo por visita, gerar outro revoga; validade 7 dias após o fim real, regerar não estica; só tipo de serviço, janela, primeiro nome do técnico e status — sem telefone, endereço, documento, valores nem descrição livre; avaliação 1–5 uma vez, só após concluída; noindex, no-referrer, no-store; link copiável pelo gestor na OS e pelo técnico responsável na visita; revisão de segurança feita — pendente recomendado: limite de envios por IP e mascarar `/c/*` nos logs do provedor)
- [x] 12 Técnico sem internet (D2: colunas novas `visita.a_caminho_aparelho_em` e `checkin_aparelho_em`, migração 0016 só acrescenta; "Iniciar deslocamento" e "Iniciar atendimento" ficam numa fila no celular sem internet e são enviados sozinhos ao voltar — mesmas regras do registro online, hora do servidor ao receber + hora do celular, marca "registrado sem internet", auditado, reenvio não duplica; hora do celular aceita de 48 h atrás a 5 min no futuro; envio só da mesma origem; faixa "Sem conexão · n aguardando envio"; app instalável com página "sem conexão". Pendente (próximo passo): ficha, fotos, material e check-out sem internet)
- [x] 13 Mapa por bairro (D6: quadro por bairro no Painel do dia com contagem por status e técnicos, "sem GPS ao vivo"; sem mapa de terceiros — endereços não saem do sistema)

## Verificação final do design v3 (01/12/2026)
- [x] verification-loop: build ✓, tipos ✓, sem lint configurado, 214 testes ✓, cobertura do código novo ≈ 98% das linhas, sem segredos nem `console.log`
- [x] E2E do fluxo completo (`e2e/fluxo-completo.spec.ts`): gestor cria OS → entrega kit → técnico recebe, se desloca, inicia, preenche a ficha, tira foto, informa material, encerra → gestor vê no painel e na conciliação; suíte E2E 22/22
- [x] Revisões code-reviewer, security-reviewer e silent-failure-hunter; achados corrigidos (commit 4847673)
- [x] santa-method: dois revisores independentes aprovaram (PASS nos 6 critérios)
- [ ] Sugestões não bloqueantes dos revisores: item antigo da fila sem dono; teste da reatribuição com ajudante; teste do prazo fixo do link e da rota offline; locators mais robustos no E2E; banco de teste por execução
- [ ] Auditoria de produção (`docs/auditoria-producao.md`) e segurança/LGPD (`docs/seguranca-lgpd.md`): aguardam aprovação para corrigir

## Situação (fim desta sessão)
- Todas as fases e itens do aditivo implementados com persistência, telas e testes (214 testes automatizados + 22 cenários E2E passando, após a verificação final do design v3) e validação manual desktop/celular com dados demo.
- Pendências externas permanecem (ver seção acima): logo em arquivo, API de pedidos Treeunfe, credenciais Neon/bucket/domínio, política de delegação financeira e estrutura real da equipe.
