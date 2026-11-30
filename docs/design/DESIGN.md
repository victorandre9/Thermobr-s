# Polar OS — direção visual e sistema de design (v2)

> Feito em 2026-11-30 com as skills **frontend-design-direction**, **design-system** (modo "gerar"), **make-interfaces-feel-better** e revisão do agente **a11y-architect**.
> **ui-canvas:** o CLI `ecc-ui-canvas` não está instalado, e não foi instalado de propósito. Os mockups são HTML editáveis no próprio navegador: barra no topo com **Editar textos**, **Celular / Desktop** e **Baixar HTML**.
> **Arquivos:** `tokens.css` e `design-tokens.json` (mesmo conteúdo); `design-preview.html`; `mockups/*.html`; `capturas/*.png`; `evidencias.json`.

## 1. Direção: "frio utilitário"

| | Decisão |
|---|---|
| **O que a interface faz** | Pôr o técnico certo no lugar certo com o material certo (gestor) e fazer, registrar e provar o serviço (técnico). |
| **Quem usa e o que olha primeiro** | **Gestor**, no computador, o dia todo: o que está atrasado, o que falta e quem está livre. **Técnico**, no celular, na rua, no sol, com uma mão e às vezes de luva: o próximo endereço e o próximo botão. |
| **Tom** | Calmo, denso e escaneável no escritório; grande, direto e de alto contraste no campo. Sem decoração em área de trabalho. |
| **Detalhe que fica na memória** | A **faixa térmica de status**: um fio de cor à esquerda de cada cartão, linha ou bloco. Azul-gelo = planejado; marinho = em andamento; verde = feito; âmbar = atenção; vermelho = bloqueio. Vem sempre com **texto e ícone**, nunca só a cor. Combina com a marca (gelo/frio) e se lê de longe. |
| **Restrições** | Next 16, Tailwind 4, tema atual "vidro claro" (`src/app/globals.css`). WCAG 2.2 AA. Celular de 360–430 px. Sem dependências novas. |

**O que muda em relação ao tema atual:**
- **Continua igual:** cores de marca, fonte Inter, fundo gelo e floco de neve.
- **O vidro (degradê + brilho)** fica só no topo e no botão principal. Cartões de trabalho passam a ser **brancos e opacos, com borda**: mais leitura, menos reflexo no sol e mais densidade.
- **Duas escalas de texto**: gestor (12–24 px) e campo (15–28 px, nunca abaixo de 15).
- **Alvos de toque**: 44 px no gestor e **56 px no técnico** (64 px na ação principal).
- **Ação principal do técnico** sempre na **barra de baixo** (zona do polegar), com **uma decisão por tela**.

## 2. Tokens (resumo — fonte: `tokens.css`)

**Cores:**
- **Marca:** navy 800 `#102238` (ação principal); ice 600 `#1C6FA6` (destaque/links); ice 500 `#2A8BC8` (foco).
- **Neutros frios:** 900 → 50. O texto secundário é o neutro 500 `#5F6E80`, com contraste ≥ 4,5:1 sobre o fundo `#F3F8FB`.
- **Status:**
  - ok: `#187B51` / fundo `#E6F6EE`;
  - atenção: `#A35A00` (texto `#8A4B00`) / `#FFF3DC`;
  - bloqueio: `#C62828` (texto `#A61F1F`) / `#FDECEC`.
  - O texto do selo usa o tom 700, para passar AA no fundo claro.

**Tipografia:** Inter. Números tabulares em tabelas, contadores, horários e quantidades.
- **Gestor:** 12 / 13 / 14 (corpo) / 16 / 20 / 24.
- **Campo:** 15 / 17 (corpo) / 20 / 24 / 28.

**Espaço:** escala de 4 px (4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48).

**Raio:** 6 · 10 · 14 · 20 · pílula. Regra **concêntrica**: raio de fora = raio de dentro + espaço interno (cartão 14 com campo 10 a 4 px de distância). O celular é a exceção: camadas separadas.

**Sombras:** só para profundidade real (cartão, barra fixa de baixo). Separação de conteúdo usa borda.

