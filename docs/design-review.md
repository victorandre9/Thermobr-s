# Revisão de design e usabilidade — Polar OS

> 2026-12-01 · **Somente diagnóstico e proposta — nenhum código do app foi alterado nesta etapa.**
>
> **Skills usadas:** click-path-audit e codebase-onboarding (diagnóstico), frontend-design-direction, design-system e make-interfaces-feel-better (sistema visual), accessibility + agente a11y-architect (WCAG 2.2 AA).
>
> **ui-canvas:** o CLI `ecc-ui-canvas` não está instalado e, como combinado, não foi instalado. Os mockups são **HTML clicável** em `docs/design/prototipo/` — abra `index.html`. Pela barra do topo dá para:
> - trocar de tela;
> - trocar de estado: normal, carregando, vazio, erro, sem internet;
> - editar textos;
> - ver em largura de celular.
>
> **Bases:** `docs/diagnostico.md` (diagnóstico anterior), `docs/referencias.md` (mercado), `docs/reformulacao-os.md` (Nova OS já entregue), `docs/design/DESIGN.md` (direção visual).

## Resumo

1. **Criar OS já está em 1 tela e 4 toques** (reformulação entregue). O que falta:
   - busca de cliente por telefone, documento ou endereço (hoje é lista);
   - histórico do equipamento;
   - dizer **por que** o técnico foi sugerido de forma mais direta.
2. **Despachar e reatribuir é o pior fluxo do gestor.** Não existe painel do dia. Reatribuir passa por 3 telas e cerca de 7 cliques, e os atrasos ficam escondidos num filtro.
3. **O técnico ainda trabalha numa página longa e "de escritório":**
   - botões de 40–44 px e texto de 13–14 px;
   - a ação principal fica no meio da tela;
   - não existe "a caminho", nem uso sem internet, nem assinatura.
4. **Material funciona com rigor, mas cansa:**
   - na entrega, cada item é um formulário de 5 campos, em outra área do sistema;
   - para informar o consumo, o técnico digita item por item.
5. **Desempenho existe só em parte:** produtividade e retornos. Faltam pontualidade, retrabalho por técnico, nota do cliente (que não existe) e material × kit.
6. **Proposta:**
   - 4 telas redesenhadas, mais a página do cliente;
   - 5 status com cor + ícone + texto;
   - toque mínimo de 48 px e texto de campo a partir de 16 px;
   - 13 etapas do tamanho de um PR.
7. **Antes de codar preciso de 6 decisões suas** (seção 6). Nenhuma regra é removida; algumas ganham complemento.

## Etapa 1 — Diagnóstico (estado atual)

**Como foi medido:** leitura do código das telas e dos serviços (click-path-audit) mais os testes no navegador já existentes. "Toques" = cliques e escolhas no caminho mais comum; digitar não conta.

### 1. Criar OS — nota **7/10**

| Item | Situação atual |
|---|---|
| **Telas** | 1 (`/os/nova`). O formulário clássico continua em `/os/nova/classica`. |
| **Toques** | **4** medidos no teste no navegador: cliente, tipo, vaga, salvar. O mínimo é 3, porque a 1ª vaga já vem escolhida. |
| **Campos obrigatórios** | Cliente e descrição (preenchida pelo tipo). Se a origem for contrato, o contrato; se for retorno, a OS original. |
| **Precisa lembrar de outra tela** | O cliente é escolhido numa lista: não há busca por telefone, documento ou endereço, nem "último atendimento". Os equipamentos aparecem sem histórico (quando foi a última visita, quantas vezes voltou). |
| **Textos confusos** | "Competências exigidas" (jargão). "Mais opções (origem, contrato, retorno, prioridade)" esconde a origem, que muda a cobrança. |
| **Estados vazios / erro** | Sem tipos cadastrados há aviso. Recomendação sem conexão mostra "Sem conexão para calcular…". **Salvar sem internet** dá erro genérico, mas **não perde os dados** (o formulário é controlado). Não há estado "sem internet" desenhado. |

### 2. Despachar técnico (agenda, reatribuir, atrasos) — nota **4/10**

