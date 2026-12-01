# Auditoria de produção — o que quebra em produção? (01/12/2026)

**Como foi feita:**
- A skill `production-audit` não existe neste projeto (não está entre as instaladas). A auditoria foi feita com o agente `silent-failure-hunter` e conferência manual.
- Só leitura do código. **Nada foi corrigido.**
- Os achados principais foram conferidos à mão no código (marcados com ✔).
- "a verificar" = depende do comportamento em execução ou da configuração da Vercel.

**Gravidade:**
- **Crítica:** pode afetar dados reais ou o acesso agora.
- **Alta:** perda ou duplicação de dados num uso normal.
- **Média:** aparece em situação específica.
- **Baixa:** melhoria.

## Resumo — os 10 riscos mais graves

| # | Gravidade | Risco | Tema |
|---|---|---|---|
| 1 | Crítica | Sem `APP_ENV=production` na Vercel, cada build carrega os **dados de demonstração no banco real** e libera o **login de demonstração** com senha pública | Outros (O1) |
| 2 | Alta ✔ | **Compra de material duplicada** num reenvio: duplica estoque e conta a pagar (a chave anti-duplicação é ignorada) | Baixa duplicada (5.1) |
| 3 | Alta ✔ | **Entrega de kit em duas abas ou por dois almoxarifes** ao mesmo tempo consome a mesma reserva duas vezes | Baixa duplicada (5.3) |
| 4 | Alta | **Consumo informado duas vezes** (segundo toque, outro celular, outro da equipe): sem teto nem unicidade no servidor | Baixa duplicada (5.2) |
| 5 | Alta ✔ | **Dois gestores reatribuindo** a mesma visita: um apaga a troca do outro e os dois recebem "sucesso" | Concorrência (3.3) |
| 6 | Alta | **Técnico sem internet:** ficha, fotos, material e encerramento não têm fila; o texto digitado pode se perder | Sem internet (4.1–4.5) |
| 7 | Alta | **Foto do celular acima de 4,5 MB** é barrada pela Vercel e o app diz "Sem conexão": o técnico tenta para sempre | Erros engolidos (1.6) |
| 8 | Alta ✔ | **Formulário clássico de OS** sem anti-duplicação: um reenvio cria outra OS com outro número | OS incompleta (2.4) |
| 9 | Alta | **PDF do relatório sai sem fotos sem avisar**, e as rotinas automáticas (mensalidades) falham sem alerta | Erros engolidos (1.3, 1.7) |
| 10 | Média/Alta ✔ | **Banco sem tempo-limite de conexão** nem tratamento de erro: com 5 conexões ocupadas, tudo trava; queda do Neon pode derrubar o servidor | Outros (O3) |

---

## 1. Erros engolidos sem aviso

| # | Gravidade | Como quebra | Onde | Correção |
|---|---|---|---|---|
| 1.1 | Média | A gravação acontece, mas a atualização da tela falha depois. O usuário vê "Não foi possível concluir", repete, e o registro duplica onde não há anti-duplicação. | `src/server/acao.ts:14-16` | Atualizar a tela fora do bloco de erro (como já foi feito na página do cliente). |
| 1.2 | Média | Erro inesperado só deixa "[acao] erro inesperado + mensagem" no log, sem detalhe, usuário ou ação. Não há coletor de erros nem página de erro geral. | `src/server/acao.ts:22`, `src/server/http/leitura.ts:13`, rotas de anexos e sem internet | Logar o detalhe completo, o usuário, a empresa e a ação; adotar um coletor (ex.: Sentry); criar `global-error.tsx`. |
| 1.3 | Alta | Foto indisponível no armazenamento é **omitida do PDF entregue ao cliente**, sem log nem aviso. Erro ao gerar o PDF vira "500" sem detalhe. | `src/app/api/relatorios-atendimento/[id]/pdf/route.ts:14,16` | Logar; escrever "N foto(s) indisponível(is)" no PDF ou recusar; definir tempo máximo. |
| 1.4 | Média | Falha do armazenamento no download aparece como "Acesso negado" (403), sem log. | `src/app/api/anexos/[id]/route.ts:15-17` | Separar "sem permissão" (403) de "falha do armazenamento" (502), com log. |
| 1.5 | Alta | Envio de 3 fotos: duas gravam, a terceira falha, e a tela diz "Falha no envio". O técnico reenvia e as duas primeiras **duplicam**. A transação do banco fica aberta durante o upload, ocupando uma das 5 conexões. | `src/app/api/anexos/route.ts:15-22` | Uma foto por envio, ou resposta parcial (quais foram e quais falharam); subir o arquivo antes de abrir a transação. |
| 1.6 | Alta | Foto acima do limite da Vercel (4,5 MB, a verificar no plano): a resposta não vem no formato esperado e o app mostra "Sem conexão". A validação do app anuncia 10 MB. | `src/components/anexos.tsx:21-22`, `src/server/services/anexos.ts:16` | Reduzir a foto no celular antes de enviar (ou enviar direto ao armazenamento); mensagem certa para "arquivo grande". |
| 1.7 | Alta | Rotina automática com erro responde "200 OK": a Vercel não acusa falha e ninguém é avisado. Sem `CRON_SECRET`, nunca roda. Um erro numa empresa interrompe as demais. | `src/app/api/cron/[rotina]/route.ts:145-149`, `src/server/services/rotinas.ts:41,70-79` | Responder 500 quando falhar; logar; notificar o gestor; cada empresa isolada. |
| 1.8 | Média/Alta | Mensalidade de contrato **criado depois da primeira execução do mês nunca é gerada**. Contratos sem valor ficam só num campo interno, sem aviso. | `src/server/services/rotinas.ts:39-42`, `financeiro.ts` (`semValor`) | Rodar todo dia (a anti-duplicação por contrato e mês já existe); avisar contrato sem valor. |
| 1.9 | Baixa | Listas que falham viram lista vazia em silêncio: filtros de técnico em relatórios e ferramentas, aviso de falta de material na Nova OS (a falha parece "tudo disponível"), clientes no financeiro. | `relatorios/[id]/page.tsx:17`, `ferramentas/[id]/page.tsx:17`, `os/nova/nova-os-completa.tsx:111`, `financeiro/nova/page.tsx:17` | Mostrar "não foi possível carregar" e logar. |
| 1.10 | Média (a verificar) | Avisos (material em falta, visita atrasada, vencimentos) existem só dentro do app, sem e-mail, WhatsApp ou push. | `src/server/services/notificacoes.ts` | Canal externo, com provedor aprovado (decisão D4). |

