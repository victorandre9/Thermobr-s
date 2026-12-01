# Segurança e LGPD — revisão do app inteiro (01/12/2026)

Feita com a skill `security-review` e o agente `security-reviewer`, só lendo o código. **Nada foi corrigido: aguarda aprovação.**

Cada achado passou por conferência manual antes de entrar aqui. O S1 foi confirmado direto no código.

## Lista priorizada

| # | Gravidade | Problema | Onde | Correção proposta |
|---|---|---|---|---|
| **S1** ✔ corrigido no branch `claude/skills-ecc` (ainda não publicado) | **Alta** | Qualquer usuário logado (técnico, financeiro, administrativo) consegue gerar um link de troca de senha para **qualquer** usuário, inclusive o gestor, e tomar a conta. A ação não confere a permissão `usuario.gerenciar`. | `src/server/services/autenticacao.ts:58` (`emitirRedefinicao`), chamada por `src/app/(app)/configuracoes/actions.ts:37` (`acaoUsuario`, op "redefinir") | Exigir `usuario.gerenciar` dentro do serviço. Só gestor pode redefinir a senha de outro gestor. Teste para cada papel. |
| **S2** | Média (depende da configuração da Vercel) | Contas de demonstração com senha conhecida (`Demo-thermo-2026`, que está no código) e botões "entrar como demonstração" ficam **ativos** se a variável `APP_ENV` não estiver exatamente como `production`. O build também carrega os dados de demonstração no banco nesse caso. | `scripts/vercel-build.mjs:12`, `scripts/seed-demo.ts`, `src/server/services/autenticacao.ts:20/81/94`, `src/server/auth/contexto.ts:20` | Inverter o padrão: considerar produção sempre que estiver na Vercel em produção, a menos que digam o contrário. Falhar o build se `APP_ENV` faltar em produção. Senha de demonstração só por variável, sem valor no código. |
| S3 | Média | Quem recebe a permissão de gerenciar usuários pode se promover (ou promover outro) a gestor, ou conceder permissões financeiras. | `src/server/services/usuarios.ts:49-54`, `criarUsuario`, `concederPermissao` | Só gestor concede o papel de gestor e as permissões exclusivas da empresa. |
| S4 | Baixa | Trocar a própria senha não derruba as outras sessões abertas. A sessão renova por 7 dias sem limite máximo. | `src/server/services/autenticacao.ts:49` (`trocarSenha`) | Revogar as outras sessões ao trocar a senha; limite máximo de sessão (ex.: 30 dias). |
| S5 | Baixa | Upload de foto confia no tipo informado pelo navegador (não confere o conteúdo do arquivo) e guarda o **GPS/EXIF** das fotos, ou seja, a localização da casa do cliente e dados do aparelho. O download já é seguro (sem XSS e com permissão conferida). | `src/app/api/anexos/route.ts:21`, `src/server/services/anexos.ts:74` | Conferir a assinatura do arquivo e regravar a foto removendo EXIF/GPS. |
| S6 | Baixa | O técnico carrega CPF/CNPJ do cliente na tela da OS (não aparece na tela, mas vem do banco). | `src/server/services/os.ts:297` (`obterOS`) | Buscar só os campos que o técnico precisa. |
| S7 | Baixa | Busca com `%` e `_` sem escape (afeta só o resultado da busca); duas operações de administrador sem filtro de empresa no alvo (precisa já ser administrador e saber o ID). | `cadastros.ts:13`, busca de OS em `os.ts`, `usuarios.ts:80` (`revogarPermissao`), `atribuirPendencia` | Escapar o texto da busca; acrescentar o filtro de empresa. |

### O que foi verificado e está OK

- **Técnico não vê OS nem visita de outro técnico.** Toda tela, rota e ação do técnico filtra pelo dono, incluindo PDF, anexos, agenda e sem internet.
- **Técnico não vê dados financeiros.** Preço e custo vêm vazios sem permissão; financeiro e relatórios exigem permissão; o autônomo vê só os próprios valores.
- **Separação entre empresas.** Todas as consultas filtram pela empresa (exceção pequena no S7).
- **Cliente vê só o próprio atendimento.** Não há login de cliente. O link `/c/<token>` mostra uma visita só, com dados mínimos, tem validade e pode ser revogado.
- **Validação de entrada.** Não há SQL montado com texto do usuário. Dinheiro e quantidade são convertidos com validação. Arquivos não aceitam caminho (`../`).
- **Segredos.** Nenhuma chave no código; só `.env.example` está no repositório. Senhas com bcrypt (custo 12). Tokens de sessão e de link com 256 bits, e só o hash fica guardado. Cookie `httpOnly`, `secure` e `sameSite`. A exceção é a senha de demonstração (S2).
- **Download de fotos.** Permissão conferida pelo registro de origem; nada de SVG ou HTML abre no navegador; limite de 10 MB; bucket privado.

## LGPD

### Quais dados pessoais guardamos, por quanto tempo e quem acessa