| Item | Situação atual |
|---|---|
| **Telas** | 4: início do gestor (contadores), `/agenda` (dia/semana + fila "Sem técnico"), `/visitas` (lista com filtros) e `/os/[id]/programar`. |
| **Toques para reatribuir uma visita atrasada** | **cerca de 7**, em 3 telas: ver a lista → abrir a OS → Reagendar → desmarcar → marcar outro → motivo → confirmar. |
| **Campos obrigatórios** | Dia, início, fim, pelo menos 1 técnico e motivo (no reagendamento). |
| **Precisa lembrar de outra tela** | Quem está livre agora: não há linha do tempo por técnico na mesma tela da ação. Onde cada técnico está: não há mapa. O número da OS passa de uma tela para outra. |
| **Textos confusos** | O filtro "Não iniciadas após o horário" é o "atrasada", mas não diz isso. "Visitas a programar" × "Sem técnico" são nomes duplicados. |
| **Estados vazios / erro** | Agenda vazia é só uma grade em branco, sem próxima ação. Não há "atualizado às…". Atraso não tem destaque visual (fica só no filtro). |

### 3. Materiais — nota **5/10**

| Item | Situação atual |
|---|---|
| **Telas** | 5:<br>• OS (conciliação + reservar);<br>• `/materiais` (entregar);<br>• `/materiais/minha-custodia` (técnico confirma o recebimento);<br>• tela da visita (técnico informa o consumo);<br>• `/materiais/conferencia` (escritório confere). |
| **Toques** | **Reserva: 0**, já é automática quando a visita com kit é agendada. **Entrega de um kit de 4 itens: 4 envios × 5 campos** (material, quantidade, origem, técnico, OS) — cerca de 24 toques. **Informar consumo de 4 itens: 4 envios × 4–5 campos**. |
| **Campos obrigatórios** | Entrega: material, quantidade, origem, técnico. Consumo: tipo, material, quantidade (perda exige observação). |
| **Precisa lembrar de outra tela** | Na entrega, o almoxarife precisa saber qual é o kit da visita: a tela `/materiais` não mostra, e a visita é deduzida pela OS. O técnico precisa lembrar o que recebeu para informar o consumo, porque o formulário não vem com o kit. |
| **Textos confusos** | "Segregação", "custódia remanescente" e "a localizar" são termos de almoxarifado mostrados ao técnico. |
| **Estados vazios / erro** | "Nenhum material sob sua custódia" está ok. Falta de estoque gera pendência (ok). A tela **não mostra o saldo** antes de reservar no formulário manual (CP-08, parcial). |

### 4. Execução pelo técnico — nota **4/10**

| Item | Situação atual |
|---|---|
| **Telas** | 3: início do técnico ("Visitas de hoje"), `/visitas/[id]` (uma página longa com tudo) e `/checklist-hoje` (veículo). |
| **Toques para concluir uma preventiva com 1 equipamento** | **cerca de 14 toques e 5 campos de texto**:<br>• abrir a visita → iniciar;<br>• ficha: diagnóstico, serviço realizado, teste, resultado, observação → salvar;<br>• foto → enviar;<br>• material: tipo, material, quantidade → informar (× itens);<br>• encerrar: resultado → confirmar. |
| **Campos obrigatórios** | Para concluir: ficha de todos os equipamentos, teste OK e pelo menos 1 foto (R-ex-06). Para parcial ou não realizada: motivo, pendência e próxima ação. |
| **Precisa lembrar de outra tela** | Telefone e endereço não são clicáveis (não ligam nem abrem o mapa). O kit recebido não aparece na hora de informar o consumo. |
| **Textos confusos** | "Check-in/check-out", "custódia", "segregação" e "retalho" no celular. O resultado e o motivo ficam no fim de uma página longa. |
| **Estados vazios / erro** | **Sem internet = não funciona** (não há modo offline). Não existe "a caminho". A ciência do cliente é registrada depois, pelo escritório, no relatório. Botões de 40–44 px e texto de 13–14 px, pequenos para sol e luva. |

### 5. Desempenho — nota **4/10**