## 2. OS salva incompleta

| # | Gravidade | Como quebra | Onde | Correção |
|---|---|---|---|---|
| 2.1 | — (ok) | A Nova OS principal é "tudo ou nada": conflito de agenda desfaz tudo, e há anti-duplicação pela chave do envio. | `src/server/services/os-completa.ts` | — |
| 2.2 | Média | Gestor escolhe técnicos mas deixa data ou hora vazia: o pedido de agendamento é descartado e a OS vai para "Sem técnico", sem aviso específico de que os técnicos escolhidos foram ignorados. | `src/app/(app)/os/actions.ts:146` | Recusar com erro claro quando houver técnicos sem data e hora. |
| 2.3 | Média | Quem agenda sem permissão de material deixa a visita **sem reserva do kit**. Quando o material chega ao estoque, nada refaz a reserva: a OS fica em "aguardando material" até alguém reagendar. | `src/server/services/agenda.ts:86-87` | Sincronizar as reservas ao receber compra ou entrada de estoque. |
| 2.4 | Alta ✔ | Formulário **clássico** de OS e "adicionar item" não usam a chave anti-duplicação: um reenvio cria outra OS ou outro item. | `src/app/(app)/os/actions.ts:23-31` (`acaoCriarOS`), `acaoItem` | Usar a chave do envio como na Nova OS (a coluna e o índice já existem). |
| 2.5 | Baixa | O clássico cria OS sem visita nem kit (é o desenho dele). | `os/nova/classica` | Decidir se o clássico continua em produção. |
| 2.6 | Média (a verificar) | Visita encerrada como **parcial** mantém o kit preso a ela: a visita de continuação provavelmente nasce sem kit nem reserva. | `src/server/services/execucao.ts:166`, `reservas-visita.ts:175` | Desvincular o kit restante ao encerrar como parcial (confirmar a regra com você). |
| 2.7 | Média | O banco não impede agendar no passado, nem consumo repetido por visita e material; faltam índices (ver O5). | `agenda.ts:38`, schema | Regras no banco e no serviço. |

## 3. Dois gestores editando a mesma OS ao mesmo tempo