| Dado | Onde | Por quanto tempo hoje | Quem acessa |
|---|---|---|---|
| Clientes: nome, CPF/CNPJ, e-mail, telefone, observações | `cliente` | Para sempre (só dá para desativar) | Escritório (`cliente.ver`); técnico vê nome e telefone das próprias visitas |
| Contatos do cliente (terceiros) | `cliente_contato` | Para sempre | Escritório e técnico da visita |
| Endereço e instruções de acesso | `cliente_local` | Para sempre | Escritório e técnico da visita (o técnico vê o histórico sem limite de tempo) |
| Fotos e comprovantes (com GPS/EXIF) | `anexo` + bucket | Para sempre | Conforme a permissão do registro |
| Assinatura e nome de quem tomou ciência | `relatorio_atendimento` | Para sempre | Quem vê a OS |
| Cópia do relatório (nome e endereço do cliente) | `relatorio_atendimento.conteudo` | Para sempre | Quem vê a OS |
| Avaliação e comentário do cliente | `avaliacao_atendimento` | Para sempre | Gestão (Desempenho) |
| Usuários: nome, e-mail, hash de senha | `usuario` | Para sempre (só dá para desativar) | Gestor |
| Técnicos: nome, telefone, observações, veículo | `profissional` | Para sempre | Escritório |
| Horários do técnico (a caminho, check-in, check-out, hora do celular) | `visita` | Para sempre | Escritório e o próprio técnico |
| Pagamentos de autônomos | `autonomo_servico` e relacionados | Prazo fiscal | O próprio autônomo e o financeiro |
| Sessões (navegador usado), tentativas de login (e-mail digitado) | `sessao`, `login_tentativa` | Para sempre (nunca apaga) | Ninguém pela tela |
| Auditoria (cópia inteira do cadastro do cliente a cada alteração) | `auditoria` | Para sempre | `auditoria.ver` |
| Pedidos externos (dados brutos) | `pedido_externo` | Para sempre | `pedido.ver` |

O app **não** coleta localização por GPS ao vivo.

### O cliente consegue pedir exclusão?

**Não.** Hoje não há como excluir, anonimizar nem exportar os dados de um cliente, contato, usuário ou técnico. Dá apenas para desativar.

### Lacunas, por prioridade

| # | Gravidade | Lacuna | Correção proposta |
|---|---|---|---|
| L1 | Alta | Sem atender os direitos do titular (art. 18): excluir, anonimizar, exportar | Função "Anonimizar cliente": troca nome, documento, e-mail e telefone; limpa contatos e endereço; mantém os números de OS e os lançamentos fiscais. Inclui "Exportar dados do cliente" (JSON/CSV), permissão própria e registro na auditoria. |
| L2 | Alta | Dados pessoais copiados para lugares que a anonimização não alcançaria: auditoria (cadastro inteiro), cópia do relatório, pedidos brutos, fotos, comentários | A auditoria passa a guardar só o que mudou (sem o cadastro inteiro). A anonimização também limpa essas cópias e marca ou apaga as fotos do cliente. |
| L3 | Alta | Nenhum prazo de guarda nem limpeza automática | Rotina diária: sessões, tentativas de login e links expirados apagados em 30 dias; fotos não fiscais após 12–24 meses do encerramento; auditoria por 5 anos; fiscal e financeiro pelo prazo legal (5 anos). |
| L4 | Média | Sem aviso de privacidade (cliente avalia, é fotografado e assina; técnico tem horários registrados) | Aviso curto na página do cliente e no login, com contato do encarregado; política interna para os funcionários. |
| L5 | Média | Base legal não registrada | Registro das operações de tratamento: contrato (clientes e técnicos), obrigação legal (fiscal), legítimo interesse (avaliações e fotos). |
| L6 | Média | Transferência internacional: Vercel, Neon e armazenamento podem estar fora do Brasil | Escolher região no Brasil (ex.: `sa-east-1`) ou registrar os contratos de proteção (DPA) com cada operador. |
| L7 | Média | Técnico vê para sempre os dados dos clientes de todas as OS de que já participou | Limitar a visitas agendadas, em andamento ou encerradas há até N dias (ex.: 30). |
| L8 | Média | Sem plano de resposta a incidentes (art. 48) e **sem backup ativo** (`docs/OPERACAO.md`) | Documentar o procedimento de incidente; backup criptografado com prazo de guarda. |

## Plano para a implantação numa empresa (pedido do Victor em 01/12)

- O usuário do Victor vira o master (gestor principal).
- Os demais entram com login e senha próprios.
- As contas e os botões de demonstração são desligados (`APP_ENV=production`; ver O1 em `docs/auditoria-producao.md`).

Hoje o app é um protótipo de teste, e as contas de demonstração ficam ativas de propósito.

## Ordem sugerida

1. **S1**, já: é a única falha que permite tomar a conta do gestor hoje, em produção.
2. **S2:** conferir a Vercel e inverter o padrão de demonstração.
3. **S3.**
4. **L1, L2 e L3:** o pacote mínimo de LGPD.
5. **S4, S5, L7 e L4.**
6. O resto (S6, S7, L5, L6, L8), que é mais documentação e configuração.