| Item | Situação atual |
|---|---|
| **Telas** | 3: card no início do gestor → `/relatorios` → relatório 12 "Produtividade" (há também o "Acompanhamento 6/12 meses"). |
| **Toques** | 2–3 para chegar; os filtros são por data. |
| **Indicadores existentes** | Agendadas × realizadas, concluídas, parciais e não realizadas, tempo em campo, média por visita; retornos no acompanhamento mensal. |
| **Faltam** | Pontualidade (check-in × horário previsto); retrabalho em 30 dias por técnico; **nota do cliente (não existe coleta)**; tempo médio **por tipo de serviço**; **material consumido × kit**. |
| **Textos confusos** | O nome "Produtividade" puxa a leitura para volume; não há explicação de como cada número é calculado. |
| **Estados vazios / erro** | Período sem dados mostra tabela vazia, sem dizer "poucos dados para concluir". |

## Etapa 2 — Proposta de fluxo (antes → depois)

| Fluxo | Antes: telas · toques | Depois: telas · toques | Protótipo |
|---|---|---|---|
| Criar OS | 1 · 4 (lista de clientes) | **1 · 4** (busca + histórico + porquê do técnico) | `prototipo/nova-os.html` (mostra o contador de toques) |
| Reatribuir atrasada | 3 · cerca de 7 | **1 · 3** (atrasada no topo → Reatribuir → confirmar com motivo) | `prototipo/painel-do-dia.html` |
| Entregar o kit ao técnico | 1 · cerca de 24 (4 itens) | **1 · 2** ("Entregar kit da visita" → confirmar) | etapa 7 da lista |
| Informar o consumo | 1 · cerca de 16 (4 itens) | **1 · 1–4** (kit já preenchido, só ajustar − / +) | `prototipo/tecnico.html` (Material usado) |
| Concluir a visita (técnico) | 1 tela longa · cerca de 14 + 5 textos | **8 passos curtos · cerca de 9 toques**, botão sempre no mesmo lugar | `prototipo/tecnico.html` |
| Ver desempenho | 3 · 2–3 | **1 · 1** (tudo calculado, com definição de cada número) | `prototipo/desempenho.html` |
| Cliente | — | **Confirmação + aviso de conclusão + nota de 1 a 5** | `prototipo/cliente.html` |

### Decisões e o problema que cada uma resolve (uma linha cada)

**Nova OS**
- **Busca por nome, telefone, documento ou endereço (autocomplete):** o gestor está no telefone com o cliente e não sabe a razão social exata.
- **Histórico do equipamento junto do cliente:** o gestor não precisa abrir outra tela para saber se o aparelho já voltou 2 vezes.
- **Técnico sugerido com "por quê" em 3–4 linhas:** o gestor confia na sugestão e confirma sem conferir à mão.
- **"Mais perto" = bairro e região cadastrados + bairro da visita anterior:** dá proximidade útil sem GPS, que ainda depende de autorização. A tela diz isso.
- **"Trocar técnico" recolhido:** a escolha comum fica com 0 toque, e a exceção a 1 toque.
- **Kit do tipo já preenchido, com saldo e "falta":** o gestor não precisa lembrar o material nem consultar o estoque.
- **Resumo fixo à direita com o botão principal:** o gestor revisa tudo sem rolar a tela.

**Painel do dia**
- **Atrasadas no topo, com Ligar e Reatribuir:** o problema do dia aparece primeiro, sem filtro.
- **Linha do tempo por técnico:** quem está livre fica visível na mesma tela da ação.
- **Arrastar um bloco para outro técnico + alternativa por toque/teclado (diálogo):** reatribuir em 3 toques, e acessível (WCAG 2.5.7).
- **Motivo no diálogo de reatribuição:** mantém a regra do motivo no reagendamento (R-ag-05) sem abrir outra tela.
- **Mapa por bairro com status:** mostra onde está o problema sem prometer GPS ao vivo.
- **"Atualizado às…":** o gestor sabe se está olhando dado velho.

**App do técnico**
- **"Hoje" com a próxima visita no topo:** o técnico abre o app e já sabe para onde ir.
- **Um botão grande por etapa, na barra de baixo (a caminho → cheguei → checklist → fotos → material → ciência → concluir):** com uma mão e de luva, o polegar sempre acha a próxima ação.
- **"A caminho" avisa o cliente:** reduz ligação de "cadê o técnico?".
- **Checklist com um item por vez, Sim / Não / N/A em botões de 64 px:** responder no sol, sem errar o toque.
- **Material já vem do kit, só − / +:** menos digitação e menos erro de lembrar o que recebeu.
- **Ciência com nome + assinatura opcional + "cliente confirma":** registra a ciência no local sem travar o técnico quando o cliente não quer assinar.
- **Sem internet: tudo guardado no celular e enviado depois, com contador "aguardando envio":** porão, subsolo e casa de máquinas não impedem o trabalho.