| # | Gravidade | Como quebra | Onde | Correção |
|---|---|---|---|---|
| 3.1 | Média | A edição da OS confere a versão, mas só ela aumenta a versão: reservas, cancelamento, agenda e situação calculada não aumentam. O gestor A salva um formulário antigo e **sobrescreve a situação de material** que mudou sozinha. A versão é opcional no serviço, e campos vazios apagam dados. | `src/server/services/os.ts:144,149`; `os/[id]/page.tsx:96` | Toda alteração da OS aumenta a versão; versão obrigatória; enviar só os campos editados. |
| 3.2 | Média | Itens e valores sem trava: dois aprovadores do mesmo extra passam na checagem e o último preço vence, com duas aprovações na auditoria. | `src/server/services/os.ts:101-135` (`decidirItemExtra`) | Atualizar só se ainda estiver "extra solicitado" e conferir o resultado. |
| 3.3 | Alta ✔ | Reatribuir lê a equipe **antes** de travar. Dois gestores trocam A→B e A→C ao mesmo tempo: o segundo apaga a troca do primeiro e os dois veem "sucesso". Reagendar também é "o último vence", sem aviso. | `src/server/services/painel.ts:52-54`; `agenda.ts:41` | Travar a visita no início e reler a equipe; enviar o horário ou a versão vistos na tela e recusar se mudou. |
| 3.4 | — (ok) | Conferir, cancelar e criar visita travam a OS. | `os.ts:171,194`, `agenda.ts:20` | — |
| 3.5 | Média | O botão trava contra clique duplo, mas depois de um sucesso o formulário continua na tela com chave nova: um segundo toque cria outra operação. | `src/components/action-form.tsx:19` | Depois do sucesso, mostrar "concluído" ou travar até atualizar. |

## 4. Técnico sem internet no meio da execução

| # | Gravidade | Como quebra | Onde | Correção |
|---|---|---|---|---|
| 4.1 | Alta | Só "a caminho" e "iniciar atendimento" vão para a fila do celular. **Ficha, fotos, material, solicitações, chegada/saída e encerramento** falham sem internet. A tela da visita não abre sem internet se não estiver carregada. | `src/lib/fila-offline.ts:8`, `public/sw.js` | Ampliar a fila (próximo passo já registrado no PLANO). |
| 4.2 | Alta | A fila só entra em ação quando o celular diz "sem rede". **Sinal fraco** (o caso comum no campo) faz o envio normal falhar ou travar, provavelmente caindo na tela de erro (a verificar). | `src/components/fila-offline.tsx:34` | Tentar enviar e, se falhar por rede, guardar na fila. |
| 4.3 | Alta (a verificar) | O texto da ficha pode ser **apagado** quando o envio falha (o formulário é limpo ao terminar o envio). | `src/app/(app)/visitas/[id]/page.tsx:100-107` | Rascunho local da ficha; manter os valores em caso de erro. |
| 4.4 | Alta | Depois de iniciar sem internet, a ficha é recusada até a fila sincronizar ("só durante o atendimento"). A foto por equipamento exige ficha salva. Iniciar sem internet também exige o checklist do veículo, que não funciona sem rede. | `src/server/services/execucao.ts:81,111`; `visitas/[id]/page.tsx:110` | Ficha e fotos na mesma fila, em ordem. |
| 4.5 | Alta | O encerramento usa a hora do **servidor** e não tem hora do celular: encerrar sem sinal e enviar horas depois **distorce o tempo de atendimento** (e pagamentos que dependam dele, a verificar). | `src/server/services/execucao.ts:152` | Hora do celular também no encerramento (mesma regra D2). |
| 4.6 | Média | Ficha por equipamento: parte salva e parte não; o técnico só descobre ao encerrar. Envio repetido do mesmo equipamento mostra "Registro duplicado" em vez de "salvo". | `src/server/services/execucao.ts:117-118`, `erros.ts:27` | Gravar com "inserir ou atualizar"; avisar o que falta antes do fim. |
| 4.7 | Média | Falha passageira fica na fila **para sempre**, sem limite de tentativas nem alerta. A fila é por celular: trocar de aparelho ou limpar o navegador apaga os registros. | `src/app/api/offline/sincronizar/route.ts:28-29` | Limite de tentativas com aviso ao escritório. |
| 4.8 | Média (a verificar) | Sessão expirada durante a execução leva ao login e o que foi digitado se perde. | `src/server/auth/sessao.ts:35` | Rascunho local (4.3) e aviso antes de expirar. |

## 5. Baixa de material duplicada

**O que já protege:**
- confirmar, recusar e conferir não contam duas vezes;
- o saldo nunca fica negativo (regra no banco);
- o mesmo envio repetido, com a mesma chave, não duplica.