**Movimento:**
- 120 ms (pressão) e 180 ms (estado), com saída suave.
- Botões encolhem levemente ao toque (`scale(.97)`).
- `prefers-reduced-motion` zera as transições.
- Nunca usar `transition: all` nem `will-change: all`.

**Toque:** `--hit-min` 44 px (gestor) e `--hit-campo` 56 px (técnico).

## 3. Regras de interface

**Gestor:**
1. **Uma coluna de trabalho + um resumo fixo** (Nova OS). O resumo repete o que vai ser salvo e mostra a prontidão antes de salvar.
2. **Cartão dentro de cartão não.** Seções são cartões; dentro deles, linhas com borda.
3. **Listas e tabelas:** cabeçalho em caixa-alta pequena; números alinhados à direita e tabulares; tabela larga rola dentro de uma região com foco de teclado.
4. **Painel do dia:**
   - **o que está atrasado aparece primeiro** (KPIs clicáveis e "Precisa de você agora");
   - o mapa é **esquemático por bairro**, porque GPS ao vivo depende de autorização (ver PLANO). A posição mostrada é o local da visita atual ou da próxima, e isso está escrito na tela.
5. **Desempenho:**
   - **qualidade antes de volume**: resolução na 1ª visita, retorno em 30 dias, pontualidade, preventivas no prazo;
   - cada número diz como é calculado;
   - técnico com poucos dados (< 10 visitas) é marcado, não ranqueado.

**Técnico (modo campo):**
1. **Uma decisão por tela**, com o botão dela embaixo, de 64 px.
2. **Poucos campos:**
   - o material já vem do kit, e o técnico só corrige com − / + de 56 px;
   - o checklist mostra um item por vez com Sim / Não / N/A;
   - "Não" pede só foto + uma frase.
3. **Sem digitação obrigatória** além do nome de quem acompanhou na assinatura.
4. **Sinal fraco:** as fotos ficam no celular e sobem depois. A tela diz isso.
5. **Ciência ≠ aprovação:** a tela de assinatura deixa claro, e tem o caminho "Cliente ausente".

## 4. Estados de conteúdo (contrato)

| Estado | Gatilho | O que aparece | Próximo passo seguro |
|---|---|---|---|
| Carregando | Recalcular técnicos / carregar cliente | Estrutura fica parada; linha "Recalculando…" com `aria-live` | Pode continuar preenchendo |
| Vazio | Cliente sem equipamento; tipo sem kit; fila vazia | Frase explicando + ação ("Adicionar material", "Programar") | Ação ao lado |
| Erro | Conflito de agenda; sem conexão | Mensagem na seção do problema, com foco nela; nada salvo pela metade | Trocar técnico/horário; tentar de novo |
| Parcial | Material sem saldo; poucos dados no desempenho; mapa sem GPS | Mostra o que há e marca o que falta ("falta · disp. 0", "Poucos dados", "sem GPS ao vivo") | Salva assim mesmo / ver material |
| Sucesso | OS criada; check-in; atendimento concluído | Confirmação curta + vai para a próxima tela | Próxima visita |
| Permissão | Sem permissão de agenda | Seção travada com o motivo | Criar só a OS; quem tem permissão programa |

## 5. Auditoria do visual atual (design-system, modo 2)

Notas de 0 a 10 para o app atual, com a correção proposta:

| Dimensão | Nota | Observação → correção |
|---|---|---|
| Consistência de cor | 7 | Tokens bons, mas há hex soltos (`#F2C4C4`, `#BFE5D1` em `action-form.tsx`) → trocar por tokens de status |
| Hierarquia tipográfica | 7 | Tamanhos `text-[12.5px]`/`[13.5px]` espalhados → usar a escala |
| Ritmo de espaço | 7 | Escala de 4 na maior parte |
| Consistência de componentes | 7 | Botões em cápsula de vidro bonitos, mas pesados em listas longas → vidro só no principal |
| Responsivo | 6 | Telas do técnico usam o mesmo tamanho de fonte e botão do gestor → modo campo |
| Modo escuro | n/a | Não previsto (decisão consciente: uso de dia, no sol) |
| Animação | 8 | Discreta |
| Acessibilidade | 7 | Contraste corrigido (muted); alvos de 36–40 px em várias telas → 44/56 |
| Densidade | 7 | Boa no gestor; a OS tem muitas seções numa página só → abas (já no plano) |
| Acabamento | 7 | Estados de carregando/erro presentes; faltava "parcial" explícito |