**Desempenho**
- **Só indicadores calculados dos registros, cada um com a sua definição:** ninguém digita relatório e todos entendem o número.
- **Qualidade antes de volume (retrabalho, pontualidade, nota):** não premia quem faz rápido e volta depois.
- **"Poucos dados (< 10)" em vez de ranking:** não expõe injustamente quem teve poucas visitas.
- **Tempo e material por tipo de serviço, com sugestão:** ajusta a duração e o kit dos tipos com base no real (aproveita a sugestão de kit pelo uso).

**Cliente**
- **Confirmação com data, janela e nome do técnico; aviso "a caminho"; nota de 1 a 5:** dá ao cliente previsibilidade e gera a nota sem ninguém digitar.

### Tela "Hoje" do técnico — v3.1 (ajustes pedidos em 01/12)

Prints em 390 px: `docs/design/prototipo/capturas/hoje-390-normal.png`, `hoje-390-vazio.png` e `hoje-390-sem-internet.png`.

**Os cartões:**
- **Cartões sem cara de link** (sem azul, sem sublinhado): o técnico lê um cartão, não um texto clicável confuso.
- **Seções "Agora" / "Depois" / "Concluídas (1)", recolhidas e esmaecidas:** o que importa agora fica no topo, e o que já foi feito não disputa atenção.
- **No cartão "Agora", o nome do cliente é o maior texto:** o técnico confere "para quem" num relance, no sol.
- **"Iniciar deslocamento" largo, com 52 px, e Ligar / Rota de 48 px ao lado:** as 3 ações do momento ficam num toque, sem abrir a visita.
- **Fundo do cartão "Agora" levemente tingido de azul, sem borda grossa:** destaca sem pesar, com o mesmo raio de 14 px e sombra suave dos outros cartões.
- **Cartões "Depois" iguais entre si** (horário, cliente, serviço, endereço, selo): comparar visitas sem precisar caçar informação.
- **Distância e tempo são estimativa por bairro** (sem GPS ao vivo): ajuda a planejar sem prometer precisão.

**Cabeçalho e estados:**
- **Cabeçalho "Hoje, ter 1 dez" + "3 visitas · 1 concluída" + barra fina:** mostra o progresso do dia sem gastar espaço. A barra do protótipo deixou de ficar fixa no celular, para não cobrir o cabeçalho.
- **Vazio com ícone e próximas ações** ("Ver amanhã", "Material comigo"): o técnico sem visita não fica sem ter o que fazer.
- **Sem internet:** faixa fixa escura no topo com a contagem de "aguardando envio", e a tela continua utilizável.

## Etapa 3 — Sistema visual

**Tokens:** fonte em `docs/design/tokens.css` e `design-tokens.json`, atualizados para a v3.

- **Cor da marca:** azul-marinho `#102238`, para a ação principal. O azul-gelo `#1C6FA6` é o destaque. Os neutros são frios, do 900 ao 50.
- **Status separados** — sempre cor + ícone + texto. Contraste do texto sobre o próprio fundo, todos acima de 4,5:1:

| Status | Cor | Fundo | Ícone | Contraste |
|---|---|---|---|---|
| Agendada | `#1C6FA6` | `#E4F2FB` | calendário | 4,75:1 |
| A caminho | `#6B3FA0` | `#F1EAF9` | seta | 6,29:1 |
| Em execução | `#102238` | `#E3E8EF` | chave | 13,0:1 |
| Concluída | `#136A45` | `#E6F6EE` | check | 5,91:1 |
| Atrasada | `#A61F1F` | `#FDECEC` | relógio ! (borda dupla) | 6,48:1 |
| Atenção (material, pendência) | `#8A4B00` | `#FFF3DC` | alerta | 6,19:1 |

- **Tipografia (Inter, números tabulares):**
  - gestor: 12 / 13 / 14 / 16 / 20 / 24 px;
  - técnico: **16 / 17 (texto base) / 20 / 24 / 28 px**.