| # | Gravidade | Como quebra | Onde | Correção |
|---|---|---|---|---|
| 5.1 | Alta ✔ | **Compra de material** ignora a chave anti-duplicação. Reenvio depois de lentidão cria outra compra, outra entrada de estoque e outra conta a pagar. Liberar material segregado também não tem chave. | `src/server/services/materiais.ts:386-410`; `materiais.ts:294-306` | Guardar a chave na compra (índice único) e devolver a existente. |
| 5.2 | Alta | **Consumo informado de novo** (segundo toque, outro celular, outro da equipe) cria outro consumo do mesmo item na mesma visita, sem teto. Só a conferência barra, e longe de quem informou. Ainda aceita visita de outra OS ou já encerrada. | `src/server/services/materiais.ts:229-240`; `material-tecnico.ts:28-37`; `action-form.tsx:19` | Validar visita, OS e empresa; somar o já informado e recusar acima do previsto ou da custódia (com justificativa); unicidade por visita, material e técnico. |
| 5.3 | Alta ✔ | **Entrega do kit em duas abas ou por dois almoxarifes** ao mesmo tempo: os dois leem a mesma reserva sem trava e o estoque é debitado duas vezes. Um ajuste ("nunca abaixo de zero") **esconde** o descompasso e pode consumir a reserva de outra OS. | `src/server/services/entregar-kit.ts:25`; `materiais.ts:92,144-167` | Travar a reserva (ou a visita); atualizar só se ainda estiver "ativa"; tirar o ajuste que esconde o erro (ou logar quando acionar). |
| 5.4 | Média | Consumo conferido com quantidade menor: a diferença não abre divergência (só a devolução abre). Conferência concorrente pode dizer "já conferido" com outra quantidade. | `src/server/services/materiais.ts:269-285` | Abrir divergência na diferença (confirmar a regra com você). |
| 5.5 | Baixa | O encerramento libera as reservas uma vez só (ok), mas não exige que o consumo tenha sido informado. | `src/server/services/execucao.ts:166` | Avisar ao encerrar sem material informado. |

## Outros riscos

| # | Gravidade | Como quebra | Onde | Correção |
|---|---|---|---|---|
| O1 | **Crítica** | Sem `APP_ENV=production` na Vercel, cada build roda os **dados de demonstração no banco real**, cria usuários de demonstração com **senha pública** e libera o **login de demonstração sem senha**. O armazenamento local de arquivos também fica liberado. **Conferir hoje** na Vercel (Settings → Environment Variables → Production). | `scripts/vercel-build.mjs:12`, `scripts/seed-demo.ts:32`, `src/server/services/autenticacao.ts:20,79-90`, `src/server/auth/contexto.ts:20` | Inverter o padrão: produção salvo indicação em contrário (usar `VERCEL_ENV`); falhar o build se faltar. |
| O2 | Alta | Migrações rodam no build de **qualquer** deploy, inclusive prévia. Se a prévia usa o banco de produção, migra a produção antes da publicação. Dois builds ao mesmo tempo podem colidir. Sem banco, o build publica um app quebrado. | `scripts/vercel-build.mjs:8-19` | Variáveis separadas por ambiente; migrar em etapa própria com trava; falhar sem banco em produção. |
| O3 | Média/Alta ✔ | Conexões com o banco sem tempo-limite e sem tratamento de erro: com as 5 conexões ocupadas (uploads com transação aberta), tudo espera sem fim; queda do Neon pode derrubar a instância. | `src/server/db/index.ts:15-19` | Tempos-limite de conexão, consulta, trava e transação parada; tratar erros do pool; usar o endereço com pooler do Neon. |
| O4 | Baixa | O TLS do banco depende da variável `DATABASE_SSL` existir. | `src/server/db/index.ts:18` | Validar na subida. |
| O5 | Média | Faltam índices em consultas frequentes (itens por OS e visita, movimentos por visita, participação por visita, OS por cliente). Hoje é pouco volume; vai pesar. | `src/server/db/schema.ts` | Criar os índices (migração aditiva) depois de medir. |
| O6 | Baixa | Fuso de São Paulo está correto; não há validação de visita no passado (ver 2.7). | `src/lib/datas.ts` | — |
| O7 | Baixa | Verificação de origem aceita pedido sem o cabeçalho de origem (cookie `sameSite=lax` reduz o risco). | `src/server/auth/sessao.ts:47` | Registro. |
| O8 | Baixa | Integração de pedidos inativa grava "ignorado" todo dia, sem ninguém saber que não sincroniza. | rotina "pedidos" | Aviso no painel. |

## Ordem sugerida de correção (quando você aprovar)

1. O1 (conferir a Vercel hoje e inverter o padrão de demonstração).
2. 5.1 (compra duplicada).
3. 5.3 e 3.3 (travas na entrega de kit e na reatribuição).
4. O3 (tempos-limite do banco).
5. 1.6, 1.5 e 4.1 a 4.5 (fotos e trabalho do técnico sem internet).
6. 1.7 e 1.8 (rotinas com alerta e mensalidade de contrato novo).
7. 2.4 e 3.1 (anti-duplicação no clássico e versão em toda alteração da OS).
8. 5.2 (teto do consumo informado).
9. 1.1 a 1.3 (registro de erros e PDF incompleto).
10. O2 e O5.

Relacionado: `docs/seguranca-lgpd.md`. A falha **S1** de lá (qualquer usuário consegue trocar a senha do gestor) também é urgente.