**"AI slop"** (padrões genéricos de interface feita por IA): não há degradê roxo, blobs ou hero genérico. O único risco é o **vidro em excesso**, tratado na direção acima.

## 6. Como aplicar no app (próximos PRs sugeridos)

1. **Trazer os tokens novos** para `@theme`. Status: criar `--color-*-700` para o texto do selo. Escala `--text-campo-*`.
2. **Componente `BotaoCampo`** (56/64 px) e `BarraAcao` fixa embaixo nas telas do técnico (`/visitas/[id]`, checklist, material).
3. **Material do técnico com stepper** a partir do kit da visita (já existe o kit por visita no banco).
4. **Assinatura desenhada** (hoje é "ciência" registrada). Mantém a regra "ciência não é aprovação".
5. **Painel do dia** com a linha do tempo por técnico e "Precisa de você agora". Mapa por bairro até haver autorização de GPS.
6. **Desempenho** com FTFR, retorno e pontualidade, a partir dos dados que já existem.

## 7. Revisão de acessibilidade (a11y-architect) e verificação

**Verificação automática:**
- **axe-core** nas 4 telas, em 1440×900 e 390×844: **0 violações** depois das correções.
- **Rolagem lateral:** nenhuma nas duas larguras.
- **Registro de evidências:** `evidencias.json`, aprovado pelo verificador da skill frontend-design-direction (`check-evidence.js`).

**O que a revisão manual mudou:**

| Achado | Correção |
|---|---|
| A assinatura não tinha alternativa | Assinatura **opcional** + caixa "o cliente confirma que acompanhou" + aviso de status; nome do cliente com `autocomplete=off` |
| Sim/Não/N-A eram botões de alternância, e o N/A escolhido ficava invisível | **Rádios nativos** com aparência de botão (64 px), ícone ✓ ✕ – e borda grossa, **na barra de baixo** |
| O nome no `aria-label` escondia os motivos do técnico | `aria-labelledby` + `aria-describedby`; o técnico inelegível fica desabilitado; rádio de "Responsável" |
| O botão de salvar apontava para um form inexistente | `form="nova-os"`; descrição dentro do form; região de erro `role=alert` |
| Borda dos campos com 1,5:1 | Token **`--line-control` #7A8DA1** (≥ 3:1) em todos os controles |
| Status do mapa e da linha do dia só por cor | Símbolo + texto (✓ ▶ → ! ⚠), padrão listrado/contorno, legenda visível e **"Ver como lista"** |
| Pins do mapa com Tab sem ação | Tab removido; o mapa é imagem com descrição + tabela equivalente |
| Links genéricos ("Ver material") | Texto para leitor de tela com o alvo (OS / técnico) |
| ▲▼ sem significado em texto | "melhorou / piorou" escrito; barras neutras (o número é a informação) |
| Steppers sem nome e com foco cortado | Grupo nomeado, campo digitável, foco interno; `1/4 pol` em vez de `1/4"` |
| Ligar e mapa no topo, longe do polegar | Movidos para a barra de baixo; "Não consigo atender…" afastado 16 px e com confirmação |
| Foco pouco visível ao sol | Anel duplo (marinho + branco) |
| Sem "pular para o conteúdo" e sem menu em tela estreita | Skip link + botão "Menu" |

**Pendências para o app real (não dá para resolver em mockup):**
- tokens em `rem` para respeitar o tamanho de fonte do sistema;
- `100dvh` nas telas do técnico;
- desfazer ao remover item do kit;
- confirmação real de "Limpar assinatura" e "Cliente ausente" (com motivo);
- modo "sol" via `prefers-contrast: more` (esboço em `base.css`);
- testar com leitor de tela real (TalkBack / VoiceOver).