- **Espaço:** base 4/8 px (4, 8, 12, 16, 20, 24, 32, 40, 48).
- **Raios:** 6 / 10 / 14 / 20 px e pílula, encaixados (o raio de fora é o de dentro mais o espaçamento).
- **Sombras:** cada uma tem uma função.
  - **sh-1:** separa o cartão do fundo.
  - **sh-2:** usada no que flutua (resumo fixo, diálogo).
  - **sh-bar:** marca a barra do polegar.
- **Toque:**
  - **mínimo de 48 px** em todo o app;
  - **56 px** nos botões do técnico;
  - **64 px** na ação principal.
- **Contraste:**
  - borda de controles `#7A8DA1` (3:1 ou mais), já aplicada no app no passo 1;
  - foco em azul-marinho com contorno de 3 px.
- **Estados desenhados em toda tela** (botão "Estado" no protótipo):
  - carregando = esqueleto com a mesma estrutura da tela;
  - vazio = frase explicando + próxima ação;
  - erro = mensagem específica + "Tentar de novo", sem perder o que foi digitado;
  - sem internet = faixa escura fixa com o que continua funcionando.

**Revisão manual de acessibilidade (a11y-architect), em 01/12:**

**Já corrigido no protótipo:**
- **Diálogo de reatribuir:**
  - "Reatribuir" é o botão padrão (Enter);
  - "Cancelar" não dispara validação;
  - motivo vazio gera erro na própria tela e mantém o diálogo aberto;
  - técnico ocupado aparece desabilitado e com o motivo.
- **Aviso de confirmação:** a região do aviso já existe ao carregar a página (assim é anunciada), fica 8 s na tela e aparece acima da barra de ação.
- **Fluxo do técnico:**
  - o foco vai para o título a cada etapa (não na abertura da página);
  - a etapa aparece em texto ("etapa 4 de 7");
  - o estado "erro" esconde a barra de ação.
- **Nada vem respondido sem ação do usuário:** checklist, "cliente confirma" e nota do cliente começam em branco.
- **Nota do cliente:** os extremos aparecem escritos ("1 = muito ruim · 5 = ótimo").
- **Selos no celular e na página do cliente:** texto de 15 px.
- **Movimento:** "reduzir movimento" do sistema também desliga a animação de toque.

**Pendente, para os PRs (não muda o desenho):**
- busca de cliente com Esc / Home / End e anúncio de "N clientes encontrados";
- validação da Nova OS listando os erros com link para cada campo;
- anúncio de "carregando…" nos esqueletos;
- legenda completa de status junto da linha do tempo;
- nome completo de cada bloco (horário, técnico, status);
- mudança de quantidade (− / +) anunciada;
- "—" lido como "sem dados";
- confirmação da avaliação substituindo o formulário.

**Verificação automática do protótipo:**
- **Cobertura:** 5 telas × 5 estados × 2 larguras (1440 e 390).
- **Resultado:** 0 violações sérias ou críticas no axe, sem rolagem lateral e nenhum alvo de toque abaixo de 48 px.
- **Roteiros clicáveis testados:**
  - Nova OS em **4 toques**;
  - os 9 passos do técnico;
  - reatribuir no painel, com o motivo.

## Etapa 4 — Lista priorizada (cada linha = 1 PR)

| # | Mudança | Impacto | Esforço | Banco? | Depende de |
|---|---|---|---|---|---|
| 1 | Componentes de campo: `BotaoCampo` (56/64 px), `BarraAcao` (polegar), `SeloStatus` (cor + ícone + texto), toque mínimo de 48 px | Alto | Baixo | não | — |
| 2 | Técnico "Hoje": próxima visita no topo; visita com 1 botão por etapa na barra de baixo; Ligar e Mapa | Alto | Médio | não | 1 |
| 3 | Material do técnico com − / + a partir do kit da visita (continua "informado" → conferido) | Alto | Médio | não | 2 |
| 4 | Nova OS: busca de cliente (nome, telefone, documento, endereço) + histórico de equipamentos + "por quê" resumido | Alto | Baixo–médio | não | — |
| 5 | Painel do dia: atrasadas no topo + linha do tempo por técnico + Reatribuir por diálogo com motivo | Alto | Médio | não | 1 |
| 6 | Entregar o kit da visita em 1 toque (almoxarifado), pela OS ou pelo painel | Alto | Médio | não | — |
| 7 | Desempenho v2: pontualidade, retrabalho em 30 dias, tempo por tipo, material × kit (sem nota) | Alto | Médio | não | — |
| 8 | Status "a caminho" + aviso ao cliente (campo novo, só acrescenta) | Médio | Médio | **sim** | decisão D1 |
| 9 | Arrastar para reatribuir no painel (o diálogo da etapa 5 continua como alternativa) | Médio | Médio | não | 5 |
| 10 | Ciência com assinatura desenhada opcional | Médio | Médio | **sim** (anexo/campo) | decisão D3 |
| 11 | Página do cliente: confirmação + avaliação de 1 a 5 (link sem login) | Médio | Alto | **sim** | decisões D4 e D5 |
| 12 | Técnico sem internet (app instalável, fila local, envio idempotente) | Alto | Alto | **sim** (hora do aparelho) | decisão D2, etapas 2 e 3 |
| 13 | Mapa por bairro no painel | Baixo | Médio | não | 5 |

**Ordem sugerida:**
- primeiro: 1 → 2 → 3 (técnico);
- em paralelo: 4 → 5 → 6 (gestor);
- depois: 7 → 8 → 9 → 10 → 11 → 12 → 13.

**Processo combinado:**
- Cada etapa passa pelo orch-change-feature (fluxo existente) ou orch-add-feature (fluxo novo), com teste primeiro.
- Mudanças no banco seguem database-migrations: só acrescentar, sem perder dados.
- Paro para a sua revisão a cada etapa.

## 6. Decisões que preciso de você (regras de negócio)

Nenhuma regra existente é removida. Estes pontos **complementam** regras e precisam do seu aval:

| # | Pergunta | Regra afetada | Recomendação |
|---|---|---|---|
| **D1** | "A caminho" vira um campo novo (`a_caminho_em`) ou um novo status da visita? | R-ex-01 (sequência de status da visita) | **Campo novo.** A sequência agendada → em atendimento → finalizada fica igual. |
| **D2** | Sem internet, o horário do check-in/out vem do celular? Hoje a regra é usar o horário do servidor. | R-ex-04 | **Guardar os dois:** a hora do celular (usada na tela) e a hora em que o servidor recebeu, com a marca "registrado sem internet" e auditoria. A regra atual continua valendo quando houver internet. |
| **D3** | A assinatura desenhada é opcional? | R-ex-13 (ciência ≠ aprovação) | **Opcional.** Nome + "cliente confirma" já valem; a assinatura é evidência extra. "Ciência não é aprovação" continua. |
| **D4** | Por onde o cliente recebe a confirmação e o link de avaliação? Não há provedor de mensagens configurado. | nova | Começar com o **link copiável** pelo gestor ou técnico. WhatsApp/SMS depois, com provedor e custo aprovados. |
| **D5** | A página do cliente abre sem login (link de uso único)? | segurança (nova) | **Sim**, com link de uso único, prazo de validade e só os dados do próprio atendimento. Passa por revisão de segurança. |
| **D6** | "Mais perto" usa só bairro/região até o GPS ser autorizado? | PLANO: GPS aguardando autorização | **Sim.** A tela diz "sem GPS ao vivo". |

**Riscos e limites declarados:**
- O protótipo é HTML estático com dados fictícios. Os números mostrados (4,6 de nota, 91% de pontualidade) são exemplos.
- O modo sem internet (etapa 12) é a maior mudança técnica: precisa de fila local, de tratar conflitos e de testes em aparelho real.
- O ganho de tempo foi medido em teste automático (4 toques, cerca de 13 s com 3 s por campo). O cronômetro com um gestor real ainda está pendente.


## Execução (01/12/2026)

Os 13 passos foram feitos um por vez, com teste primeiro, e cada um tem o seu commit no branch `claude/skills-ecc`. As mudanças no banco só acrescentam:
- 0012 `a_caminho_em`;
- 0013 assinatura;
- 0014/0015 link e avaliação do cliente;
- 0016 hora do celular.

Prints em `docs/design/capturas-app/`. O checklist com os detalhes de cada passo está em `docs/PLANO.md`, na seção "Design e usabilidade v3".

**Pendências registradas:**
- ficha, fotos, material e check-out sem internet;
- limite de envios por IP na página do cliente e máscara de `/c/*` nos logs do provedor;
- WhatsApp/SMS, só com provedor e custo aprovados (D4);
- GPS ao vivo, só com autorização (D6).
