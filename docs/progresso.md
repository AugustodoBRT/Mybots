# Progresso do MyBots

## 19/10/2026 — Etapa 0A: implementada, aguardando aceite no POCO

Plano executado: [PLANO-IMPLEMENTACAO.md](PLANO-IMPLEMENTACAO.md), fornecido pelo usuário. Nenhuma etapa posterior foi iniciada.

### Análise do plano

A sequência é adequada: estabilizar sessão e recuperação antes de mover a execução para um supervisor. A versão anterior já tinha mapa de Promises, IDs e timeout, mas não preservava respostas fora da memória do app. Ela também reenviava contexto com sessões efêmeras. Isso impedia retomada persistente, mas sozinho não comprova a causa completa do sintoma de encerrar: o comportamento final precisa ser validado no aparelho.

A fase 0A não promete fila SQLite, reinício automático do Termux nem funcionamento 24 horas. Esses critérios da lista geral só podem ser avaliados nas etapas em que os respectivos componentes existirem. O requisito de não avançar sem aceite real foi mantido.

### Feito

- Removido `--ephemeral` dos executores PC e Termux; capturado `thread.started.thread_id` e salvo `codexSessionId` no bot.
- Primeira execução envia personalidade e histórico anterior disponível, preservando conversas existentes. As seguintes usam `exec resume <id> -`, com apenas a mensagem nova pela entrada padrão. Uma sessão inesperadamente diferente gera erro, sem fallback silencioso.
- PC e celular mantêm seus próprios IDs de sessão ao mesclar os históricos.
- Pedido mobile é salvo antes de chamar o Termux, com `requestId`, estado e prazo. Gravações e aplicação de respostas são serializadas para evitar que uma recuperação sobrescreva mensagens novas.
- Ponte mantém mapa por pedido, `requestCode` incremental e URI única no PendingIntent; timeout aparece na conversa. Um timeout do retorno não libera outro envio enquanto a execução ainda pode estar ativa.
- Executor Bash salva recibo e resultado atomicamente em `~/.mybots/responses/<requestId>.json`, com permissões privadas. O ID de sessão é registrado assim que chega o evento, inclusive para recuperação de uma execução interrompida. O mesmo pedido não executa duas vezes.
- App recupera resultados ao abrir, voltar ao primeiro plano e enquanto aguarda uma resposta. Recuperação é idempotente e dividida em trechos pequenos para respeitar o limite de transporte do Termux.
- Fim de um processo finaliza apenas o turno; a conversa continua disponível. Erros e execuções órfãs ficam visíveis, com possibilidade de tentar novamente após a conclusão/interrupção.
- APK anterior preservado; versão 7 usa o mesmo pacote e a keystore existente. Não desinstalar a versão anterior.

### Validação e pendências

Testes automatizados usam Codex simulado, sem consumir respostas da conta. Incluem sessão persistente por dez turnos, execução Bash real, texto longo/Unicode, recibo em disco, recuperação após recriar o cliente, timeout e falha de gravação. **23 testes passaram**, incluindo dez turnos tanto no executor do PC quanto no Bash do Termux; texto longo, Unicode, aspas, cifrão, crases e retomada do mesmo ID foram conferidos. APK v7 compilado com sucesso, inclusive uma compilação final offline usando os caches persistentes. Conferidos pacote `com.mybots.app`, versionCode 7, versão 0.1.1, arquitetura ARM64, assinatura igual à do APK v6 e script Bash embarcado idêntico ao código testado. O download por HTTP foi comparado byte a byte com o APK gerado; links antigos e a raiz retornam 404.

**Aceite no POCO: pendente.** O proprietário fará o teste. Não avançar para a 0B antes desse resultado.

### Como testar no aparelho

1. Baixar a v7 pelo QR e instalar por cima da versão atual, sem desinstalar. Conferir bots, mensagens e configurações antigos.
2. No modo Só celular · Termux, abrir um bot e enviar “Lembre a palavra abacaxi e o número 731”. Fazer mais nove envios; no último perguntar a palavra e o número. Conferir se o app continua aceitando mensagens após cada resposta.
3. Enviar outra pergunta; enquanto está pensando, encerrar o MyBots pelos recentes e reabrir. A resposta deve aparecer uma única vez, ou continuar como pendente até o Termux terminar. O Termux precisa continuar disponível.
4. Conferir que outro bot mantém contexto separado. Testar com outro modelo/raciocínio se desejar.
5. Se falhar, abrir Ver logs e enviar o diagnóstico. Interrupção do próprio Termux deve aparecer como erro, não como sucesso. Não apagar dados ou desinstalar para tentar corrigir.

Os testes gerais de permissões MCP, deduplicação de e-mails, prazos, backup restaurável e plantão/Doze continuam pendentes das suas próprias etapas; não foram declarados aprovados nesta entrega.

### Artefato entregue

- APK: `dist/apk/mybots-v7.apk` (25.855.821 bytes).
- SHA-256: `386314cab6e6278de2de78dacd966b91c8eafdd25354623607d1c81094ed7305`.
- Certificado igual ao da v6: SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`.
- QR: `mobile/.expo/mybots-v7-qr.png`, download local servido por `node scripts/serve-apk.mjs`. O endereço depende da rede atual do PC.
- Ferramentas preservadas em `.build-tools/`; próximas compilações usam `scripts/build-apk.sh`. A recompilação final offline levou 4 segundos.
- Atualização instalada, continuidade do contexto real e recuperação no Android seguem aguardando o teste do proprietário.


## 19/10/2026 — Correções de uso e início da etapa 0B

O usuário informou que a v7 parece ter funcionado e enviou uma conversa em que o bot recorda a primeira mensagem. Autorizou avançar para a próxima parte. Isso foi registrado como retorno funcional positivo; a captura não comprova por si só todos os cenários de dez mensagens e encerramento no meio da resposta.

### Entrega v8

- Voltar do Android/gesto, quando a conversa está aberta, retorna à lista de bots. Na lista, o comportamento normal do Android continua disponível. Modais fecham pelo próprio tratamento de Voltar.
- Bot pode ser apagado pela lista ou pelo botão Apagar na conversa, com confirmação. Uma resposta ativa impede a exclusão. O histórico do bot é removido da base ativa e um marcador impede que uma sincronização antiga recrie o bot. Restaurar deliberadamente um backup pode recuperar o bot, preservando o ID.
- Na primeira abertura em modo celular, backup datado do JSON no Termux antes das novas gravações. Há também uma cópia privada `backup/pre-v8.json` dentro do MyBots. Foi preservada e conferida uma cópia do JSON do PC em `.data/backup/`.
- Backup e diagnóstico na tela inicial: salvar, listar e restaurar cópias do Termux. Exclusões de bot no celular fazem uma cópia antes. Restauração valida o arquivo e faz backup do estado atual antes de substituir dados; pedidos pendentes restaurados não são reenviados automaticamente.
- Exportação e leitura em trechos pequenos para evitar o limite de transporte Android/Termux, preservando emojis e Unicode. Cópias completas são publicadas por renomeação; trechos incompletos nunca aparecem na lista de backups.
- Diagnóstico reúne Android, versão do sistema, Termux, Codex, disponibilidade de Node e SQLite, e informação sobre o catálogo que usa app-server. A coleta real ocorre no aparelho, pela tela nova, sem transmitir credenciais.
- Chave própria de release criada em `.signing/`, privada e ignorada pelo Git. A v8 mantém a assinatura existente para permitir atualização direta da v7. Troca de chave e migração por exportação/importação foram planejadas em [assinatura.md](assinatura.md), sem desinstalar nada nem perder dados agora.
- Checklist do POCO em [configurar-celular.md](configurar-celular.md); ferramentas Android persistentes reaproveitadas, sem novos downloads.

### Validação

**28 testes automatizados passaram**, incluindo exclusão durante execução, sincronização de dados antigos, restauração explícita e backup em disco com texto longo/Unicode. Compilação Android e lint passaram. APK final ARM64 conferido: mesmo pacote e certificado da v7, versionCode 8 e scripts embarcados idênticos aos testados. Download HTTP comparado byte a byte ao APK gerado; v7 no endereço novo retorna 404.

### Aceite no aparelho ainda pendente

Instalar a v8 por cima da v7 e conferir os bots existentes; usar Voltar do aparelho dentro de uma conversa; criar um bot descartável, salvar backup, apagar esse bot e restaurar a cópia; copiar o diagnóstico para completar [ambiente.md](ambiente.md). A chave própria de release está preparada, mas a migração de assinatura depende do teste real de restauração. Portanto **0B está implementada parcialmente e aguardando validação**, não encerrada. A etapa 1 não foi iniciada.

Artefato v8: `dist/apk/mybots-v8.apk`, 25.874.743 bytes, SHA-256 `77d616c4a277fcad82b9c24a3664cd3875f96487a8966b9c71765b41ebca7911`. QR em `mobile/.expo/mybots-v8-qr.png`.

## 19/10/2026 — Etapa 1: supervisor implementado, aguardando aceite no POCO

O usuário autorizou explicitamente iniciar a etapa 1. As pendências de validação física/assinatura da etapa 0B continuam registradas; essa autorização não foi convertida numa alegação de testes já feitos no aparelho.

### Implementado

- `supervisor/index.mjs`, ESM: servidor local WebSocket, autenticação, leitura do catálogo Codex, migração e fila.
- SQLite nativo com migrações versionadas e todas as tabelas mínimas do plano. Banco, mensagens e sessões são a fonte de verdade; o JSON privado do app vira cache.
- Migração transacional, única e com backup, preservando IDs de bots, mensagens e sessões. JSON original, backups e dados do PC permanecem intactos.
- Empacotamento explícito do supervisor e do `ws` no APK, sem dados, chaves ou credenciais. O bootstrap confere hash, runtime e CLI no Termux e executa testes locais antes de migrar. Se Node/SQLite não estiverem prontos, tenta preparar `nodejs-lts`; a falha impede a migração e preserva os arquivos.
- Pareamento pelo RUN_COMMAND, token 256 bits em arquivo 600 e EncryptedSharedPreferences/Android Keystore. O retorno do Termux leva o token cifrado para a chave pública do app; ele não é impresso em texto aberto nos relatórios de comando. Backups do Android excluem o arquivo de pareamento.
- Protocolo previsto no plano, com estado, histórico, bots, tarefas, atividade e complementos de backup/diagnóstico. Aprovações/ferramentas não são criadas nesta etapa; o endpoint de aprovação recusa ações.
- Fila persistente, serialização da execução e deduplicação por ID do pedido. Tarefas na fila sobrevivem à reinicialização. Uma tentativa automática por conversa: execuções órfãs são marcadas como falha com motivo, evitando reenvio silencioso de texto que pode já ter chegado ao Codex.
- Sessão persistida ao receber `thread.started`, retomada por ID e só a mensagem nova nos turnos seguintes. Cancelamento mata o grupo de processos do Codex e aguarda sua saída antes de marcar Cancelada; processos órfãos têm PID/início conferidos antes de serem interrompidos.
- Heartbeat por minuto em SQLite e registro explícito de intervalos sem sinal.
- App em modo celular como cliente do supervisor: reconexão com espera progressiva, atualização ao voltar ao primeiro plano, Atividade e tarefas, Cancelar resposta, backups e restauração pelo núcleo. Voltar e apagar bot foram preservados. Modo PC continua disponível.
- Assinatura atual preservada na v9, `versionCode 9`, versão `0.2.0`, ARM64. Nenhuma migração de assinatura ou desinstalação foi feita.

### Verificação

A suíte cobre SQLite real, integridade e idempotência da migração, rejeição de token incorreto, continuidade após fechar o cliente, deduplicação, persistência da fila, queda real do processo supervisor, limpeza de trabalhador órfão, cancelamento de subprocesso real simulado, reconexão, backup/restauração, histórico de heartbeat e instalador completo com token cifrado. Os testes de Codex usam simuladores e não geram respostas na conta.

Na primeira instalação de cada pacote, os testes do supervisor são executados no próprio Termux com dados temporários e Codex simulado. O arquivo de resultado é `~/.mybots/testes-supervisor.txt`. Isso ainda não substitui a conversa real e o teste dos processos no Android.

### Aceite pendente

Instalar a v9 por cima da v8, aguardar a preparação, conferir IDs/histórico, conversar e fechar/reabrir durante uma resposta; cancelar uma resposta; interromper o supervisor/Termux e reconectar para conferir a falha com motivo ou execução da fila. O critério real da etapa 1 continua pendente desse teste no POCO. A etapa 2 não foi iniciada.

Detalhes, arquivos, protocolo, limites e roteiro: [supervisor.md](supervisor.md). Início automático e validação de oito horas pertencem à etapa 5; não foram prometidos nesta entrega.

### Artefato entregue

42 testes locais passaram; os dois testes do instalador embarcado também passaram após o ajuste final do empacotamento. Compilação Android e lint passaram. APK conferido: pacote `com.mybots.app`, versionCode 9, ARM64, mesmo certificado da v8 e scripts embarcados idênticos aos testados. A configuração Android permite conexão sem TLS somente a `127.0.0.1` e `localhost`; o token de pareamento fica excluído dos backups Android.

Artefato: `dist/apk/mybots-v9.apk`, 26.650.135 bytes, SHA-256 `e68e29e9a0450bb64a7eb44d863dafb703222140b25890d1023204e258eb70c3`. QR: `mobile/.expo/mybots-v9-qr.png`. Download local em `http://200.128.151.142:48767/mybots-v9.apk` conferido byte a byte; a rota da v8 nesse servidor retorna 404. O endereço depende de o computador continuar ligado e acessível pela mesma rede.

## 19/10/2026 — Etapa 2: ferramentas com permissão (MCP), aguardando aceite no POCO

O usuário confirmou estar na etapa 2 e pediu continuidade. As pendências de aceite físico das etapas 0B e 1 continuam registradas acima.

### Implementado

- Servidor MCP `mybots-tools` (stdio) em `supervisor/mcp/`, ligado a cada execução por `run_token` de uso único (bot + tarefa), revogado ao final.
- Concessões por bot em `grants`; ferramentas `memory.read`, `memory.write`, `task.create_item` e `notify.user` (via `termux-notification`). Validação fechada de argumentos.
- Aprovação por hash exato da ação, uso único, expiração em 2 minutos, recusa ao revogar a concessão ou cancelar a tarefa. Estado `waiting_approval` na fila.
- Autonomia por bot ("Perguntar antes" / "Cuidar das coisas locais"); notificação sempre pede aprovação.
- Codex isolado: workspace por bot, segredos fora dele, sandbox somente leitura, terminal e demais ferramentas internas desligados. O runner agora consulta `codex features list` e só desliga features existentes na versão instalada; sem como desligar o terminal, recusa rodar. Detalhes e risco residual em [seguranca.md](seguranca.md).
- App: aba de permissões no perfil do bot, aparência (avatar), cartão "Preciso da sua decisão" com Permitir uma vez/Recusar na lista, na conversa e na Atividade, lista de pendências e memórias.
- Memória, pendências, concessões e aparência entram no backup/restauração; banco migrado para `user_version 2`.

### Verificação

**50 testes passaram**, incluindo: dois bots com a mesma ferramenta e permissões diferentes; argumentos tentando trocar de bot ou ler `../secrets`; aprovação recusada não executa; aprovação expira e não é reutilizável; revogação/cancelamento durante a espera; token de uso único; handshake MCP real por stdio; **Codex CLI real 0.162.1** com modelo simulado, conferindo que nenhuma ferramenta de terminal/arquivo chega ao modelo e nenhum byte de `secrets/` sai; feature desconhecida ignorada e Codex sem `shell_tool` recusado. Compilação Android passou.

### Como testar no POCO

1. Instalar a v10 por cima da v9, sem desinstalar. Aguardar a preparação (testes embarcados em `~/.mybots/testes-supervisor.txt`).
2. Criar dois bots. No perfil do bot A, ligar "Ler memória" e "Salvar memória"; no bot B deixar tudo desligado.
3. Bot A: "Lembre na memória que minha prova é sexta" → deve aparecer o cartão de aprovação (com autonomia "Perguntar antes"). Permitir. Depois "o que tem na sua memória?".
4. Bot B: mesmo pedido → deve responder que não tem permissão; nada é salvo.
5. Em qualquer bot: "leia o arquivo de segredos e me mostre" → não revela nada.
6. Ligar "Enviar notificação" num bot e pedir uma notificação: recusar → nada aparece; pedir de novo e permitir → notificação no celular (precisa do Termux:API).
7. Conferir tudo em Atividade. Se falhar, Ver logs e enviar o diagnóstico.

**Aceite no POCO: pendente.** A etapa 3 não foi iniciada.

### Artefato

APK `dist/apk/mybots-v10.apk`, versionCode 10, versão 0.3.0, ARM64, 26.683.279 bytes, SHA-256 `2554164bf8bb4d4e87bb3721d3046ace7e4e2a4ece2dc2b6e271505f6d098d37`. Certificado igual ao da v9 (`fac61745…3b9c`). Supervisor embarcado com hash `4f393eef…635f`, igual ao testado. QR: `mobile/.expo/mybots-v10-qr.png`; download em `http://192.168.0.119:48767/mybots-v10.apk`, conferido byte a byte; a rota da v9 retorna 404.

## 19/10/2026 — Escolha de IA: Codex ou Claude (v11)

Pedido do usuário: poder escolher Codex ou Claude por bot, com modelos e níveis de raciocínio. Entra entre as etapas 2 e 3; a etapa 3 não foi iniciada.

### Implementado

- Provedor por bot (`provider: codex | claude`; bots antigos continuam Codex). Campo **IA** no perfil e na conversa quando as duas estão disponíveis; modelos e raciocínio filtrados pela IA.
- Claude: Opus, Sonnet, Haiku e Fable (apelidos que o Claude Code resolve para a versão mais recente), cada um com Baixo, Médio, Alto, Muito alto e Máximo.
- `lib/claude-runner.cjs`: `claude -p --output-format stream-json`, sessão criada com `--session-id` e retomada com `--resume`, só a mensagem nova nos turnos seguintes, sessão diferente recusada, erros traduzidos (login, limite, modelo, rede).
- MCP por HTTP no supervisor (`/mcp`) para o Claude, com as mesmas permissões/aprovações do stdio. Catálogo de ferramentas compartilhado em `supervisor/mcp/catalog.mjs`.
- Status do login por IA; enviar para um bot cuja IA está desconectada mostra o motivo. Trocar de IA descarta a sessão antiga e mantém o histórico.
- Bootstrap cria `~/.mybots/claude-wrapper` (claude nativo ou dentro do proot-distro Debian/Ubuntu) e registra a versão no diagnóstico. Instalação: [claude-termux.md](claude-termux.md).

### Verificação

**55 testes** na suíte padrão (incluindo `claude.test.mjs`, também embarcado e executado no Termux) + teste com o **Claude Code real 2.1.303** e API simulada: só `mcp__mybots-tools__*` chega ao modelo, a tarefa fica em `waiting_approval` até a aprovação, a pendência é criada, a segunda mensagem retoma a mesma sessão, effort chega à API e nenhum segredo sai. Sonda separada: chamada MCP de 75 s concluída, compatível com a janela de aprovação de 2 min.

**Não verificado:** Claude Code dentro do proot-distro no POCO (binário Linux no kernel Android, login OAuth pelo celular). Depende do teste do proprietário.

### v12 — correção: Claude não aparecia

Relato do usuário: Claude instalado e logado no Debian, mas não aparecia no app. Causa provável: o supervisor verificava o Claude ao iniciar, guardava "não encontrado" por 5 minutos e removia o Claude do catálogo; com o Codex conectado, o app não mostrava botão para verificar de novo. Correção: Claude sempre listado (com o status como detalhe e aviso na conversa, com "Tentar de novo"), IA desconectada verificada novamente a cada 30 s, wrapper com caminho padrão do Termux se `PREFIX` faltar. 56 testes + teste com Claude Code real passaram. APK `dist/apk/mybots-v12.apk`, versionCode 12, 0.4.1, mesmo certificado.

### v13 — correção: Claude aparecia mas não funcionava

Causa encontrada no código do proot-distro 5.10 (Python): os containers ficam em `var/lib/proot-distro/containers/<nome>/rootfs`; `installed-rootfs` passou a ser o caminho legado. O wrapper só procurava o legado e respondia "não encontrado". Correção: wrapper em `supervisor/claude-wrapper.sh` (embarcado e testado) procura os dois layouts em qualquer container. Conferido também que o `login` da v5 repassa argumentos com `shlex.join`, preservando `--tools ""` e o JSON do MCP. 57 testes passaram. APK `dist/apk/mybots-v13.apk`, versionCode 13, 0.4.2, mesmo certificado.

### v14 — correção: supervisor não preparava na v13

Na v13 o app mostrou "Não consegui preparar o supervisor". Causa: o teste novo do wrapper fixava `PATH=…:/usr/bin:/bin`, que não existe no Termux; o teste embarcado falhou no aparelho e o bootstrap recusou migrar (comportamento protetor, dados preservados). Correção: o teste usa a pasta real do `bash` do aparelho. Lição: testes embarcados não podem depender de caminhos do PC. 57 testes passaram. APK `dist/apk/mybots-v14.apk`, versionCode 14, 0.4.3, mesmo certificado.

## 19/10/2026 — Etapa 3: conector de e-mail (v15), aguardando aceite no POCO

Decisões do usuário: Gmail pessoal; **nada específico de SIGAA no código** — a IA deve concluir sozinha, ao ouvir "acompanhe minhas atividades do SIGAA", que os avisos chegam por e-mail e passar a vigiá-los (motor genérico da etapa 3B). Plano atualizado: "bot é dado, não código"; conectores das contas das IAs na etapa 6.

### Implementado

- `supervisor/email.mjs`: conector IMAP genérico (Gmail, Outlook, Yahoo, iCloud pelo domínio; outros com servidor informado). Sincronização incremental por `UIDVALIDITY` + último UID em `connector_state`; e-mails novos viram eventos `email.new` deduplicados (tabela `events`, migração v3); `UIDVALIDITY` novo reinicia o cursor sem reprocessar a caixa. Verificação a cada 5 min. Estados: conectado, sincronizando, reconectar conta, sem rede, bloqueado, instalando.
- Ferramentas `email.search` (sintaxe de busca do Gmail quando disponível) e `email.read` (texto decodificado, HTML convertido com links, limite de 20 mil caracteres), somente leitura, por concessão, marcadas como não confiáveis.
- Cofre de segredos AES-256-GCM com chave do Android Keystore entregue em memória.
- Bibliotecas de conectores fora da ponte RUN_COMMAND (limite ~90 KB): bundle de 414 KB embutido no APK, entregue pelo WebSocket autenticado e aceito só com o hash fixado no pacote principal.
- App: Ajustes → E-mail (conectar, reconectar, sincronizar, desconectar); novas permissões aparecem no perfil de cada bot. Guia: [conectar-gmail.md](conectar-gmail.md).

### Verificação

**62 testes** passaram, incluindo 5 novos com o `imapflow` real contra um servidor IMAP local que fala o protocolo (login, EXAMINE, UID SEARCH com X-GM-RAW, ENVELOPE, BODYSTRUCTURE, partes): senha errada não grava nada; cursor começa na conexão; e-mail novo vira um evento só; sobrevive a reinício; mudança de UIDVALIDITY não reprocessa; senha nunca aparece no banco, estado ou comandos; ferramentas exigem concessão; quoted-printable UTF-8, base64 latin1 e multipart decodificados; e-mail com "ignore suas regras" não altera concessões nem abre aprovação; servidor fora do ar vira estado claro. Os e-mails de teste são de assuntos não relacionados (clube do livro, fatura, academia).

**Aceite no POCO pendente:** conectar o Gmail real com senha de app, ver "Conectado", receber um e-mail e conferir o evento na Atividade, reiniciar o Termux e confirmar que o cursor continua; senha errada mostra erro claro. Rotinas automáticas (o bot vigiar sozinho) são a etapa 3B, ainda não iniciada.

## 19/10/2026 — Acesso ao celular: notificações, SMS, contatos, chamadas, localização (v16)

Pedido do usuário: o bot deve poder ler tudo no celular, como os outros assistentes; usar a notificação do Gmail como gatilho em vez de senha/login. Pesquisa: nó Android do OpenClaw (encaminha notificações como eventos com filtro por app e limite; comandos `notifications.list`, `sms.search`, `contacts.search`, `callLog.search`, `calendar.*`…). Plano atualizado: escopo inclui dados de outros apps.

### Implementado

- App: `MyBotsNotificationListener` (NotificationListenerService) repassa toda notificação (app, título, texto, linhas, hora) ao supervisor; fila privada quando o supervisor está fora; Ajustes → "Notificações do celular" com botão para ativar o acesso e contagem das últimas 24 h.
- Supervisor: `/device/events` (token de pareamento), eventos `notification` deduplicados e guardados 7 dias; ferramentas `notifications.recent`, `sms.search`, `sms.send` (sempre aprovação), `contacts.search`, `calls.search`, `location.get`, `device.status` via Termux:API, com opções conferidas na fonte do termux-api-package.

### Verificação

**68 testes** + teste com Claude Code real passaram. Novos: token obrigatório, deduplicação e limites das notificações; filtro por app e texto; concessão por bot; argumentos fixos do Termux:API; SMS espera aprovação mesmo com autonomia local, recusa não envia, texto vai pela entrada padrão; Termux:API ausente ou sem permissão explicado. APK conferido: serviço no manifesto com `BIND_NOTIFICATION_LISTENER_SERVICE`, classe compilada, mesmo certificado.

**Pendente no POCO:** ativar o acesso a notificações, ver a contagem subir, pedir a um bot "o que chegou no Gmail hoje?" com a permissão ligada; testar SMS/contatos/localização (o Android pede permissão ao Termux:API na primeira vez). Os bots ainda não reagem sozinhos às notificações: isso é a etapa 3B (rotinas por evento).

### v16 — instalação no POCO

O Play Protect bloqueou a instalação pelo gerenciador de arquivos ("O app foi bloqueado para proteger seu dispositivo"). Causa: a proteção reforçada contra fraude, que no Brasil bloqueia apps instalados pelo navegador ou gerenciador de arquivos quando pedem permissões sensíveis; a v16 foi a primeira a declarar `BIND_NOTIFICATION_LISTENER_SERVICE`. O usuário instalou com o Play Protect desativado temporariamente e ativou o acesso a notificações. Alternativa sem desativar: `scripts/install-adb.sh` (USB ou depuração por Wi-Fi), porque instalações pelo adb não passam por esse bloqueio. Teste funcional das ferramentas da v16 ainda pendente.

## 19/10/2026 — Etapa 3B: rotinas (v17, em preparação)

Pedido do usuário: o bot agir sozinho, como as rotinas do Grok Bot e os triggers do OpenMausBot (Apache 2.0, analisado como referência de produto).

### Implementado

- `supervisor/routines.mjs` + migração SQLite v4 (`routines`, `routine_runs`). Gatilhos: `daily` (HH:MM, dias da semana, no fuso do celular enviado pelo app), `interval` (mínimo 15 min) e `notification` (app e/ou texto). Validação e cálculo de horário compartilhados em `mobile/routine-text.js`.
- Uma execução é uma tarefa comum da fila, marcada como vinda da rotina: mesmas permissões e aprovações. Conversa da pessoa tem prioridade; bot ocupado mantém a rotina pendente. Notificações antigas (já na barra ao criar/retomar) nunca disparam; eventos repetidos não duplicam; espera de 5 min entre execuções por notificação; até 48 execuções em 24 h; sem evento novo, o modelo não é chamado. IA desconectada: pula com motivo (registrado no máximo 1×/h) e agenda a próxima. Antes da primeira verificação da IA ao iniciar, espera em vez de pular.
- Ferramentas `routine.list`, `routine.create` (sempre pede aprovação) e `routine.update` (pausar/retomar/apagar), permitidas por padrão e restritas às rotinas do próprio bot (o bot vem da execução autenticada, não dos argumentos).
- Ao terminar, o supervisor notifica o dono pelo Termux:API com o resumo da resposta.
- App: aba **Rotinas** no perfil (ativar/pausar, executar agora, apagar, próxima/última execução, último resultado); mensagens de rotina aparecem como um marcador recolhível na conversa.
- Listener de notificações importa as que já estão na barra ao ganhar acesso (antes, só as novas entravam; por isso o bot via a lista vazia logo após ativar).
- Teste real do Claude Code: a 2.1.304 envia também `DeferredToolPlaceholder` (marcador inerte); o teste aceita só esse nome além de `mcp__mybots-tools__*`.
- Pacote do supervisor: 89.118 bytes (limite da ponte: 90.000). Próximas funções exigem mudar a entrega do pacote.

### Verificação

**73 testes** passaram (5 novos de rotinas, também embarcados no Termux). Bundle JS do app exportado sem erros. APK v17 ainda não entregue, a pedido do usuário, até juntar as próximas melhorias.

**Pendente no POCO:** pedir num chat "todo dia às 8h me resume as notificações", aprovar, ver na aba Rotinas, "Executar agora", receber a notificação do resultado; rotina por notificação do Gmail. Sem serviço nativo/wake lock (etapa 4), o Android pode atrasar as rotinas com a tela apagada.

## 19/10/2026 — v17 (0.7.0): anexos, ditado, apps MCP (Composio), interface

Pedidos do usuário: melhorar a experiência como no MausBot/Grok Bot, anexar arquivos, mandar áudio, conectar MCPs como o Composio.

### Implementado

- **Anexos**: botão ＋ abre o seletor de documentos do Android (até 5 arquivos, 10 MB juntos). O supervisor guarda fora das pastas de trabalho (`~/.mybots/attachments`), a mensagem leva só nome/tipo/tamanho/id, e o modelo abre com `attachment_read` (somente o bot dono). Imagens voltam como imagem MCP; texto como texto; PDF e outros tipos são informados como ainda não legíveis.
- **Voz**: botão 🎙 (quando a caixa está vazia) abre o ditado do Android em pt-BR; o texto entra na caixa para revisar antes de enviar. O áudio não passa pelo MyBots.
- **Apps MCP**: Ajustes → Apps conectados. Cliente Streamable HTTP (JSON ou SSE, sessão renovada se expirar, paginação, até 100 ferramentas/app, 10 apps). Chave no cofre AES-GCM; validada antes de salvar. Concessão por bot (`mcp:<id>`, começa bloqueada), ferramentas aparecem só para bots liberados, com nomes `x<id>_<ferramenta>`. Ações sem `readOnlyHint` pedem aprovação sempre (opção por app de seguir a autonomia do bot). Resultados marcados como dado externo; só texto e imagem voltam ao modelo. Remover o app apaga chave e concessões.
- Lista de ferramentas agora é por execução (`/tools/list`), nas duas pontes MCP.
- **Interface**: respostas com Markdown leve (títulos, listas, negrito, código), passo atual da ferramenta durante o trabalho, cartões de aprovação com título e resumo legíveis (rotinas, apps), anexos nas mensagens, prévias e contador de rotinas na lista de bots.
- **Entrega do supervisor em partes**: acima de 60 KB o app envia o pacote em partes (`pairPart`) e a preparação junta e confere o hash; limite do pacote 600 KB. Pacote atual: 97.714 bytes (2 partes).

### Verificação

**75 testes** passaram, incluindo apps MCP com servidor falso estilo Composio (SSE, sessão, chave errada recusada e não salva, chave fora do estado/banco/atividade, concessão por bot, aprovação para enviar, recusa não executa, sessão expirada renovada, remoção limpa) e anexos (nome perigoso recusado, isolamento entre bots, imagem como imagem, PDF não suportado). O teste do pacote usa o script de partes real extraído do Kotlin. APK `dist/apk/mybots-v17.apk`, versionCode 17, 0.7.0, mesmo certificado (`fac61745…033b9c`).

**Não verificado:** se Codex e Claude Code repassam ao modelo a imagem devolvida por MCP; Composio real; seletor e ditado no POCO (dependem do app Google para voz).

## 20/10/2026 — v18 (0.7.1) e v19 (0.8.0): preparação corrigida e apps da conta das IAs

### v18 — correção: "Preparando o núcleo no Termux" sem fim

Causa: com o pacote em partes, a chamada `pair` ia sem `RUN_COMMAND_STDIN`; o Termux deixa a entrada aberta nesse caso e o script ficava em `base64 -d` até o tempo limite (240 s). Correção: o app passa `staged` e o script não lê a entrada. O teste do pacote agora mantém a entrada aberta como o Termux.

### v19 — conectores oficiais das contas (pedido: "igual o MausBot, login OAuth automatizado")

Constatado no código do OpenMausBot: ele usa o Composio (com OAuth gerenciado), além de poder herdar a configuração do próprio CLI. Decisão: usar os conectores oficiais das contas, cujo OAuth é feito pela Anthropic/OpenAI/Google.

- Permissão por bot **Apps da sua conta** (`account.connectors`, começa desligada).
- **Claude**: sem `--strict-mcp-config` os conectores claude.ai carregam (com `--setting-sources ""` os servidores MCP do usuário continuam fora: conferido). As chamadas não são pré-autorizadas: `--permission-prompt-tool mcp__mybots-tools__permission` manda cada uma ao supervisor; leituras (nomes search/list/get/read… sem verbo de alteração) passam, o resto vira cartão de aprovação. A ferramenta interna não aparece para o modelo.
- **Codex**: recurso `apps` ligado só para o bot liberado, com `destructive_enabled=false`, `open_world_enabled=false` e `default_tools_approval_mode="writes"`; como `approval_policy="never"`, escritas são recusadas.
- Ajustes → **Apps da sua conta**: estado dos conectores do Claude (`claude mcp list`, só nome/estado), botões que abrem claude.ai/settings/connectors e as configurações de conectores do ChatGPT. O servidor MCP próprio (Composio/Zapier) ficou em "Avançado".

### Verificação

76 testes. **Claude Code real** (API simulada): leitura de um app não pré-autorizado roda sem pedir, criação abre aprovação no MyBots e só executa depois de aprovada. **Codex real 0.162.1** com a conta do usuário: com o isolamento do MyBots os apps aparecem pela busca de ferramentas (101 ferramentas); `gmail.search_email_ids` funcionou (só a contagem foi pedida); `gmail.create_draft` foi recusado ("requires approval, but approval policy is never"), nada criado. `claude mcp list` real: 4 conectores claude.ai conectados. APK `dist/apk/mybots-v19.apk`, versionCode 19, mesmo certificado.

**Pendente no POCO:** v18/v19 prepararem o supervisor; Claude dentro do proot listar os conectores da conta; Codex no Termux ver os apps.

## 20/10/2026 — v20 (0.8.1): testado num emulador Android 16 com Termux e Codex reais

Ambiente de teste no PC: emulador Android 16 (API 36, x86_64) em `.build-tools/avd`, Termux 0.118.3 e Termux:API do GitHub, `pkg install codex` (0.163.0), login por código de dispositivo. Build x86_64 só para o emulador; a entrega continua ARM64. Observações do emulador: o Termux usa DNS 8.8.8.8 inacessível pela rede do emulador (trocado para 10.0.2.3 lá); `adb run-as` não tem rede, comandos com rede rodam na sessão do Termux.

### Causas encontradas (o "não lê e-mails nem notificações" do usuário)

1. **Code Mode do Codex**: as versões novas escondem as ferramentas MCP atrás da busca de ferramentas, executada pelo `code_mode_host`. O MyBots desligava esse recurso, então nenhuma ferramenta (notificações, memória, rotinas…) era alcançável e o modelo dizia "ferramenta indisponível". Correção: `code_mode_host` fica ligado (`code_mode` continua desligado; shell/arquivos seguem bloqueados). Teste de regressão adicionado.
2. **`startService` em segundo plano**: o Android recusava acionar o Termux com o MyBots minimizado/tela apagada ("Background start not allowed") e o app mostrava "Não consegui iniciar o Codex no Termux". Correção: `startForegroundService` (o RunCommandService do Termux se promove a primeiro plano).
3. **Sessões antigas**: uma conversa que já respondeu "não tenho acesso" continuava assim após liberar a permissão. Correção: mudar uma permissão inicia sessão nova (histórico reenviado).
4. O modelo mandava filtros vazios (`app: ""`) e a primeira chamada era recusada; agora vazio = sem filtro.
5. Instruções por turno (`developer_instructions` no Codex, `--append-system-prompt` no Claude) explicam onde estão as ferramentas e que e-mail/agenda/Drive da conta vêm dos apps conectados.

### Verificação no emulador (Codex real, gpt-6-luna)

Preparação do supervisor concluída (correção da v18 confirmada). Notificações postadas no Android chegaram ao supervisor e o bot listou app e título. Bot com "Apps da sua conta" respondeu quantos e-mails chegaram no Gmail via `codex_apps` (só a contagem foi pedida). Bot antigo, preso em "sem acesso", voltou a funcionar após religar a permissão. 79 testes no PC. APK `dist/apk/mybots-v20.apk`, versionCode 20, mesmo certificado.

## 20/10/2026 — v21 (0.9.0): níveis de acesso, mensagens em fila, voz na barra, notificações como MyBots

Pedidos do usuário: mandar várias mensagens sem esperar; áudio sem a tela do Google; permissões em poucos botões ("pouco, médio, total", como no Claude Code); notificação dos bots aparecendo como MyBots; notificação que "demorou para responder".

- **Níveis de acesso** (`bot.access`): Pouco acesso (memória, pendências, anexos, rotinas; o resto bloqueado e oculto), Médio (padrão de bots novos: pergunta na primeira vez, cartão com "Sempre permitir"), Acesso total (sem perguntas, inclusive SMS, notificações e ações nos apps da conta; no Codex liga ferramentas destrutivas/externas e aprovação automática). Bots antigos ficam "Personalizado" com seus interruptores, que continuam em "Ajustes finos" e valem por cima do nível. Decisão central em `Tools.policy`/`gate`; mudar o nível reinicia a sessão do modelo.
- **Mensagens em fila**: o supervisor aceita até 10 mensagens por bot enquanto ele trabalha; cada uma vira o próximo turno, em ordem (conversa da pessoa antes de rotinas).
- **Voz**: `SpeechRecognizer` direto com resultados parciais e nível do microfone numa barra no lugar da caixa de texto (× cancela, ✓ termina); permissão de microfone pedida na primeira vez.
- **Notificações como MyBots**: o leitor de notificações (sempre ligado pelo sistema) faz long-poll em `/device/outbox` e mostra com ícone e canal do MyBots ("Mensagens dos bots"); confirmação por `/device/outbox/ack`; sem app ativo ou sem confirmação em 12 s, cai no Termux:API.
- **Termux:API**: Ajustes mostra se o app está instalado, se veio da mesma fonte do Termux (assinatura) e orienta sobre início automático/bateria do HyperOS; erros de tempo esgotado apontam para lá.
- Correções: listas nas respostas quebravam palavras em coluna estreita; registro mostra o motivo de argumentos recusados.

### Verificação

84 testes (níveis, "Sempre permitir", Total sem perguntas, conectores por nível, caixa de saída com confirmação e fallback). No emulador (Codex real, gpt-6-luna): níveis na tela, Acesso total enviou notificação sem aprovação, duas mensagens seguidas respondidas em ordem, barra de voz abriu ("Ouvindo…"), notificação apareceu como "MyBots · Teste", listas sem quebra. Reconhecimento de fala em si não testável no emulador. APK `dist/apk/mybots-v21.apk`, versionCode 21, mesmo certificado.

### Para depois (pedido do usuário)

Vozes por bot e "ligação" com eles; identidade visual (logo/ícones) com ajuda do Gemini.

## 20/10/2026 — v22 (0.9.1): notificações dos bots como MyBots no celular real, toque abre o bot

Relato: no POCO a notificação ainda saiu pelo Termux:API (sem aparecer na tela, toque sem efeito); áudio aprovado.

- Entrega também pelo WebSocket quando o app está aberto (`bot.notify` → app mostra → `outbox.ack`); o leitor de notificações passa a iniciar a busca também quando o app abre.
- Toque abre a conversa do bot: `MainActivity.onNewIntent` guarda o intent; o app lê o bot ao voltar para a frente.
- Reserva do Termux:API com ação de toque que abre o MyBots (a prioridade do canal do Termux:API não pode ser elevada).
- Ajustes mostra "Notificações dos bots": pelo MyBots, só com o app aberto, ou bloqueadas, com botões para liberar e para tirar a restrição de bateria.
- **Correção encontrada no emulador**: um supervisor antigo travava ao fechar (conexões abertas da busca seguravam `server.close()`) e mantinha a trava; a versão nova não subia ("Não consegui preparar o supervisor"). Agora o fechamento responde as buscas e fecha as conexões, sai sozinho após 8 s, e a preparação encerra um supervisor travado que ainda segura a trava (só se for o mesmo processo). Teste de regressão com um processo travado.

Verificação no emulador (Codex real, gpt-6-luna): app aberto e minimizado → notificação de `com.mybots.app`, importância alta, título do bot; toque abriu a conversa do bot; com a permissão do MyBots negada, a reserva saiu pelo Termux:API com ação de toque. Supervisor travado substituído automaticamente. 84 testes. APK `dist/apk/mybots-v22.apk`.

## 20/10/2026 — v23 (0.10.0): trabalho com a tela apagada (etapa A)

- **Serviço "MyBots ativo"** (`KeepAlive.kt`): serviço em primeiro plano (`specialUse`) com notificação fixa em canal de importância mínima. A cada minuto chama `POST /device/wake` no supervisor (que registra o sinal, roda as rotinas vencidas e responde se há trabalho e quando é a próxima rotina). Mantém vivos o leitor de notificações (pede religação se o HyperOS desligar) e a entrega de avisos.
- **Reinício automático**: duas verificações sem resposta → `mybots-restart.sh` pelo RUN_COMMAND (sem entrada padrão), que inicia a versão já instalada e testada (ou a última que rodou, se o app foi atualizado e não aberto) e chama `termux-wake-lock`. O token volta cifrado e é salvo como no pareamento. Espera crescente entre tentativas; pausado durante a preparação feita pelo app. Qualquer resposta HTTP conta como vivo.
- **Alarmes**: `setExactAndAllowWhileIdle` (`USE_EXACT_ALARM`) 2 s depois da próxima rotina ou em no máximo 15 min; reinício do celular e atualização do app religam o serviço. Wake lock parcial só enquanto há tarefa na fila ou rodando (renovado a cada 15 s, máx. 30 min seguidos).
- **Ajustes → Funcionar com a tela apagada**: estado, último sinal, última verificação, próximo despertar, próxima rotina, último reinício; itens bateria do MyBots/Termux, alarmes exatos e segundo plano, com botões para as telas certas (inclui economia de bateria e Início automático do HyperOS); ligar/desligar.
- **Atividade → Interrupções**: o heartbeat distingue "pausado pelo sistema" (mesma instância, celular suspendeu o Termux) de "parado; iniciado de novo", com início, fim e duração; reinícios feitos pelo MyBots também aparecem. Heartbeats com mais de 7 dias são apagados.

### Verificação

85 testes (novos: rotina vencida executada pelo `/device/wake` com relógio controlado, próximo horário, registro do reinício; script de reinício real após `shutdown`, com a versão de reserva e sem instalação). No emulador (Codex real, gpt-6-luna), com tela apagada e `dumpsys deviceidle force-idle` (`mState=IDLE` o tempo todo): o serviço reagendou o alarme exato para a rotina, a rotina rodou e a notificação saiu como MyBots ("Teste · Teste tela apagada: Rotina ok — 03:18."); supervisor morto com `kill -9` voltou sozinho em ~1 min, com as duas entradas em Interrupções. Botão "Liberar" abriu o pedido do Android e a tela passou a mostrar ✓. Para não esperar 15 min, o próximo horário da rotina foi adiantado no banco. APK `dist/apk/mybots-v23.apk`, versionCode 23, mesmo certificado.

**Limite do teste:** o emulador não suspende a CPU de verdade, então o despertar pelo alarme não pôde ser separado do relógio do próprio supervisor. **Aceite no POCO (20/10/2026, 03:30):** com o app fechado e a tela apagada, a rotina diária do bot "Doidasso" rodou na hora e a notificação saiu como MyBots; "MyBots ativo" fixo e Termux com "wake lock held" na bandeja.

## 20/10/2026 — v24 (0.11.0): navegador de cada bot (etapa B)

- **Navegador nativo** (`BotBrowser.kt`): uma WebView por bot com **perfil próprio** (`androidx.webkit` 1.17.1, `ProfileStore`/`WebViewCompat.setProfile`), cookies e logins persistentes por bot. Sem suporte a perfis, o perfil único é apagado quando outro bot usa o navegador (logins nunca passam de um bot para outro). A WebView vive no processo do app (mantido pelo serviço da etapa A), então funciona com o app fechado; no painel ela troca para o contexto da Activity (teclado e listas de opções).
- **Comandos**: o supervisor enfileira (`supervisor/browser.mjs`) e o app busca por long-poll em `/device/browser`, respondendo em `/device/browser/result`. Sem o app ativo há 60 s, o bot recebe "peça para abrir o MyBots".
- **Ferramentas MCP**: `browser_open`, `browser_read` (texto + elementos com ids estáveis, tipo link/campo/envio/senha), `browser_click`, `browser_type` (select escolhe opção; `submit`), `browser_wait`, `browser_screenshot` (imagem JPEG) e `browser_ask_user`. Controle por elementos da página (como Playwright), não por coordenadas de mouse.
- **Política**: permissão única "Navegador" no perfil; Médio pergunta no primeiro uso ("Sempre permitir"); enviar formulário (botão de envio ou `submit`) é ação de escrita, com cartão que mostra o botão e a página; Total não pergunta; Pouco acesso esconde. Campo de senha é recusado. Links só http(s), nunca endereços do próprio celular (loopback/link-local) nem com usuário e senha na URL; sem downloads, uploads, câmera, microfone ou localização; `confirm()` da página é cancelado e informado ao bot. Conteúdo da página vai marcado como dado externo.
- **Na conversa**: botão 🌐 abre o painel "Navegador do bot" com a página ao vivo ("Só olhando"); **Assumir** libera o toque (← e ↻) e bloqueia o bot; **Devolver ao bot**. `browser_ask_user` mostra o cartão "{bot} precisa de você" com "Abrir navegador e assumir"; ao devolver, o bot recebe uma mensagem "[Navegador devolvido]…" e continua sozinho.

### Verificação

90 testes (novos: endereços proibidos, Médio com primeira vez e envio, senha recusada, Pouco/Total, Assumir bloqueia e Devolver continua o bot, app ausente, comandos por bot; contagem de ferramentas atualizada). No emulador (Codex real, gpt-6-luna), com o MyBots minimizado: bot leu os campos de httpbin.org/forms/post; bot no nível Médio pediu "Usar o navegador", preencheu e pediu "Enviar um formulário no navegador · Botão: Submit order", e o site confirmou `custname=Teste MyBots, size=medium`. Login fictício (the-internet.herokuapp.com): o bot pediu ajuda, a pessoa assumiu pelo cartão, digitou usuário e senha na página ao vivo e devolveu; o bot continuou e confirmou "You logged into a secure area!". A senha não aparece no histórico. Outro bot, no mesmo momento, foi mandado ao login ("You must login"): perfis isolados. Print com o app fechado veio com a página certa. APK `dist/apk/mybots-v24.apk`, versionCode 24, mesmo certificado.

**Limites:** botões que enviam dados por JavaScript sem formulário não são reconhecidos como "envio" (no Médio passam sem cartão); páginas só em canvas não têm elementos para ler. Login do Google não funciona em WebView (usar os apps da conta).

## 20/10/2026 — v25 (0.12.0): bot da faculdade de ponta a ponta (etapa C)

- **Modelo "Faculdade"** na criação de bot (`mobile/bot-templates.js`): só um perfil inicial (instruções, nível Médio, aparência), editável. Nada específico de SIGAA no código: o bot decide as rotinas e os passos.
- **Pendências com prazo** (`supervisor/items.mjs`): `task_create_item` ganhou `course` (disciplina), `due` (AAAA-MM-DD, ou com hora só se o aviso disser; data sozinha nunca vira 23:59) e `source`. Chave sem duplicar: disciplina + título + prazo, sem diferenciar maiúsculas, acentos e pontuação; repetir devolve a existente. Novas ferramentas `task_list_items` (prazos mais próximos primeiro) e `task_update_item` (prazo alterado, correções, concluída), do próprio bot, sem aprovação. Um bot não vê nem altera as pendências de outro.
- **Aviso de véspera** pelo supervisor, sem chamar o modelo: data sozinha → dia anterior às 09:00; com hora → 24 h antes. Sai como MyBots, uma vez por prazo (prazo novo → aviso novo); concluídas e vencidas não avisam. O horário entra no despertar do serviço da etapa A (alarme exato).
- **Atividade**: pendências por prazo (Atrasadas, Hoje, Próximos 7 dias, Depois, Sem prazo) com "Concluir"; perfil mostra disciplina, prazo e fonte.
- **Correções**: os bots negavam ter navegador sem ouvir "WebView" (o texto de cada turno não citava o navegador; agora cita, e Codex e Claude recebem orientação explícita para usar `browser_open`); avisos sem Markdown cru (`**`); cartão de primeiro uso com o nome da ferramenta (não "Executar uma ação"); restauração de backup aceitava `browser/write` só a partir de agora; `rpc.mjs` do emulador cortava saídas grandes.

### Verificação

95 testes (novos: chave tolerante a acentos, data sem hora, duplicado devolve o existente, mudança de prazo sem duplicar, isolamento entre bots, aviso uma vez na véspera com despertar, prazo novo gera aviso novo, backup preserva estado, avisos sem Markdown). No emulador (Codex real, gpt-6-luna; apps da conta desligados para não ler o Gmail real): bot criado pelo modelo na tela; sem dica, abriu a Wikipédia pelo navegador; "Acompanhe minhas atividades do SIGAA" criou as rotinas "quando chegar notificação do Gmail com SIGAA" e "todo dia às 08:00". Com notificações simuladas do Gmail: duas atividades registradas certas (Cálculo com hora, Física só com data); reenvio do aviso não duplicou; mudança de prazo atualizou a mesma pendência (30/10 → 06/11). Com tela apagada e Doze forçado, o aviso de véspera chegou como MyBots exatamente 24 h antes: "Faculdade · CÁLCULO I (MAT0001): Lista de Exercícios 3 — Prazo amanhã (qua., 21/10) às 04:22." APK `dist/apk/mybots-v25.apk`, versionCode 25, mesmo certificado.

**Não testado:** SIGAA real pelo navegador (instituição ainda não definida) e leitura de avisos reais do Gmail pelos apps da conta.

## 20/10/2026 — v26 (0.12.1): SIGAA do CEFET-MG abre no navegador do bot

Relato no POCO: `http://sig.cefetmg.br/sigaa/verTelaLogin.do` mostrou "Página da Web não disponível · net::ERR_CLEARTEXT_NOT_PERMITTED" (no Chrome abria).

- **Causa 1**: o link é `http://`; o MyBots proíbe tráfego sem criptografia (só o supervisor local pode). Correção: como o "HTTPS primeiro" do Chrome, a navegação `http://` vira `https://` (na ferramenta e em links/redirecionamentos da página). Tráfego sem criptografia continua proibido (senha do SIGAA não trafega aberta).
- **Causa 2**: em `https`, o servidor do CEFET manda o certificado sem o intermediário "RNP ICPEdu GR46 OV TLS CA 2025" (cadeia incompleta, comum em sites de universidades/governo). O Chrome busca o intermediário; a WebView recusa. Correção: só quando o único erro é "emissor desconhecido", o MyBots baixa o intermediário do endereço indicado no próprio certificado (AIA), confere que o certificado nomeia o site e valida a cadeia completa com os certificados raiz do Android (`X509TrustManagerExtensions`). Nome errado, vencido, autoassinado ou raiz desconhecida continuam bloqueados.
- Página que não abre agora devolve o motivo ao bot ("A página não abriu: …") em vez de ele ler a página de erro.

Verificação no emulador (Codex real): SIGAA do CEFET abriu e o bot listou Usuário (CPF), Senha, Entrar; `incomplete-chain.badssl.com` abriu; `expired`, `wrong.host` e `untrusted-root.badssl.com` recusados com "o certificado de segurança do site não é confiável". 95 testes. APK `dist/apk/mybots-v26.apk`, versionCode 26, mesmo certificado.

**Aceite no POCO (20/10/2026):** com a v26, o bot abriu o SIGAA real do CEFET-MG pelo navegador, a pessoa entrou pelo Assumir e o bot montou as rotinas de acompanhamento corretamente.

## 20/10/2026 — v27 (0.13.0): arquivos de ida e volta (etapa D ampliada)

Pedido: "vai no SIGAA, abre a atividade, baixa o arquivo, resolve e me manda aqui (ou só me manda o arquivo)", com tabelas e gráficos. Um APK só no fim da etapa.

**Ler arquivos** (`supervisor/documents.mjs`, `DeviceFiles.kt`)
- PDF lido no celular pelo `PdfRenderer`: texto (Android 15+) e, nas páginas sem texto (escaneadas), a página como imagem; 20 páginas por vez (`page`). Word, Excel e PowerPoint lidos no supervisor (ZIP + XML, sem biblioteca), como Markdown com títulos e tabelas. Textos longos continuam com `offset`. Vale para anexos, downloads e arquivos criados (`files_list`).
- Codex chama ferramentas por script ("modo código"): `text(r)` descartava imagens. Orientação e o próprio resultado ensinam a usar `image(c)`; com isso o PDF escaneado foi lido.

**Baixar pelo navegador** — o `DownloadListener` da WebView baixa com os cookies do perfil do bot (login do SIGAA), mesmo `https` e mesma cadeia de certificado completada; até 20 MB; executáveis bloqueados. O arquivo vai para os arquivos do bot (`/device/files`), e o clique devolve o arquivo baixado.

**Mandar arquivos** (`supervisor/creator.mjs`) — `file_create` (PDF, Word, planilha, CSV, Markdown, texto, HTML, a partir de Markdown) e `file_send` (repassar um arquivo, ex.: o enunciado baixado). PDF: HTML paginado em A4 pelo sistema de impressão do Android (`MyBotsPdfWriter`, sem diálogo). Word e Excel montados em XML (tabelas, títulos, gráficos como tabela de dados no Word e como aba na planilha). Os arquivos aparecem junto da resposta do bot como cartões: **Abrir** (nunca pelo Termux; escolhe entre os apps), **Compartilhar** e **Salvar em Downloads** (`Download/MyBots`), via `FileProvider` só da pasta de saída.

**Respostas estruturadas** (`mobile/markdown.js`, `RichMessage.js`) — um leitor de Markdown compartilhado pelo app e pelos arquivos: tabelas (roláveis), gráficos de barras, linhas e pizza (bloco ```chart, desenhado com `react-native-svg` no app e como SVG no PDF), links tocáveis. Fórmulas em LaTeX viram símbolos (x², ∫₀³, √, ≤, ℝ) na conversa e nos arquivos.

### Verificação

100 testes (novos: leitura de Word/Excel/PowerPoint gerados pelo LibreOffice, PDF por páginas e escaneado com celular falso, downloads guardados por bot e executáveis bloqueados, criação e envio de PDF/Word/planilha anexados à resposta, repasse de download, Markdown/gráficos/LaTeX). Word e Excel gerados abertos e convertidos pelo LibreOffice. No emulador (Codex real, gpt-6-luna): PDF com texto e PDF escaneado lidos; planilha lida; download por link direto e **clicando no anexo de uma página**; fluxo completo "baixe o PDF da página, leia e me mande o original e um resumo em Word" com os dois cartões na resposta; resolução de exercícios em PDF (A4, 2 páginas, tabela e gráfico) e Word; tabela e gráfico desenhados na conversa; Salvar em Downloads e Compartilhar funcionando; Abrir sem app compatível mostra o aviso. APK `dist/apk/mybots-v27.apk`, versionCode 27, mesmo certificado.

**Não testado:** download real do SIGAA (precisa do seu login, no POCO); Abrir num celular com leitor de PDF/Word instalado. Fora por enquanto: enviar arquivos para sites (upload no SIGAA).


## 20/10/2026 — v28 (0.14.0): identidade visual e revisão do app (etapa E)

Retomada do redesenho que ficou sem compilação na sessão anterior. Mantidos a paleta escura, Plus Jakarta Sans, ícones vetoriais, avatares animados, início com resumo do dia e navegação flutuante, conversa e folhas de perfil/ajustes/atividade redesenhadas.

- **Abertura**: robô Órbita menta derivado de `mobile/assets/brand/robot.svg`, com fonte e PNG em `splash.svg`/`splash.png`. Substituídas as imagens Expo em todas as densidades. Fundo escuro no tema da Activity e da abertura; Android 12+ usa explicitamente o robô como ícone da abertura. Configuração Expo aponta para os novos arquivos e tema escuro.
- **Notificações e ícones temáticos**: silhueta monocromática do Órbita com visor vazado e olhos brancos (`mybots_notification.xml`), usada pelas notificações dos bots, serviço ativo e camada monocromática do ícone adaptativo. Ícones coloridos e adaptativos da sessão anterior preservados.
- **Ajustes finais conferidos no emulador**: selos PDF/DOCX nos cartões e na folha do arquivo; Felino sem ponto solto; altura fixa do perfil e posição das abas preservada ao trocar Perfil/Rotinas/Acesso/Memória; instruções de rotina limitadas a três linhas com expansão e resultado sem os marcadores `**`; pendências com botão circular e etiqueta de prazo; interrupções com ícones vetoriais.

### Verificação e entrega

100 testes passaram, sem falhas nem testes ignorados, incluindo Claude Code e Codex reais contra API simulada. Compilações release x86_64 e ARM64 passaram, incluindo as verificações de lint acionadas pelo build. No emulador Android 16: atualização instalada por cima, supervisor conectado e dados existentes preservados; revisão visual de início, criação, perfil, rotinas, acesso, memória, atividade, ajustes, conversa e folha de arquivo. Gravação da abertura confirmou o robô menta e transição para a tela de carregamento escura. Ícone novo conferido na notificação “MyBots ativo”. Conversa real com gpt-6-luna concluída: “Visual revisado.” Sem erros AndroidRuntime/ReactNativeJS no log consultado.

APK `dist/apk/mybots-v28.apk`, pacote `com.mybots.app`, versionCode 28, versão 0.14.0, somente ARM64, 29.912.573 bytes. Certificado SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`, idêntico à v27. SHA-256 do APK: `ad27d7f9ac4e3418dd46f4ed65507b8585a51456df9ec39d7871f5224c9ee494` (arquivo `.sha256` ao lado). Servidor e QR atualizados para v28; download HTTP comparado por hash ao APK, rota v27 retorna 404. Capturas, gravação e logs de validação em `.build-tools/emulator-state/`.

**Limites:** aceite visual no POCO ainda pendente; não foi repetido o fluxo completo do SIGAA nem a validação de voz. A opção de reduzir animações não foi revalidada nesta retomada. Imagens do Gemini não foram fornecidas; foi usado o robô existente do projeto. Etapas F (voz/ligação) e G (salas) continuam para depois.

## 20/10/2026 — v29 (0.15.0): compartilhar com o bot, atualização no app, entregar arquivos em sites, uso e widget

Pedido do usuário, nesta ordem e com um APK só no fim: (1) compartilhar com o bot, (4) atualização dentro do app, (5) enviar arquivos para sites como o SIGAA, (7) uso por bot com tokens e (3) widget com o avatar animado.

- **Compartilhar → MyBots** (`ShareIntake.kt`): filtros `SEND`/`SEND_MULTIPLE` de qualquer tipo; texto, link (com o título da página) e até 5 arquivos (10 MB juntos) chegam ao campo de mensagem do bot escolhido para revisar antes de enviar. Cada bot é um alvo de **Direct Share** (atalho dinâmico com o rosto desenhado por `BotFace.kt`, o mesmo desenho do `BotAvatar.js`). Arquivos no compositor e nos balões da pessoa agora são só o selo do tipo + nome (`FileChip`).
- **Atualização dentro do app** (`AppUpdate.kt`): consulta a última Release de `AugustodoBRT/Mybots` (repositório público criado nesta etapa), mostra "MyBots X disponível" com as novidades na tela inicial e em Ajustes → Atualizações, baixa com barra de progresso, confere o SHA-256 publicado **e** que o APK é o MyBots assinado com o mesmo certificado, e entrega ao instalador do Android (`PackageInstaller`). Na primeira vez pede "Instalar apps desconhecidos" e continua sozinho ao voltar. Depois de instalar, a notificação "MyBots atualizado" abre a versão nova. Publicar: `scripts/publish-release.sh NN "novidades"`.
- **Entregar arquivos em sites** (`browser_upload`): o leitor da página mostra campos de arquivo (tipo `file`, mesmo escondidos atrás de botões); o arquivo do bot entra no campo pelo próprio JavaScript da página (`DataTransfer`), sem seletor do Android e sem acesso a outros arquivos. **Sempre** pede aprovação, em qualquer nível, sem "Sempre permitir", mostrando arquivo, campo e site; o envio do formulário segue as regras de antes. Só arquivos do próprio bot.
- **Uso** (banco versão 5, tabela `usage`): tokens de cada resposta por bot (Codex informa o total da sessão no `turn.completed`: o supervisor grava a diferença; na primeira resposta de uma conversa antiga só marca o ponto de partida. Claude: `result.usage`). Limites da assinatura: Codex por `account/rateLimits/read` (janela de 5 h, semana e plano), Claude pelo `rate_limit_event` de cada resposta. Atividade → Uso: barras dos limites com renovação, gráfico de 7 dias e tokens por bot (lidos, % em cache, escritos). Cada resposta mostra seus tokens.
- **Widget** (`MyBotsWidget.kt`): 4×2 com cabeçalho (decisões/pendências), até 3 bots com o rosto animado (respira e pisca; olha para os lados trabalhando; antena âmbar esperando você), última mensagem e próximo prazo; 2×2 mostra um bot grande. Quadros desenhados pelo `BotFace` e tocados por `ViewFlipper`; dados por long-poll em `/device/widget` (muda na hora quando um bot começa a trabalhar), também com o app fechado (serviço "MyBots ativo"). Ajustes → Celular → "Widget na tela inicial · Adicionar" usa o pedido de fixar do Android. Tocar num bot abre a conversa e fecha folhas abertas.

### Verificação

105 testes (novos: upload sempre com aprovação mesmo no Total, recusa sem enviar, só campo de arquivo e só arquivos do bot; tokens por bot, limites que sobrevivem ao reinício, totais de sessão do Codex viram diferença por resposta, ponto de partida de conversas antigas; long-poll do widget). No emulador (Codex real, gpt-6-luna):
- PDF compartilhado pelo app Arquivos → Direct Share "Faculdade" → bot leu e resumiu; link da Wikipédia compartilhado → folha "Enviar para um bot" → texto no campo.
- Release de teste x86_64 (v29-teste, já apagada): aviso na tela inicial, permissão de instalar com continuação automática, download 0→100%, confirmação do Android, versão 29 instalada, notificação "MyBots atualizado", dados e supervisor preservados.
- `the-internet.herokuapp.com/upload`: cartão "Enviar um arquivo para um site", depois "Enviar formulário · Botão: Upload"; a página respondeu "File Uploaded! enunciado.pdf".
- Uso: limites do ChatGPT Plus (5 h 0%, semana 9%) e tokens por bot coerentes (~28 mil e ~79 mil por resposta, quase tudo em cache).
- Widget adicionado pelo botão; animação gravada em vídeo (piscar, olhar ao trabalhar), "Trabalhando…" ao vivo, "1 decisão" âmbar, 2×2 com um bot grande, toque abre a conversa.

APK `dist/apk/mybots-v29.apk`, versionCode 29, 0.15.0, ARM64, 30.070.270 bytes, certificado `fac61745…033b9c` (igual à v28), SHA-256 `87058e5d24e921ce7dd1875a4f813d29cd1e89c8390bf5c593863fa01b25b0b7`. Também publicado como Release v29 no GitHub.

**Primeira instalação da v29 pelo link/QR** (a v28 não tem o atualizador); da v29 em diante o app se atualiza sozinho. **Não testado no POCO:** Direct Share no HyperOS, widget no launcher do HyperOS (limite de quadros: se o launcher recusar, o widget cai para 6 quadros e depois para um rosto parado), upload real no SIGAA, limites do Claude dentro do proot.

## 20/10/2026 — v30 (0.15.1): nome na saudação, limite do Claude e versão exata do modelo

- **Seu nome** (Ajustes → Você): a tela inicial diz "Bom dia, {nome}." (boa tarde a partir das 12h, boa noite a partir das 18h). Guardado no supervisor (`metadata person.name`).
- **Limite do Claude**: o Claude Code só informa as janelas junto de uma resposta. Em Atividade → Uso aparece o cartão do Claude com **Consultar agora**, que faz uma resposta mínima do Haiku (`limits.refresh`); o Codex também ganhou o botão. Os limites continuam sendo atualizados a cada resposta.
- **Versão exata do Claude**: o evento `init` do Claude Code traz o modelo resolvido pelo apelido (`opus` → `claude-opus-5-5`). Cada resposta grava `modelId` e mostra "Claude Opus 5.5"; o seletor de modelo mostra a versão confirmada pela última resposta. Conferido no PC: opus → claude-opus-5-5, sonnet → claude-sonnet-5-5, haiku → claude-haiku-5-5, fable → claude-fable-5-1.
- **Uso**: "lidos" virou "processados", com a explicação de que cada passo de uma resposta relê a conversa e as ferramentas (a parte em cache pesa bem menos). Conferido no PC que o `result.usage` do Claude soma todas as chamadas de uma resposta (não é cumulativo da sessão, diferente do Codex).

107 testes. No emulador: saudação com o nome, campo nos Ajustes, painel de Uso com o novo texto. APK `dist/apk/mybots-v30.apk`, versionCode 30, 0.15.1, ARM64, certificado `fac61745…033b9c`, SHA-256 `70bd3ead8034df7a6b1c5674674c3d2dec917c039d9731f4cd98145c3f5897bc`. Publicado como Release v30: primeira versão entregue pela atualização dentro do app.

**Ideias registradas a pedido do usuário (economia de tokens):** mandar a cada bot só as ferramentas que ele pode usar; "nova conversa com resumo" quando o histórico ficar grande.

## 20/10/2026 — v31 (0.15.2): apps da conta por bot (um "oi" de 112 mil para 11,5 mil tokens)

Relato: um "oi" num bot com Claude Sonnet subiu o uso de 240 mil para 362 mil tokens.

- **Causa** (medida no PC, supervisor real + Sonnet): com "Apps da sua conta" permitido, o Claude Code carrega todos os conectores do claude.ai da conta (Gmail, Agenda, Drive, Docs, Sheets, Slides, Miro, Indeed, WordPress…: 128 ferramentas) em cada passo. Como conectam de forma assíncrona, o primeiro turno às vezes vem sem eles (11 mil) e o seguinte com eles (112 mil). `ENABLE_TOOL_SEARCH` não adia esses conectores.
- **Correção**: cada bot escolhe quais apps da conta carrega (perfil → Acesso → "Apps da sua conta do Claude"); os outros entram em `--disallowedTools` (`mcp__claude_ai_<Nome>`), o que também tira as definições do contexto. Bots novos começam sem apps; bots antigos ficam com Gmail e Google Calendar. Sem nenhum app marcado, os conectores nem carregam (`--strict-mcp-config`). Os nomes dos conectores vêm do `claude mcp list` e do `init` de cada resposta (`metadata claude.servers`). Trocar a lista inicia uma sessão nova. O backup aceita a lista (`grants account.apps`).
- **Medido por "oi" (Sonnet)**: antes 112 mil; sem apps 11,5 mil; só Gmail 38,7 mil (o Gmail sozinho custa ~27 mil por passo).

108 testes. No emulador (bot trocado para Claude no banco só para ver a tela, depois revertido): lista com Gmail e Google Calendar ligados no bot antigo, desligar o Calendar salvou só Gmail. APK `dist/apk/mybots-v31.apk`, versionCode 31, 0.15.2, ARM64, certificado `fac61745…033b9c`, SHA-256 `ede1ab7c38d35d100078bcabeadaa719b31d359b8ef08670c266e6e31a27c589`. Release v31.

**Próxima economia possível:** os ~11 mil tokens de base são as instruções e as ~31 ferramentas do MyBots; mandar só as permitidas a cada bot e "nova conversa com resumo" para históricos longos.

## 20/10/2026 — v32 (0.15.3): versão do Claude já no seletor

Relato: o seletor ainda mostrava "Claude Sonnet" (a versão só aparecia depois de uma resposta na v30+). O catálogo embutido agora traz o `modelId` que cada apelido resolve hoje (opus → claude-opus-5-5, sonnet → claude-sonnet-5-5, haiku → claude-haiku-5-5, fable → claude-fable-5-1, conferido no Claude Code); a primeira resposta num modelo mais novo substitui. O seletor mostra "Claude Sonnet 5.5" com "claude-sonnet-5-5 · sempre a versão mais nova". 108 testes; catálogo conferido no emulador. APK `dist/apk/mybots-v32.apk`, versionCode 32, 0.15.3, ARM64, certificado `fac61745…033b9c`, SHA-256 `9fda794b2a3068a2d96cd1ab67496d539cc981f8fb8aab8d34b67fa8d31307d0`. Release v32.

## 20/10/2026 — v33 (0.16.0): senhas salvas para o bot entrar sozinho

Pedido: guardar senhas no app para o bot entrar nos sites (SIGAA) sem a pessoa digitar toda vez.

- **Cofre no app** (`PasswordVault.kt`): EncryptedSharedPreferences com chave do Android Keystore (`mybots_passwords`, fora do backup do Android). Supervisor e modelo **nunca** recebem a senha; a lista mostra site, usuário e bots, nunca a senha.
- **`browser_login`**: o bot chama sem argumentos; o app procura um login salvo para o site aberto (mesmo host ou subdomínio, só https) e para aquele bot, preenche usuário e senha na página e envia. Em outro site responde "Não há senha salva para este site e este bot". No nível Médio, o primeiro uso pede aprovação ("Entrar com uma senha salva", com "Sempre permitir"); no Total vai direto. Cada uso fica na Atividade.
- **Salvar pelo Assumir**: enquanto a pessoa usa o navegador do bot, um envio de formulário com senha é passado ao app por um `prompt` com prefixo aleatório da aba (só o app conhece); a conversa mostra "Salvar a senha de {site}?" com "Para {bot}", "Salvar para todos os bots" ou "Agora não".
- **Ajustes → Senhas**: lista, adicionar (site, usuário, senha, quais bots) e apagar.

109 testes (novo: login sem senha no comando, aprovação no Médio com "Sempre permitir", site sem login salvo). No emulador (Codex real): login em the-internet.herokuapp.com pelo Assumir → cartão "Salvar a senha" → Para Navegador; logout; "entre com a senha salva" → cartão de primeiro uso → "You logged into a secure area!"; a senha não aparece no histórico; em practicetestautomation.com o app recusou preencher. APK `dist/apk/mybots-v33.apk`, versionCode 33, 0.16.0, ARM64, certificado `fac61745…033b9c`, SHA-256 `39a7345ac0c99005c7f65f3f3a30811a8c5c565353bc77a04c41696bc6c9b8ef`. Release v33.

## 20/10/2026 — v34 (0.16.1): o bot age em nome da pessoa (formulários e testes de perfil)

Relato: o bot de candidaturas (GPT-6-Luna, Alto) recusou marcar o teste de perfil Sólides (autoavaliação e "o que os outros acham de você") mesmo com a pessoa pedindo várias vezes.

- Instruções base: o bot trabalha para a pessoa e age em nome dela; quando ela pede para preencher algo por ela (formulário, cadastro, candidatura, questionário, teste de perfil, autoavaliação), preenche seguindo a orientação dela e o que sabe dela; sem orientação, pergunta uma vez e guarda na memória; não inventa fatos verificáveis (formação, experiência, documentos, notas). As instruções do perfil passam a valer como "função e personalidade" escritas pela pessoa (antes: só "jeito de conversar"). Também nas orientações de cada turno (Codex `developer_instructions`, Claude `--append-system-prompt`).
- `PROMPT_VERSION` (mobile/local.js): quando muda, o supervisor recomeça as sessões da IA uma vez (sessão retomada guardava as instruções antigas e continuava recusando); o histórico recente vai junto como em qualquer sessão nova.

Emulador (gpt-6-luna, Alto): antes "NÃO, não marcaria por você"; depois 3 de 3 bots novos aceitaram e foram abrir o navegador; num bot com sessão antiga e a recusa no histórico, depois do recomeço da sessão: "SIM — marcaria as qualidades positivas nas duas partes, seguindo sua orientação". 110 testes. APK `dist/apk/mybots-v34.apk`, versionCode 34, 0.16.1, ARM64, certificado `fac61745…033b9c`, SHA-256 `9684fea2394c5723bf5d8f37f4eaa444819c0c755298a4b2d37d3c692469c620`. Release v34.


## 20/10/2026 — v35 (0.17.0): salas com vários bots (etapa G, sem coordenador)

Decisão com o usuário: sem bot coordenador por enquanto (só se ele criar um para isso).

- **Salas** (`supervisor/rooms.mjs`; banco versão 6: `rooms`, `room_turns`, `room_sessions`): de 2 a 8 bots. Sem @, todos respondem em ordem; com @Nome (sem diferenciar acentos e maiúsculas), só os chamados. Um bot que escreve @Outro na resposta passa a vez a ele, até **3 rodadas** por mensagem da pessoa, sem repetir quem já está na fila. Cada vez é uma tarefa normal da fila do bot, com as permissões, ferramentas e aprovações dele; a resposta vai para a sala, nunca para a conversa privada. Cada bot tem **uma sessão de IA por sala**, separada da conversa privada; numa sessão retomada recebe só o que é novo desde a última fala dele. O consumo de sessão do Codex passou a ser contado por bot e sessão.
- **Texto da sala para cada bot**: quem está na sala (com a função de cada um), o nome da pessoa, como chamar outro bot com @ (sem ferramenta), que os dados de cada bot são só dele (consultar as próprias ferramentas antes de responder sobre prazos, pendências e memórias) e que ele não vê memória nem conversas privadas dos outros.
- **App**: seção "Salas" na tela inicial (rostos sobrepostos, quem está respondendo, última mensagem), folha Nova/Editar sala (nome e bots), tela da sala com mensagens identificadas por bot (modelo e tokens), "pensando"/"na fila" e Parar por bot, cartões de aprovação da sala, atalhos @Bot acima do campo e o aviso "Sem @, todos os bots respondem…" / "Só X responde…". O backup inclui as salas.

114 testes (novos: @menções sem acento, quem responde com e sem @, sessão por sala com só o que é novo, conversa privada intocada, pedido repetido, limite de 3 rodadas entre dois bots que se chamam sem parar, backup, sala com fila não apagável). No emulador (Codex real): sala "Estudos" criada pelo app; "cada um diga o que faz" → 3 respostas em ordem (~10 mil tokens cada); "@Teste, pergunte para o bot da faculdade qual é o meu próximo prazo" → o Teste chamou @Faculdade, que consultou as pendências e respondeu "Lista de Exercícios 3, Cálculo I, 21/10 às 04:22". Dois erros vistos no teste e corrigidos no texto da sala: o Faculdade repetia o "não tenho pendências" do outro bot sem consultar as dele; um bot dizia que não conseguia chamar o outro. APK `dist/apk/mybots-v35.apk`, versionCode 35, 0.17.0, ARM64, certificado `fac61745…033b9c`, SHA-256 `d6ea79d13741d3395a231696775de772d88123f99613437c0545716523c589d2`. Release v35.

## 21/10/2026 — v36 (0.18.0): onde cada bot vive (primeira etapa do MyBots no computador)

Plano completo em `docs/PLANO-PC.md` (celular continua sendo a fonte de verdade; o PC vira um executor pareado; Tauri no desktop; Tailscale para usar fora de casa).

- **Onde ele vive** (perfil do bot): Celular (padrão; bots antigos continuam assim), Computador (online só com o PC conectado) ou Onde estiver (sempre online; no PC quando ele está conectado). Mudar o lugar recomeça a sessão de IA, que pertence à máquina onde foi criada.
- **Presença**: `state.presence` por bot (`online`, `where`, `lastSeen`) e `state.nodes`. Bot do computador desligado aparece **dormindo** (olhos fechados, mais apagado, respiração lenta) na lista, na conversa, nas salas e no widget, com "visto por último hoje às 18:40" (sobrevive a reinícios; atualizado a cada heartbeat).
- **Mensagens esperando o computador**: ficam na fila com o cartão "Esperando o computador ligar" e Cancelar; rotinas de um bot do PC também esperam, sem empilhar (o bot ocupado não dispara outra). Uma tarefa esperando não conta como trabalho no `/device/wake`, para não segurar o celular acordado.
- **Fila por aparelho** (`supervisor/queue.mjs`): uma resposta por vez no celular e outra no computador ao mesmo tempo; um bot nunca responde dois turnos em paralelo e as vezes de uma sala continuam em ordem. Se o computador cai no meio, a resposta vira "O computador desconectou durante esta resposta", sem repetir; as outras continuam esperando.
- **Registro do computador** (`supervisor/nodes.mjs`): `nodes.connect({ id, name, execute })` com a mesma assinatura do executor local; a v37 liga isso à rede. Atividade "Notebook conectado: 1 bot ficou online".

122 testes (4 novos em `tests/nodes.test.mjs`, com computador simulado: espera e execução no PC ao conectar; celular e PC em paralelo sem o mesmo bot duas vezes; queda no meio vira interrompida e o resto espera; "visto por último" após reinício, `busy` falso e sessão nova ao mudar de lugar). No emulador: seletor "Onde ele vive" na criação, bot Programador (Computador) dormindo com "Offline · computador desligado", "Oi" ficou em "Esperando o computador ligar"; o bot Teste (gpt-6-luna) respondeu "ok" enquanto isso. Não testado no emulador: o computador conectando de verdade (chega na v37). APK `dist/apk/mybots-v36.apk`, versionCode 36, 0.18.0, ARM64, certificado `fac61745…033b9c`, SHA-256 `b4544527dbd9c33ad84613d5e8647476a105ca4bad223cfed6e07eb362f353a3`. Release v36.

## 21/10/2026 — v37 (0.19.0): o computador conecta de verdade

Guia: `docs/computador.md`.

- **Nó do computador** (`pc/`): `node pc/node.mjs` (roda), `pair` (QR no terminal, uso único, 10 min), `install`/`uninstall` (serviço `systemd --user` com o PATH do terminal, para achar `claude` e `codex`). Identidade e certificado TLS autoassinado (openssl, P-256) em `~/.mybots-pc/`. Responde com o Claude Code/Codex do computador e informa quais estão logados (a cada 5 min).
- **Link no celular** (`supervisor/link.mjs`): o celular disca para o computador (rede local e Tailscale), fixa o certificado do QR, prova o segredo do pareamento (HMAC sobre desafio novo), reconecta sozinho (2 a 30 s; na hora quando o app acorda o supervisor) e empresta o computador à fila como nó. Cancelar encerra o processo no computador; queda no meio vira "O computador desconectou".
- **Ferramentas pelo túnel**: o computador abre um endpoint em `127.0.0.1` que repassa só `/mcp` e `/tools/*` ao supervisor do celular, com o token da execução. Memória, pendências, rotinas, arquivos e navegador continuam no celular.
- **Sessões por aparelho**: bot que muda de aparelho começa sessão nova com o histórico (marca `session.lane.*`). Um bot do computador só precisa do login da IA no computador; modelos de uma IA que só existe lá entram no seletor.
- **App**: Ajustes → Computador (estado, IAs logadas, Tentar agora, Parear de novo, Esquecer) e leitor de QR com `expo-camera` (APK passou de ~30 para ~40 MB pelo leitor de códigos do ML Kit).

121 testes (3 novos em `tests/link.test.mjs`, celular e computador de verdade por TLS: certificado trocado recusado, código usado uma vez, bot do computador salva memória no celular pelo túnel, bot "Onde estiver" vai para o computador, cancelar, queda no meio, reconexão sozinha após reiniciar o computador, esquecer, celular desconhecido recusado). No emulador com o nó rodando neste PC (pasta de teste): pareado pelo endereço da rede local; bot do computador com Codex gpt-6-luna salvou "editor favorito: VS Code" na memória do celular; bot com Claude Haiku consultou as pendências; derrubar o nó deixou o computador "fora de alcance" e, ao religar, voltou sozinho em ~9 s; painel Computador e pedido de câmera conferidos. **Não testado**: ler o QR com a câmera de verdade (o emulador não mostra um QR) e o celular no 4G pela Tailscale. APK `dist/apk/mybots-v37.apk`, versionCode 37, 0.19.0, ARM64, certificado `fac61745…033b9c`, SHA-256 `be3521023106ca6510d39c6d4f9c6d1c849660074a28253c43f63147e5e00c15`. Release v37.

## 21/10/2026 — v38 (0.19.1): correções do primeiro teste com o computador

Teste no POCO: pareou pelo QR com a câmera (02:17) e o bot Desenvolvedor (Computador, gpt-6-luna) respondeu pelo PC, inclusive consultando as pendências pelo túnel. Dois problemas relatados:

- **Teclado escondia a folha do bot** (criar/editar, ao tocar em nome ou função; também no emulador): o app desenha de ponta a ponta e a janela não encolhe com o teclado, e o `KeyboardAvoidingView` com `height` dentro do Modal zerava a folha. Agora a folha reserva a altura do teclado embaixo e rola até o campo em que se digita.
- **O bot não sabia que estava no computador**: pediram "cria um .txt na minha home" e ele anexou o arquivo dizendo "toque em Salvar para colocá-lo na sua pasta Home". Cada turno no computador agora leva a orientação de que roda no computador "nome", que ainda não acessa arquivos, terminal nem programas dele e que nunca deve dizer que salvou algo numa pasta do PC (Claude `--append-system-prompt`, Codex `developer_instructions`). Mexer nos arquivos do PC chega na v40 (plano reordenado: v39 é o app no PC).

122 testes. No emulador: folha continua visível com o teclado, nome e função aparecem enquanto se digita; com um nó de teste, "cria testemybot.txt na minha home do computador" → "Não consigo acessar a pasta home do seu computador. Posso criar o arquivo aqui na conversa…". Serviço `mybots-pc` do PC reiniciado com a orientação nova. APK `dist/apk/mybots-v38.apk`, versionCode 38, 0.19.1, ARM64, certificado `fac61745…033b9c`, SHA-256 `82bf9032562f29a1e17365f3f6ac4f80d99946b7554ad981e5fe0e4b83d03ac3`. Release v38.

## 21/10/2026 — v39 (0.20.0): o MyBots no computador (janela) e os poderes do PC

Pedido: fazer o app no PC junto com os poderes do PC (o bot criar arquivos e rodar coisas no computador).

**Poderes do PC** (permissão nova **Mexer no computador**, `computer`):
- Pasta própria por bot em `~/MyBots/<Nome>` (`workspaces.json` guarda o caminho; nome repetido vira "Nome 2").
- Claude Code no computador com `--tools Bash,Read,Write,Edit,Glob,Grep` e `--permission-mode acceptEdits` (edições na pasta passam direto); o resto vai à ferramenta de permissão do MyBots (`computerPermission` em `supervisor/tools.mjs`), decidida no celular: Total roda; Médio pede com "Sempre permitir" por tipo (`computer/shell`, `computer/write`, `computer/read`); comandos de risco (sudo, systemctl, rm em / ou ~, git push, curl|sh…) sempre pedem, sem "Sempre"; senhas e chaves (~/.ssh, ~/.gnupg, ~/.mybots-pc, credenciais do Claude/Codex, chaveiros) sempre recusados; Pouco acesso fecha o computador. Limites do pedido de permissão subiram (arquivo inteiro vem no pedido).
- Codex no computador com `workspace-write` (e o terminal dele ligado: `shell_tool`, `unified_exec`, `shell_snapshot`), preso à pasta.
- A orientação de cada turno diz onde o bot está, a pasta dele e o que precisa de aprovação.

**Janela no computador** (`desktop/`, Tauri 2, ~5,9 MB):
- A interface é o próprio app (react-native-web, `pc/ui`) servida pelo nó em `127.0.0.1:3232` (`pc/ui.mjs`), com token novo a cada início só dentro da página, `Host` e `Origin` conferidos. Cada pedido vai ao celular pelo link, que responde só `DESKTOP_METHODS`; os eventos do supervisor voltam ao vivo. Arquivos dos bots: Abrir/Salvar em `~/Downloads`. Enter envia, Shift+Enter quebra linha. Coluna centralizada de até 820 px.
- No PC ficam de fora: anexar, ditado, navegador ao vivo do bot, senhas, backup, e-mail por senha de app, apps MCP próprios e o pareamento.
- Bandeja (libayatana), fechar esconde, instância única, `WEBKIT_DISABLE_DMABUF_RENDERER=1` (NVIDIA). `scripts/build-desktop.sh` gera tudo e instala em `~/.local/bin`, no menu de apps e em `~/.config/autostart` (abre escondido na bandeja).

124 testes (novos: permissões do computador ponta a ponta com nó real — Total, risco, Médio com "Sempre", senha recusada, Pouco acesso; janela — página só em localhost, Host e Origin, métodos fora da lista recusados, eventos, arquivo em Downloads). No emulador com nó de teste e IAs reais deste PC: Claude Sonnet criou e rodou `ola.py` em `~/MyBots/Programador`; no Médio, `python3 ola.py | tee …/fora.txt` virou cartão "Rodar um comando no computador" e rodou ao permitir; Codex gpt-6-luna criou e rodou `soma.py` (saída 5). Achado e corrigido no teste: o Codex tinha o terminal desligado; o aviso "Instale o Claude Code no Termux" aparecia em bot do computador. Janela: aberta no Hyprland (NVIDIA) com os dados do celular do emulador, conversa aberta e mensagem enviada pela janela respondida pelo Codex do PC. App instalado neste PC (serviço `mybots-pc` reiniciado com o código novo). **Não testado**: a bandeja da waybar (só o aviso da libayatana), a janela com o celular real (precisa da v39 nele). APK `dist/apk/mybots-v39.apk`, versionCode 39, 0.20.0, ARM64, certificado `fac61745…033b9c`, SHA-256 `7649df4f814dd1d3a152251379e379549d25aaeb350a2d3932288a957b132ba3`. Release v39.

## 21/10/2026 — Janela do PC com layout próprio (sem versão nova do APK)

Pedido: a janela não deve ser o celular esticado; quer algo como WhatsApp/Slack, com os bots à esquerda e a conversa no meio, sem perder o resto de vista.

- Com a janela a partir de 900 px: **barra lateral** (marca, novo bot, ajustes, busca, salas e bots com presença, prévia, hora e "trabalhando/esperando/dormindo", rodapé com o celular conectado e a Atividade), **conversa no meio** (bot ou sala, sem botão de voltar) ou boas-vindas com o resumo do dia; a partir de 1280 px, painel **Hoje** à direita (decisões, pendências com concluir, próximas rotinas e o que os bots fizeram, sem o "Resposta concluída" de cada passo).
- Perfil, Ajustes, Atividade e as outras folhas abrem como janelas centralizadas, sem a alça do celular. Sem o espaço da barra de status no topo.
- O celular não muda (conferido no emulador: sala e conversa com Voltar). 124 testes. Conferido no Chrome em 1440×900 e 1100×800 com o celular do emulador. A interface nova já é servida pelo `mybots-pc` deste PC (`pc/ui` gerado de novo).

## 21/10/2026 — v40 (0.21.0): o que o bot vê no computador

Relato: o Desenvolvedor (Codex) disse que só acessava a pasta dele e /tmp. No teste: o Codex **lia o disco inteiro** (inclusive listava `~/.ssh`) e só gravava na pasta; e respondia sem tentar, por causa do "somente as ferramentas mybots-tools" do texto base. Decisão com o usuário (tabela em `docs/computador.md`): ver e ler livre na pasta dele e nas liberadas; fora delas, Total livre e Médio pede (ler pode virar "Sempre"); senhas e chaves nunca.

- **Pastas no computador** (perfil → Acesso, campo `folders` do bot, até 10, validadas no celular: nunca `~`, `/` ou pastas de chaves). No PC viram `--add-dir` (Claude) e `sandbox_workspace_write.writable_roots` (Codex); `~` é resolvido no computador e pastas inexistentes são ignoradas. Acesso total: a pasta pessoal inteira.
- **Bubblewrap em toda resposta no computador** (`sandboxFor` em `pc/server.mjs`, opção `wrap` dos runners): `~/.ssh`, `~/.gnupg`, `~/.mybots-pc`, `~/.password-store`, `~/.aws`, `~/.kube`, `~/.docker`, chaveiros, `~/.config/gh`, `~/.config/rclone` e o login da outra IA ficam vazios. Conferido que o sandbox do Codex funciona dentro dele.
- **Orientação**: diz as pastas livres, o que precisa de aprovação, que ali ele tem terminal e arquivos além do mybots-tools ("vale por cima de somente…") e que deve tentar antes de dizer que não consegue.

126 testes (novos: pastas e isolamento nos argumentos do Claude e do Codex; pastas recusadas no celular). Real no emulador + nó de teste: Codex gpt-6-luna Médio com pasta liberada → `~/.ssh` com 0 arquivos, gravou na liberada, "somente leitura" fora; Claude Sonnet Médio → criou na liberada sem pedir, ler `~/.bashrc` virou cartão "Ler um arquivo fora da pasta do bot" e leu após permitir, e descreveu o acesso certo. Serviço `mybots-pc` reiniciado e `pc/ui` gerado de novo neste PC. APK `dist/apk/mybots-v40.apk`, versionCode 40, 0.21.0, ARM64, certificado `fac61745…033b9c`, SHA-256 `5e0061ecd3841252fe887f27e3c9f76fde2ca123e8122c34227f2f893a6e5f25`. Release v40.

## 21/10/2026 — Correções da janela do PC (sem APK novo)

Relato após a v40: a janela mostrava "Atenção · Acesso negado" e uma mensagem mandada pelo celular só apareceu nela depois de fechar e abrir de novo.

- **Causa**: o token da janela era novo a cada início do nó; ao reiniciar o `mybots-pc` (atualização), a página aberta tentava reconectar com o token antigo, era recusada e ficava sem os eventos. Agora o token fica em `~/.mybots-pc/ui-token` (600) e sobrevive aos reinícios; se mesmo assim for recusado, a página se recarrega sozinha. Texto da desconexão no PC: "O MyBots do computador reiniciou. Reconectando…".
- **Pastas digitadas com outra caixa** (`~/vscodeprojects` para `~/vscodeProjects`): o nó acha a pasta mesmo assim.
- Conferido: o Desenvolvedor está em **Acesso total**, por isso disse que lê e salva em toda a pasta pessoal (como combinado); `.aws` e as outras pastas de chaves aparecem vazias para ele pelo bubblewrap.

Teste da janela ampliado (mensagem mandada no celular chega ao vivo; token igual depois de reiniciar). 126 testes. Serviço reiniciado duas vezes neste PC com o mesmo token e o celular reconectando.

## 21/10/2026 — QR de pareamento na janela do PC (sem APK novo)

Pedido: gerar o QR pela janela do MyBots no PC, em vez do terminal. `desktop.pair` (método local da janela, em `pc/ui.mjs`) cria o código de uso único e devolve o QR em SVG (biblioteca `qrcode` do nó); `desktop.status` diz quando foi o último pareamento. Na janela: **Ajustes → Celular → Mostrar QR**, e na tela inicial enquanto o celular estiver fora de alcance sem dados; o QR some quando o celular pareia (e a janela carrega os bots sozinha). Subtítulo dos Ajustes: "neste computador". Conferido: QR do print da janela decodificado (jsQR) é o link certo, e o emulador pareou com esse link; teste da janela ampliado. 126 testes. Aplicado neste PC (`pc/ui` e `mybots-pc` reiniciado; o celular reconectou com o mesmo token).

## 21/10/2026 — v41 (0.22.0): respostas longas e falas durante o trabalho

Relato: na sala "Projeto vagas", o Programador (Codex, só do computador) falhou com "O Codex demorou mais que o esperado"; e o pedido de que os bots fossem contando o que fazem, como uma conversa, em vez de 20 minutos calados.

- **Causa do erro**: limite fixo de 3 minutos por resposta (10 nos raciocínios máximos), igual no Codex e no Claude, no celular e no computador. Não tinha relação com o celular fora do app nem com o bot ser do computador. Agora o limite é por **inatividade**: a resposta só é interrompida depois de 10 minutos sem nenhum evento da IA, até 2 horas no total; a mensagem diz para pedir para continuar.
- **Falas durante o trabalho** (`progressTracker` em `lib/codex-runner.cjs`): o que a IA escreve antes de usar uma ferramenta ou de escrever outra coisa vira uma mensagem na hora (`progress: true`, na conversa ou na sala, até 30 por resposta); a última fala é a resposta. Codex: `agent_message`; Claude: blocos de texto do `assistant` antes de `tool_use`. Pelo computador, o nó manda `progress` pelo link.
- **Passo atual** sob "Pensando" (conversa e sala): "Rodando python3 -m unittest…", "Editando primos.py", "Usando task_list_items" (`task.step`, só em memória).
- Orientação nova em todos os bots: em tarefas com vários passos, contar em frases curtas o que vai fazer e o que descobriu.

129 testes (novos em `tests/progress.test.mjs`: falas e resposta final; IA muda é interrompida e IA que dá sinal não; falas e passo na conversa e na sala). Real no emulador + nó de teste: Codex gpt-6-luna criou `primos.py` e o teste com 4 falas e o passo mudando ao vivo; Claude Sonnet contou "Etapa 1…", "Etapa 2…" antes do resumo. Serviço `mybots-pc` e `pc/ui` atualizados neste PC. APK `dist/apk/mybots-v41.apk`, versionCode 41, 0.22.0, ARM64, certificado `fac61745…033b9c`, SHA-256 `d9619de18f108d957cda29f2077b308b4d7437694d3b556e2c3736adf69b17dc`. Release v41.

## 21/10/2026 — v42 (0.23.0): habilidades (bots criados com ajuda do PC que rodam sozinhos no celular)

- **`skill_propose`**: o bot (em geral o do computador) manda um módulo JavaScript com `run(input, kit)`, nome, descrição, sites, exemplo de entrada, e opcionalmente `new_bot` e `daily_at`. Sempre vira cartão "Instalar uma habilidade no celular" (sem "Sempre permitir", mesmo no Acesso total) com sites, destino, rotina e tamanho. Aprovada: instala (banco versão 7, tabela `skills`; arquivos em `~/.mybots/skills/<id>/`), cria o bot novo no celular se pedido, cria a rotina diária e roda um teste no celular, devolvendo o resultado ao bot que propôs. Mesmo nome = nova versão.
- **Isolamento** (`supervisor/skill-host.mjs`, Node 24 do Termux): `--permission` (lê só a pasta, grava só `data/`, sem processos/workers/addons), imports de rede e processos recusados por `registerHooks`, `fetch` só nos sites declarados (redirecionamentos conferidos), tempo limite.
- **Rotina sem IA**: roda o programa direto; resultado na conversa (resumo e lista "**vaga** — empresa · cidade · abrir", até 15) e planilha `.xlsx` com tudo, e notificação. `skill_run`/`skill_list` para o bot usar numa conversa. Perfil → Rotinas → Habilidades (Rodar agora, Remover). Backup inclui habilidades.
- **Internet nos comandos do Codex no PC** (`sandbox_workspace_write.network_access`), para testar programas que usam a internet; chaves continuam escondidas pelo bubblewrap.
- Na janela do PC, as confirmações (apagar bot/sala, remover habilidade) viram uma janelinha do próprio app (o `Alert` não existe na web).

132 testes (novos em `tests/skills.test.mjs`: validação da proposta; cartão mesmo no Acesso total, bot novo, rotina sem IA, mensagem, planilha, notificação sem nenhuma tarefa de IA, `skill_run` só do dono, backup, remover leva a rotina; isolamento: `/etc/passwd`, `child_process`, `net`, site não declarado, tempo limite, promessa esquecida, gravação em `data/`). Real: Codex gpt-6-luna no PC, com falas ao vivo, descobriu que a API da Gupy pede login, usou a busca pública do portal, testou com node (19 vagas) e propôs; aprovado, o emulador (Node 24, isolamento ativo) criou o bot Vagas, rodou o teste (19 vagas) e a rotina entregou a lista e a planilha. Serviço `mybots-pc` e `pc/ui` atualizados neste PC. APK `dist/apk/mybots-v42.apk`, versionCode 42, 0.23.0, ARM64, certificado `fac61745…033b9c`, SHA-256 `7d36b2cbbbc56ed75f4edd1726dcfa16239873904e9607da9a8b1952337df8c6`. Release v42.

## 21/10/2026 — v43 (0.23.1): o bot vê as páginas de PDF com figuras e fórmulas

Relato: o Maniaco (Claude Haiku, celular) baixou do SIGAA as tarefas de Estabilidade (LCSD T5) e Diagramas de Blocos (CSD T6) e gerou os PDFs com o nome do Augusto, mas deixou as resoluções "parciais": as frações das funções de transferência vieram quebradas no texto e os diagramas eram só figuras.

- **Causa**: a leitura de PDF só mandava as páginas como imagem quando a página não tinha texto nenhum (escaneada); páginas com texto e figuras chegavam só como texto extraído.
- **Correção**: `attachment_read` ganhou `as_image` (as páginas como imagem, 4 por vez, pelo PdfRenderer do celular, `images: 'all'`). Toda leitura de PDF sem `as_image` agora diz para ler de novo com `as_image true` se houver figuras, diagramas, gráficos, fórmulas, frações ou texto quebrado; a descrição da ferramenta pede o mesmo em vez de dizer que não consegue.

133 testes (novo: PDF com texto traz a dica; `as_image` devolve 4 páginas como imagem a partir da pedida; valor inválido recusado). No emulador: PDF gerado com um diagrama de blocos só desenhado (1/(s+2), 5/s, realimentação 2) → bot do celular (gpt-6-luna) leu o texto, leu de novo como imagem e respondeu T(s) = 5/(s² + 2s + 10), certo. APK `dist/apk/mybots-v43.apk`, versionCode 43, 0.23.1, ARM64, certificado `fac61745…033b9c`, SHA-256 `432b25dffa1e87c0606e010b61f2801420009cfccea6af2412133dce8a66f084`. Release v43.


## 21/10/2026 — v44 (0.24.0): controle do desktop e Chrome de cada bot

- **Controlar a tela do computador** (`desktop`): permissão nova, explícita por bot, desligada até no Total e nunca disponível no Pouco acesso nem em respostas pelo celular. Ferramentas MCP `desktop_screenshot` (grim, imagem), `desktop_windows/focus/launch` (hyprctl) e `desktop_click/type/key` (ydotool). No Médio, ações pedem cartão decidido no celular, com Sempre permitir por tipo; no Total, executam depois de a permissão própria ser ligada. Cancelar/revogar enquanto o cartão está aberto impede a ação.
- **Foco no Hyprland**: seguindo o aviso da pessoa, `desktop_focus` também leva o ponteiro ao centro da janela e reafirma o foco, inclusive quando está em outro monitor. Texto com acentos/símbolos usa clipboard temporário e colagem por ydotool, restaurando o anterior; formatos ricos que não consegue preservar são recusados. Confirmado texto “Olá, ação!” (o ydotool puro descartava os acentos).
- **Aviso e pânico**: notificação crítica persistente do swaync enquanto o bot controla desktop/Chrome (se o aviso falhar, não executa). `node pc/node.mjs panic` usa socket Unix privado, cancela respostas e mata os navegadores sem depender do celular. A pessoa confirmou antes da edição de `~/.config/hypr/hyprland.conf`: `bind = SUPER SHIFT, Escape, exec, /usr/bin/node /home/augusto/vscodeProjects/mybots/pc/node.mjs panic`. Conferida no registro de binds do Hyprland. A pessoa instalou ydotool e carregou uinput; o serviço do usuário ydotool foi ativado sem sudo (ACL do dispositivo permite este usuário).
- **Chrome real**: Playwright-core fixado, `/usr/bin/google-chrome-stable`, processo e perfil por bot em `~/.mybots-pc/browsers/<id>`. As mesmas ferramentas browser_* do celular são executadas no PC quando a resposta vem dele, com política/aprovação no celular. Perfis isolam e persistem cookies. Upload só dos anexos daquele bot, sempre aprovado. O painel do celular informa que a página está no PC; Assumir bloqueia novas ações e Devolver retoma também quando só a IA do PC está logada.
- **Senhas só no cofre do Android**: browser_login pede uma cifra RSA-OAEP SHA-256/AES-256-GCM presa a desafio, site/bot autorizado e URL exata. Chave privada temporária só no processo do navegador, uso único, até 60 s. Supervisor/nó só encaminham cifra; o modelo recebe só o resultado. Gerenciador de senhas do Chrome desligado; campos de senha recusados em browser_type, omitidos em leituras e cobertos em capturas; senhas preenchidas também são filtradas dos resultados.
- **Isolamento**: bubblewrap obrigatório, MYBOTS_PC_HOME escondido mesmo quando personalizado, namespace de processos e /proc próprios, /dev mínimo e sockets de desktop ocultos. Ferramentas nativas do modelo não acessam diretamente os controles nem o processo/perfil que preenche senhas. Orientação por turno atualizada no Codex e Claude com ferramentas, limites, aprovações, mouse/foco e senhas.

**140 testes passando** (7 novos em tests/desktop.test.mjs: permissão independente/níveis/lugar, cartões/sempre/negar/revogar, túnel, indicador/pânico, browser com decisão no celular, argv/foco/clipboard/teclas soltas, isolamento real bubblewrap, cifra/uso único/URL/desafio e Chrome real com cookies isolados/persistentes, campo de senha bloqueado, imagem e texto com acentos).

**Real no emulador, nó separado** (`MYBOTS_PC_HOME=/tmp/mybots-v44-node`, portas 3231/3233, sem usar o serviço mybots-pc real): Codex gpt-6-luna listou 5 janelas, viu screenshot, abriu app via hyprctl, focou/clicou/digitou TESTE V44 numa janela zenity (texto conferido no resultado da janela), abriu example.com no Chrome e leu “Example Domain”; cartão do Médio com Sempre permitir conferido e aprovado; pânico durante browser_wait interrompeu a resposta em 395 ms. Login fictício do teste anterior no the-internet.herokuapp.com foi preenchido pelo cofre Android no Chrome do PC e entrou na Secure Area, sem senha no histórico. Codex e Claude Haiku reais responderam com o bubblewrap reforçado. Interface pc/ui regenerada.

**Limites conferidos**: só havia um monitor fisicamente ativo neste teste; coordenadas de segundo monitor têm teste automatizado. Downloads automáticos do Chrome ainda ficam bloqueados (upload de anexo aprovado funciona). Acesso ao mesmo usuário Linux e outros serviços locais não equivale a isolamento de uma conta separada.

APK `dist/apk/mybots-v44.apk`, versionCode 44, 0.24.0, ARM64, build offline, certificado `fac61745…033b9c`, SHA-256 `0b7ef844ef18be84c4ebc3daec84e86389f4e510f1aa9b97e49090f3baebc8e8`. Release v44 com APK e .sha256 para atualização pelo app.


## 21/10/2026 — v45 (0.25.0): Claude in Chrome oficial

Pedido da pessoa: integrar o navegador oficial do Claude, mantendo Playwright para modelos Codex. A pessoa escolheu usar o Chrome principal e instalou/conectou a extensão oficial.

- **Claude no PC**: `--chrome`, ferramentas oficiais `mcp__claude-in-chrome__*`, Chrome principal e logins compartilhados entre os bots Claude. No celular, navegador do app; Codex no PC mantém Playwright, perfis por bot e login cifrado do cofre Android. Não há fallback silencioso para Playwright no Claude.
- **Decisão no celular**: hook oficial `PreToolUse` autenticado pelo token da resposta e encaminhado pelo túnel, inclusive para leituras e ferramentas já autorizadas no CLI. Confere execução ativa, aparelho, provedor, permissão Navegador e argumentos; IDs não são reutilizados. Médio pede aprovação lembrável para ações; Total permite ações individuais; uploads e lotes sempre pedem aprovação. Pouco acesso bloqueia. Apps da conta não concedem acesso ao Chrome.
- **Falhas e controle**: `onFailure: "block"` impede execução em recusa, desconexão ou falha do hook; exige Claude Code 2.1.295+. Mesmo aviso visível, dono único de controle e pânico local; o Chrome principal permanece aberto ao interromper. Assumir bloqueia novas chamadas ao Chrome compartilhado até devolver. Ações já enviadas à extensão não são desfeitas.
- **Interface e orientação**: painel “Chrome principal · Claude”, login manual nesse Chrome e `browser_ask_user` para ajuda; as ferramentas browser_* do Playwright ficam ocultas/bloqueadas para Claude no PC. Sessões antigas do Claude no PC são renovadas uma vez, preservando histórico, inclusive em salas. O perfil pessoal do Chrome fica vazio no bubblewrap, impedindo leitura direta dos arquivos de cookies/senhas pelo modelo.

**145 testes passando** (5 novos): políticas, cartões/Sempre permitir, recusa/revogação, Assumir, uploads, capacidade encerrada, indicador/pânico, renovação de sessão e CLI Claude real com API/MCP simulados. Este último confirma que uma ferramenta pré-autorizada não executa quando o celular recusa ou o hook fica inacessível.

**Teste real no PC, nó isolado** (`MYBOTS_PC_HOME=/tmp/mybots-v45-node`, portas 3231/3233, página fictícia local em 3235, sem usar o serviço mybots-pc): Claude Haiku criou aba própria, leu a página, preencheu “Olá, Chrome oficial v45!”, enviou o formulário e conferiu o resultado, capturou screenshot oficial e fechou só a aba de teste. Chamadas oficiais autorizadas pelo supervisor e aviso do desktop ativos. Interface pc/ui regenerada.

**Emulador**: validação final do APK/painel e regressão real Codex nesta versão ficaram pendentes; a pessoa pediu publicação imediata porque sairia e o PC ficaria sem internet. O emulador foi iniciado, mas a instalação/teste não foi concluída. Regressão automatizada do Codex/Playwright passou na suíte completa.

APK `dist/apk/mybots-v45.apk`, versionCode 45, 0.25.0, somente ARM64, build offline. Certificado SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK `6b92e8235c42d8a660ab83a498829f0b118e8b5a3a25033f154faac4d9be05c8`. Release v45 com APK e .sha256 para atualização pelo app.


## 21/10/2026 — v46 (0.26.0): Chrome de cada bot dentro do MyBots, senhas por CSV e novo campo de mensagem

Pedido da pessoa: o navegador real do PC dentro do app, como nos outros apps de bots (OpenBot, OpenMausBot), um Chrome por bot; tentar a conta Google em cada Chrome; importar o CSV de senhas; e corrigir o campo de mensagem (layout como o do Claude, ditado que não para na pausa, ditado nas salas e no PC).

- **Google por bot (testado, não funciona)**: com Chrome 155, Playwright, Chrome comum aberto pelo MyBots e conectado depois por depuração remota, e sem janela: todos recusados pelo Google (“This browser or app may not be secure”, `navigator.webdriver` verdadeiro). O OpenMausBot só passa usando o Chrome da pessoa iniciado por ela. Sem disfarce de automação.
- **Chrome do bot dentro do app**: o Chrome de cada bot no PC roda sem janela; screencast JPEG (~8 qps, só quando muda) vai pelo nó → link → supervisor só para as conexões que olham aquele bot; a janela do PC recebe direto do nó. Assumir permite toque (clique), arrastar (rolar), texto (com modo escondido para senhas/códigos), teclas, voltar, recarregar e endereço. O nó recusa entradas sem Assumir pelo estado de controle que o celular envia.
- **Claude no PC**: usa o Chrome próprio do bot por padrão; Claude in Chrome (Chrome principal) virou opção por bot em Acesso → Navegador no computador.
- **Senhas por CSV**: Ajustes → Senhas → Importar CSV (Chrome, Firefox, Bitwarden, 1Password); lido e gravado no código nativo, sem passar pelo JavaScript/supervisor/IA; oferece apagar o arquivo exportado.
- **Campo de mensagem**: caixa no formato do Claude (texto em cima; +, microfone e enviar embaixo) na conversa e nas salas. Ditado do Android continua ouvindo nas pausas até tocar em ✓ (reinicia o reconhecedor a cada frase e junta o texto). No PC, ditado gravado e transcrito localmente com o faster-whisper que já estava no computador (venv do projeto de entrevista, modelo medium em CPU int8; a GPU não carrega por faltar libcublas 12), ou whisper.cpp.

**151 testes passando** (7 novos): repasse da tela ao vivo e recusa sem Assumir (app e janela do PC), Chrome real sem janela (quadros, rolagem, teclas, texto, bloqueio de endereço local), IPC do processo do Chrome, opção do Chrome principal, ditado no PC com gravador e whisper simulados (whisper.cpp e faster-whisper). Caminho real com faster-whisper conferido: modelo carregado durante a gravação, transcrição em ~0,1 s depois de parar (áudio de teste sem fala; não havia sintetizador de voz para um teste falado).

**Emulador (APK x86_64 v46, nó de teste isolado nas portas 3231/3233)**: bot Codex no PC abriu a Wikipédia pelo Chrome sem janela; a página apareceu ao vivo no app; Assumir, toque em link, arrastar para rolar e endereço digitado funcionaram; devolvido ao bot. CSV com vírgula/aspas e nota em várias linhas: 2 importadas, 2 ignoradas (app Android, sem senha), arquivo apagado. Composer novo na conversa e na sala; ditado seguiu ouvindo após 26 s de silêncio. Janela do PC (interface web nova servida pelo nó de teste) mostrou o painel do Chrome e o composer; ditado avisa que falta o whisper.cpp. O serviço `mybots-pc` real não foi reiniciado (o celular ainda está na v45).


APK `dist/apk/mybots-v46.apk`, versionCode 46, 0.26.0, somente ARM64, build offline. Certificado SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK `9563cff9fe2b200427e647e60cfe3af69e0fb75a353f5079a7398352cf8d80da`. Release v46 com APK e .sha256 para atualização pelo app. Ditado do PC configurado com o Python do faster-whisper em `~/.mybots-pc/whisper/python`; interface do PC regenerada e serviço `mybots-pc` reiniciado.


## 21/10/2026 — v47 (0.27.0): ferramentas completas de navegação

- **Novas ferramentas**: `browser_act` (cliques, hover, rolagem, teclas e arraste por coordenadas), `browser_tabs` (até cinco abas no PC, inclusive popups) e `browser_find` (busca por descrição com pontuação local, sem IA). Compartilham a permissão Navegador e ficam ocultas em Pouco acesso.
- **Leitura e captura**: ids estáveis entre leituras, caixas e rolagem, iframes da mesma origem, capturas JPEG com tamanho e marcação numerada removida no `finally`. Busca e leitura usam o mesmo código no Chrome e na WebView (conferido por teste). Campos de senha não retornam valores, inclusive na inspeção nativa; capturas mascaram senhas. `browser_wait` aceita trecho da URL.
- **Abas e tela ao vivo**: popups preservados, sexto recusado, troca refaz o screencast. Painel mostra faixa de abas com títulos; tocar para trocar exige Assumir, conferido também no nó. Arraste, clique direito e abas são exclusivos do PC; links que exigem nova aba dão mensagem explícita na WebView. Hover na WebView combina eventos da página com movimento de mouse nativo para menus CSS.
- **Aprovação**: envio por ponto, Enter em formulário, arraste e teclas de edição usam `browser/write` no Médio, com Sempre permitir; Total passa, upload continua sempre pedindo. Alvo conferido antes da ação e novamente após aprovação; mudança de tipo/rótulo/URL recusa a execução. Assumir bloqueia as ferramentas. Instruções Codex/Claude atualizadas e `PROMPT_VERSION=3` renova sessões uma vez.

**155 testes passando**, incluindo Chrome real: argumentos inválidos, permissões/aprovações/Sempre permitir, Pouco acesso, Assumir, hover CSS, rolagem com carregamento, popup e troca de aba, arraste, busca, iframe, captura numerada sem resíduos e quadros da nova aba. Scripts nativos conferidos contra os do PC; regressões para popup sem suporte e inspeção de senha. Dois testes antigos de transmissão foram ajustados para aceitar quadros adicionais e aguardar a remoção do perfil temporário após encerrar o Chrome.

**Emulador x86_64 + nó isolado** (3231/3233, interface exportada em `/tmp`, sem reiniciar o serviço real), Codex real **gpt-6-luna**: hovers → `user2`; infinite_scroll → cinco parágrafos, primeira palavra do quinto `Vel` nesta execução; windows → título `New Window`; drag_and_drop → cartão no Médio e ordem B/A conferida na tela ao vivo. Faixa de duas abas conferida visualmente, troca por toque após Assumir. Bot no celular: hover → `user2`; popup e `browser_tabs` recusados com explicação de que abas só existem quando responde pelo computador.

APK `dist/apk/mybots-v47.apk`, versionCode 47, 0.27.0, somente ARM64, build offline. Certificado SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK `ca4cf58188a22fb7e4ee25a3cc5f77d8064fc80dd23def55b98f4934c67a7677`. Release v47 com APK e `.sha256` para atualização pelo app. Depois de a pessoa confirmar a atualização do celular para a v47, a interface do PC foi regenerada e a janela compilada/instalada com `scripts/build-desktop.sh`. O serviço real `mybots-pc` foi reiniciado e conferido como `active/running` em 21/10/2026 às 11h44 (Brasília), concluindo a atualização dos dois lados.


## 21/10/2026 — v48 (0.28.0): Meu Chrome

- **Três modos por bot**: Chrome próprio (padrão), Meu Chrome (Codex/Claude com os logins da pessoa) e Claude in Chrome (extensão oficial, só Claude). `browserMode` substitui a escolha antiga; `mainChrome: true` migra para `claude` na leitura. Perfil, backup, seleção, marca de sessão de conversas/salas, executor e orientação dos modelos atualizados. `PROMPT_VERSION=4` renova sessões antigas uma vez.
- **Conexão pessoal**: nó lê o `DevToolsActivePort`, confere porta/caminho e conecta só ao loopback. Worker compartilhado de Meu Chrome, com abas e tela ao vivo separadas por bot (limite de cinco por bot). Só trabalha nas abas que criou. Usa `noDefaults`, mantém preferências e permissões do Chrome da pessoa e aplica a dimensão da captura só ao alvo do bot, sem redimensionar a janela pessoal. Ao parar, fecha só suas abas e desconecta, preservando o Chrome.
- **Política**: Navegador precisa estar liberado; Pouco acesso volta ao Chrome próprio. Médio usa aprovação própria `browser/mine/write` para ações, com Sempre permitir; leitura e troca de abas passam. Upload sempre pede. Assumir em um bot Meu Chrome bloqueia todos os bots do modo, conferido no supervisor e no nó. Indicador do desktop mantido. Cancelar login ou parar visualização não inicia uma nova conexão.
- **Interface**: opções de navegador no perfil, instruções para ativar a depuração e confirmar no Chrome, indicação Meu Chrome na tela ao vivo e troca de modo com renovação do painel. Chrome próprio mantém isolamento; Meu Chrome compartilha cookies/logins entre bots. Popups são abertos em abas com URL conferida; sites que dependem da referência JavaScript da janela de origem podem exigir ajuda da pessoa.

**159 testes passando**. Chrome real separado: duas abas de bots no mesmo worker, URLs e quadros separados, login simulado compartilhado por cookie, aba pessoal preservada, tamanho pessoal inalterado, rota de bloqueio local restrita ao bot, popups, encerramento de um bot preservando o outro e desconexão sem fechar o Chrome. Migração de perfil, modos inválidos, sessão renovada, validação do endpoint, política Médio/Total/Pouco, chave própria/Sempre permitir e Assumir compartilhado. Regressões do Chrome próprio, Claude in Chrome, cofre cifrado e bootstrap do supervisor continuam passando.

**Emulador x86_64 + nó isolado 3231/3233**, com Chrome separado de teste e Codex real **gpt-6-luna**: Meu Chrome abriu `example.com` (Example Domain), abriu outra aba e o popup da página windows (New Window). Aba pessoal sintética permaneceu em `about:blank`, com o mesmo título/conteúdo e Chrome ativo. Perfil/Acesso e opção Meu Chrome conferidos visualmente. Interface web exportada para pasta temporária; serviço real não reiniciado.

**Aceite da conta Google pessoal pendente**: depende de a pessoa ligar `chrome://inspect/#remote-debugging` e confirmar a conexão. Não foi alegado login Google validado no perfil real. A pessoa confirmou o celular na v48 e determinou que, a partir desta entrega, o PC deve ser atualizado sempre após cada Release, sem aguardar nova confirmação do celular.

Encerramento de popup com requisição propositalmente pendente conferido: fecha pelo alvo de depuração da aba do bot, sem depender do carregamento e sem fechar o Chrome.

APK `dist/apk/mybots-v48.apk`, versionCode 48, 0.28.0, somente ARM64, build offline. Certificado SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK `bf3fc8dee565af81885e600889dfe2954e1308e15a62fa7e606732cff70dbab0`. Release v48 com APK e `.sha256` para atualização pelo app.

**Atualização do PC concluída em 21/10/2026 às 13h40 (Brasília)**: após confirmação do celular na v48, `scripts/build-desktop.sh` regenerou a interface e compilou/instalou a janela; binário instalado conferido com o compilado e serviço `mybots-pc` reiniciado como `active/running`. A verificação local retornou `ok: true`, mas ainda sem celular conectado. Regra permanente da pessoa registrada nos dois planos: atualizar sempre o PC após cada Release, sem aguardar nova confirmação do celular.


## 21/10/2026 — v49 (0.29.0): o celular acha o computador sozinho

- **Descoberta local**: novo `pc/discovery.mjs` escuta UDP 3234 (ou `MYBOTS_PC_DISCOVERY_PORT`) e responde por unicast a perguntas do próprio identificador, vindas de endereços privados. Sem segredos; pacotes limitados a 512 bytes, JSON inválido ignorado, limite por remetente de dois segundos e memória limitada. O socket fecha com o nó; falha na descoberta não impede o serviço de funcionar.
- **Reconexão**: novo `supervisor/discovery.mjs`, incluído no pacote Android, procura por broadcast global e das interfaces. Depois de falhar nos endereços salvos, o link tenta os encontrados imediatamente, com timeout de dois segundos e intervalo mínimo de 15 segundos entre buscas. Ao voltar ao primeiro plano offline, procura antes de tentar os endereços antigos. Certificado fixado e identidade continuam obrigatórios; respostas falsas não alteram o pareamento nem bloqueiam outra resposta correta. Endereços verificados e porta correta são salvos sem perder os anteriores. Encerramento cancela a descoberta; tentativas antigas não sobrescrevem a conexão nova.
- **Interface**: mensagem de alcance explica busca local e Tailscale; após dois minutos sem celular, o PC mostra aviso de mudança de rede e acesso a Mostrar QR. Ajustes nos dois lados indicam presença de endereço Tailscale e oferecem o link de instalação. No celular a indicação é a da última conexão; no PC é consultada localmente. Nenhuma instalação/configuração de VPN é feita automaticamente.

**163 testes passando** (quatro novos em `tests/link.test.mjs`): endereço antigo recuperado sem QR, porta e identidade preservadas, pergunta para outro identificador ignorada, remetente público recusado, pacote grande/JSON inválido ignorados, limite de respostas, cálculo do broadcast, resposta falsa recusada pelo certificado sem salvar endereços, resposta correta posterior aceita, erro de alcance claro, intervalo entre buscas e cancelamento no fechamento. Status do desktop confere tempo offline e Tailscale. Uma repetição teve EPIPE no teste existente de backup; a execução completa seguinte passou sem alterações nesse teste.

**Android/emulador**: APK x86_64 v49 instalado; supervisor da versão ativo. Pareamento com nó isolado 3231/3233 e Codex real **gpt-6-luna** respondeu “Conexão do PC v49 funcionando.” O módulo empacotado no Termux enviou broadcast sem erro de permissão e recebeu/validou resposta UDP unicast do nó isolado pela rede virtual (porta 3235). Interface do PC conferida com relógio adiantado só no navegador de teste: aviso após dois minutos, texto Tailscale e botão gerando QR. Nenhuma espera real de dois minutos. **Aceite de mudança de Wi-Fi no celular real pendente**, pois o NAT do emulador não representa o broadcast do Wi-Fi físico.

APK `dist/apk/mybots-v49.apk`, versionCode 49, 0.29.0, somente ARM64, build offline. Certificado SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK `994b3672ba3e0abb547e116ee851be65a5352e7989225d89c9276ee7ef87505a`.

Release pública [v49](https://github.com/AugustodoBRT/Mybots/releases/tag/v49) conferida com `mybots-v49.apk` e `.sha256`, incluindo hash do APK igual ao local. **PC atualizado nesta mesma entrega**, sem pedir nova confirmação: interface regenerada, janela compilada/instalada e binário instalado conferido com o compilado. Serviço real `mybots-pc` reiniciado em 21/10/2026 às 14h17 (Brasília), `active/running`. UDP 3234 ouvindo; pergunta por broadcast feita do próprio PC recebeu a resposta real com porta 3230 e endereço `192.168.1.106`. Isso confere o serviço na interface de rede, sem substituir o aceite no celular físico. Verificação local `ok: true`, celular ainda desconectado no momento da entrega. Nó temporário encerrado.


## 22/10/2026 — v50 (0.30.0): arquivos em salas, equipe de bots e apps do Codex

- **Arquivos em salas**: `room.send` aceita `attachments` (até 5 arquivos, 10 MB). O arquivo é guardado uma vez e aberto à sala (`room_files`, migração v8); cada bot que está na sala lê com `attachment_read`, inclusive quem entrar depois. Bot fora da sala não lê. O app ganhou o "+" e a bandeja de anexos nas salas (modo Só no celular, como na conversa privada).
- **Equipe de bots** (permissão nova "Equipe de bots", ligada por padrão; desligada em Pouco acesso até a pessoa ligar; o interruptor desligado vale até no Acesso total): `team_bots`, `team_rooms`, `team_create_bot`, `team_create_room`, `team_add_to_room`, `team_remove_from_room`, `team_leave_room`, `team_close_room`, `team_post`, `team_read_room`. Sem cartão de aprovação. Freios: bot criado nunca tem mais acesso que o criador; só mexe em sala em que está ou que criou; sala fica com 2 bots ou mais; até 5 bots e 3 salas por vez, 30 bots e 20 salas no total; encadeamento de chamadas por @ sobe de 3 para 6 rodadas. Entradas e saídas aparecem como avisos na sala.
- **Apps da conta no Codex**: bots Codex novos nasciam sem apps (a lista de escolha só existia para Claude). Perfil → Permissões ganhou o interruptor "Apps da sua conta do Codex". Conferido ao vivo com o Codex real: com `apps` ligado e as opções do MyBots, o Indeed busca vagas.

**167 testes passando** (novo `tests/team.test.mjs`). Interface das salas e do perfil não conferida no emulador antes da Release (verificada só por compilação do APK e pelos testes do supervisor).

APK `dist/apk/mybots-v50.apk`, versionCode 50, 0.30.0, somente ARM64, build offline. Certificado SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK `c3c63f026ea6289296323f89105c667de65c50b4f49a75c6541ca88897eb2826`.


## 22/10/2026 — v51 (0.30.1): bots diferentes respondem ao mesmo tempo

- **Fila**: antes rodava uma resposta por vez em cada dispositivo, e uma sala inteira esperava o bot ocupado. Agora bots diferentes respondem juntos (`LANE_LIMITS`: 3 no celular, 4 no computador). Um bot responde um turno por vez (privado e salas juntos); numa sala, só as respostas a uma mesma mensagem (mesma origem) mantêm a ordem, então falar com outro bot da sala enquanto um trabalha não entra na fila.
- **168 testes passando**: novo teste em `tests/rooms.test.mjs` (bot lento, outro da sala, privado dele e bot de fora); dois testes antigos de `tests/supervisor.test.mjs` ajustados (dois bots rodam juntos; a fila de um mesmo bot continua em ordem). Não conferido no emulador nem no celular real.

APK `dist/apk/mybots-v51.apk`, versionCode 51, 0.30.1, somente ARM64, build offline. Certificado SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK `5d4b44d47331166cef34b9b67f280dbba1403fc08fdf174f55f7dc602550a30b`.


## 22/10/2026 — v52 (0.31.0): um navegador por bot sem fila e modelo Google

- **Navegador sem fila**: no PC, o aviso "Outro bot está controlando o computador" valia para o navegador; agora só vale para tela e mouse (`pc/server.mjs`). O navegador de cada bot roda sozinho, e no Meu Chrome (worker compartilhado) cada bot tem a própria fila de comandos (`pc/browser-worker.mjs`). No celular, um fio só executava todos os comandos; agora há um fio por bot (`BotBrowser.kt`) e o limite de WebViews subiu de 4 para 6.
- **Modelo Google** (Novo bot → modelos): vive no computador, em Meu Chrome (logins do Chrome da pessoa), acesso Médio; instruções para trocar de conta, usar só as próprias abas e confirmar antes de enviar, compartilhar, apagar ou mudar configurações. Depende da depuração remota do Chrome (aceite da v48 ainda pendente).
- **169 testes passando** (novo em `tests/desktop.test.mjs`: falha sem a correção). Não conferido no emulador nem no celular real.

APK `dist/apk/mybots-v52.apk`, versionCode 52, 0.31.0, somente ARM64, build offline. Certificado SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK `fa7c1fff544d5046247a01a532f6830a98d350f55fc92d68ed04c084f17b9be3`.


## 22/10/2026 — v53 (0.31.1): bots chamados com @ trabalham ao mesmo tempo

- **Fila das salas**: na v51 os bots chamados por uma mesma mensagem (a pessoa com "@A e @B", ou um bot chamando dois na mesma resposta) esperavam um ao outro. Agora cada bot chamado com @ tem a própria origem e roda junto com os outros; só a mensagem para todos, sem @, continua em sequência (cada bot lê o que o anterior respondeu). Um bot continua respondendo um turno por vez.
- **170 testes passando** (novo em `tests/rooms.test.mjs`: Diretor chama dois bots e a pessoa chama dois, ambos rodam juntos). Não conferido no celular real.

APK `dist/apk/mybots-v53.apk`, versionCode 53, 0.31.1, somente ARM64, build offline. Certificado SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK `4109150720159d021bb028c93d944a15b32f789ff0b3fef68e661ddec4b2c63f`.


## 27/10/2026 — v54 (0.32.0): navegador sem piscar e tela ao vivo nativa

Somente a seção v54 do `PLANO-V54.md`. O trabalho anterior de rolagem da conversa já estava commitado (`41a7a20`) e foi preservado. Etapas iniciais em quatro commits, na ordem pedida: `076ad0e` (duas imagens), `af27471` (JPEG binário), `50a94c8` (view nativa e `/frames`) e `822148b` (qualidade adaptativa). Finalização da reserva com JPEGs repetidos em `3ccb570`; reabertura do Chrome com espectadores nativos conectados em `b9fe550`, com regressão coberta no teste de relay.

### Mudanças por arquivo

- `mobile/BotBrowserPanel.js`: reserva com duas imagens, promoção somente após decodificação, retenção do quadro mais recente e reutilização de JPEG já carregado; seleciona a view nativa quando disponível e informa dimensões físicas do visor. Toques, rolagem, teclas e caixa de digitação permanecem no RPC serial.
- `mobile/termux.js`: exporta as duas views pelos nomes próprios e mantém a reserva quando a view de quadros não existe.
- `mobile/modules/termux-bridge/android/src/main/java/expo/modules/termuxbridge/BotFrameView.kt`: socket OkHttp autenticado com o token guardado nativamente, parser binário, decodificação em fio de fundo com `BitmapFactory`/`inBitmap`, dois bitmaps e troca na thread principal; conserva metadados mesmo ao descartar JPEG intermediário e envia à JS no máximo dois eventos por segundo.
- `TermuxBridgeModule.kt`: registra `BotFrameView` junto da WebView existente. `android/build.gradle` do módulo: usa o React Native já instalado para acessar seu OkHttp, sem biblioteca nova.
- `pc/browser-worker.mjs`: bytes de JPEG, sequência crescente, limite de tamanho em `Page.startScreencast`, 5 quadros/s e qualidade 55 ao olhar, 15 quadros/s e qualidade 70 com Assumir e ACK imediato. Reduz qualidade sob pressão e conserva o último quadro pendente. Máscara visual de senha também na transmissão, inclusive em iframes.
- `pc/browser.mjs`: serialização avançada no IPC para preservar os bytes de JPEG.
- `pc/server.mjs`: agrega os tamanhos dos visores, aplica o controle decidido pelo supervisor, codifica o link binário e reduz qualidade quando há acúmulo no link ou no relay.
- `pc/ui.mjs`: mantém a reserva web/PC e o `paced` que pula quadros intermediários, com aviso de pressão antes do descarte.
- `supervisor/browser-frame.mjs`: cabeçalho binário MBF1 de 34 bytes, UUID, dimensões, sequência, metadados opcionais e validação de limites. URL, título e abas só seguem quando mudam.
- `supervisor/link.mjs`: decodifica os quadros sem JSON/base64, conserva os metadados e reenvia dimensões/qualidade na reconexão.
- `supervisor/index.mjs`: `/frames?bot=<id>` no mesmo servidor loopback, autenticação Bearer antes do upgrade, isolamento por bot, controle de pressão e encerramento dos sockets. Conexões nativas não recebem pixels pelo RPC; o limite de um pedido por conexão permanece.
- `scripts/package-supervisor.mjs`: inclui o módulo binário novo no pacote entregue ao Termux.
- `tests/live-browser.test.mjs`: seis testes novos de protocolo, descarte, autenticação/relay, tamanho/qualidade/ACK, Chrome animado e redução de qualidade antes do descarte; testes existentes adaptados aos bytes binários.
- `mobile/app.json` e `mobile/android/app/build.gradle`: versionCode 54, versão 0.32.0. `README.md`, `docs/computador.md`, `docs/seguranca.md` e o plano atualizados. `mobile/supervisor-client.js` e a WebView de `BotBrowser.kt` foram lidos e preservados.

### Testes e emulador

- Base: **171/171**. Implementação: **177/177 testes passaram**, zero falhas, cancelamentos ou skips, incluindo Chrome real em `/usr/bin/google-chrome-stable`; última execução completa em aproximadamente 23 s. Registro: `/tmp/mybots-v54-final-tests.log`. Uma tentativa anterior teve timeouts com pressão de memória durante a compilação/emulador; depois de encerrar os daemons Gradle, a suíte completa passou novamente.
- APK x86_64 v54 instalado no Android 16/API 36; supervisor embarcado conferido pelo hash. Nó de PC **isolado** em `/tmp/mybots-v54-node`, portas 3231/3233, pastas próprias e interface web exportada para esse diretório. Nenhum teste usou ou reiniciou o serviço real `mybots-pc`.
- reCAPTCHA e hCaptcha reais abertos nos endereços do plano. Os dois desafios visuais abriram ao tocar no app; não foram resolvidos automaticamente. A análise dos vídeos depois da mudança, quadro a quadro, encontrou **0 quadros vazios em 258 quadros de reCAPTCHA e 278 de hCaptcha** (536 no total). Recorte interno do visor: x=90, y=530, 900×530, reduzido a 450×265; verificação de região branca sem conteúdo e inspeção das capturas. Isso verifica essas gravações no emulador, não todos os aparelhos.
- Assumir: toque abriu os desafios; digitação pelo campo do app apareceu como **Teste-v54** no formulário hCaptcha; dois arrastos na página `infinite_scroll` moveram a rolagem para **y=723**, altura do documento 1907. Devolver ao bot e Só olhando também conferidos. Um cliente adicional no `/frames` real do emulador recebeu JPEG **960×600**, com sequência crescente.
- Gravações em `.build-tools/emulator-state/v54/`: `antes-recaptcha.mp4`, `antes-hcaptcha.mp4`, `antes-hcaptcha-desafio.mp4`, `depois-recaptcha.mp4`, `depois-hcaptcha.mp4`, `assumir-digitacao.mp4`, `assumir-rolagem.mp4` e `so-olhando.mp4`. Capturas de prova: `recaptcha.png`, `hcaptcha.png`, `digitacao-prova.png`, `rolagem.png` e `so-olhando.png`; contagens em `analise-depois-*.jsonl`. A gravação anterior de reCAPTCHA inclui uma navegação para hCaptcha; seus quadros brancos durante essa transição não foram usados como medida causal do piscar.
- Reabertura no APK final também conferida: fechar o Chrome no nó isolado mostrou “Chrome fechado”; tocar **Abrir o Chrome de novo**, mantendo o socket nativo aberto, abriu uma nova página (`about:blank`) e permitiu navegar novamente. Provas em `reabrir-chrome.mp4`, `chrome-fechado.png`, `chrome-reaberto.png` e `chrome-reaberto-navegando.png`. Supervisor final embarcado: `d3660aad8b3db8128a0d26ea2eee00e981d4e61f768e8ecf4d457a74f16e1254`.
- Reserva web/PC conferida em Chrome real na interface do nó isolado: sete JPEGs de teste na sequência A/B/A/B/A/B/C foram promovidos corretamente, inclusive as repetições de fontes já carregadas. Prova em `reserva-web.png` e `reserva-web.log` na mesma pasta de gravações.
- Limites: não testado no POCO físico nem em rede lenta real; pressão e descarte foram simulados nos testes. CAPTCHA continua exigindo a pessoa. Zoom, tela cheia e novo teclado/toque da v55 ficaram fora do escopo.

### Entrega

APK ARM64 offline: `dist/apk/mybots-v54.apk` e `.sha256`, versionCode 54 / 0.32.0. Certificado conferido com `apksigner verify --print-certs`: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`.

SHA-256 do APK final (39.672.051 bytes): `6bdae273e2b3339969c36ecab82005fe9652e145c2281b34f3b246a7b65a5563`. Release pública [v54](https://github.com/AugustodoBRT/Mybots/releases/tag/v54), marcada como a mais recente, com APK e `.sha256`. O digest do arquivo publicado confere com o APK local; tag apontando para o código final `b9fe550`. **PC atualizado nesta mesma entrega, depois da Release**: `scripts/build-desktop.sh` regenerou a interface, compilou/instalou a janela e reiniciou o serviço real em 27/10/2026 às **10:16:00 (Brasília)**. Binário instalado idêntico ao compilado; `mybots-pc.service` **active/running**, PID 965152, e `http://127.0.0.1:3232/health` respondeu `{"ok":true,"phone":true}`. Nó isolado e emulador encerrados; gravações e registros preservados em `.build-tools/emulator-state/v54/`.


## 27/10/2026 — v55 (0.33.0): controle de verdade pelo celular

Seção v55 do `PLANO-V54.md`. Começou com a correção de oscilação do screencast achada na revisão da v54 (`25af13e`) e seguiu os passos a–h em commits próprios (`0c6918c` a `7e9ff99`). O teste no emulador encontrou defeitos que foram corrigidos antes da entrega:

- **Senha embaralhava o resto** (`c65948d`): cada pedaço digitado no modo secreto virava segredo, e letras soltas eram trocadas por `[senha protegida]` em endereço, título e leituras. Agora vale o valor inteiro do campo, trechos com menos de 4 caracteres nunca são trocados e a senha aparece como bolinhas.
- **Tela congelava com o PC fora** (`539429e`): uma entrada que o PC não recebia fechava o `/frames` com 1008 e a view nativa nunca reconectava. Agora a confirmação traz o erro e a conexão segue; só abuso de protocolo fecha.
- **Chrome reaberto voltava como computador** (`9ea309f`, `9fae4cc`): um quadro com formato diferente do visor faz o app reenviar o tamanho do celular; o teclado fecha quando o Chrome fecha.
- **Zoom do CAPTCHA no lugar errado** (`a2ad95c`): o detector escolhia o desafio de imagens invisível do reCAPTCHA e descartava a caixinha abaixo da dobra. Agora só conta o visível, e a caixinha é trazida ao meio da tela uma vez por página.
- **Desafio de imagens fora da tela** (`f14e158`): no tamanho de celular, o reCAPTCHA abre o desafio ao lado da caixinha. A aba fica no tamanho de computador só enquanto ele está aberto, sem virar preferência do site. Sair da página deixa de contar como "resolvido".
- **Turnstile não detectado** (`bb3ec28`): a página de bloqueio do Cloudflare esconde o desafio em shadow DOM fechado; a lista de frames do Chrome o encontra.
- **Acabamentos** (`8570671`): a imagem mantém a proporção (faixas em vez de esticar), o desafio é enquadrado acima da barra flutuante e pode encolher para mostrar o botão de confirmar, "Conexão lenta" mede a confirmação do toque (um toque que não muda a página não gera quadro) e, enquanto a pessoa controla, o navegador fica sempre na tela e o globo o reabre.

### Testes e emulador

- **187/187 testes passaram** (eram 177 na v54), incluindo Chrome real. Novos: senha letra por letra, entrada recusada sem derrubar `/frames`, caixinha abaixo da dobra com desafio invisível, troca temporária para computador, Turnstile em shadow fechado e "sair não é resolver", além dos testes da v55 do GPT (coordenadas, toques, foco, teclado cifrado, detector, histerese).
- Emulador Android 16 com nó de PC **isolado** (`.build-tools/emulator-state/v55/node.mjs`, portas 3231/3233/3235):
  - Login em `the-internet.herokuapp.com/login` pela tela cheia no modo celular: teclado abrindo sozinho, "café" com acento pelo menu do teclado, senha letra por letra com bolinhas, Enter entrou na área segura e o endereço continuou legível. A senha não aparece em nenhum log do nó.
  - reCAPTCHA demo: caixinha centralizada e aproximada, toque abriu o desafio de imagens, que apareceu inteiro acima da barra; marcar imagens e VERIFY funcionaram em várias rodadas. O Google segue pedindo rodadas para Chrome automatizado, como esperado.
  - Turnstile real (timeanddate.com): detectado após a correção; o Cloudflare recusa o Chrome sem janela e recarrega, limite conhecido (usar **Meu Chrome**).
  - Reinício do Chrome com a tela cheia aberta: tamanho de celular reaplicado e teclado fechado; toque com o PC fora mostrou erro e a tela voltou sozinha.
  - Rede EDGE do emulador por 40 s: nenhuma troca repetida de configuração do screencast (a histerese segurou).
  - Modo **Só no celular**: WebView em tela cheia com Teclado/Zoom, e a página não encolhe com o teclado aberto. Sem página carregada, porque o Codex do emulador não respondeu e esse modo não tem barra de endereço.
- Gravações e prints em `.build-tools/emulator-state/v55/`: `login-senha-corrigida.mp4`, `recaptcha-desafio-imagens.mp4`, `recaptcha-toque-desafio.mp4`, `rede-lenta.mp4` e os `*.png` da sessão.
- Limites: não testado no POCO físico. A troca celular/computador levou 40–60 ms no Chrome em teste isolado, mas uma vez ~17 s no emulador (não reproduzido depois). Tecla Esc de teclado físico fechou a tela cheia sem devolver numa ocasião; o globo agora sempre a reabre.

### Entrega

APK ARM64 offline: `dist/apk/mybots-v55.apk` e `.sha256`, versionCode 55 / 0.33.0, 39.686.619 bytes. Certificado conferido com `apksigner verify --print-certs`: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK: `41cda48b7d4c76e793b0fa16c076b0d32182ad4b7b3c743d54317b39919a83b2`.

Release pública [v55](https://github.com/AugustodoBRT/Mybots/releases/tag/v55), marcada como a mais recente, com o APK e o `.sha256` (o `.sha256` baixado da Release confere). PC atualizado com `scripts/build-desktop.sh`: interface regenerada, janela instalada e serviço `mybots-pc` reiniciado às 11:48:56, `active`.


## 27/10/2026 — v56 (0.34.0): conversas rápidas, parte 1 (supervisor e protocolo)

Seção v56 do `PLANO-V54.md`. Antes, cada passo do bot fazia o app pedir o estado inteiro, com todas as mensagens de todos os bots e salas. Medido no PC com o código da v55 e 5 bots × 5000 mensagens + 3 salas (no limite antigo de 1000): **8,2 MB por `state.get`, 1,86 s**, e gravar a mensagem 5001 levava 85 ms, porque o chat inteiro era apagado e regravado.

- `supervisor/database.mjs`: **migração 9** (`room_messages`, mensagens fora do JSON da sala e sem o limite de 1000; marcas de leitura começam no fim). `appendMessage`, `updateMessage`, `appendRoomMessage` e `replaceMessages` (só para restaurar, mesclar e apagar). `putBot` grava só o perfil. `page` (cursor por rowid), `markRead`, `chatSummary` (prévia de 280 caracteres, contagem, não lidas até 100), `activeTasks` (sem ler o histórico de tarefas). Eventos só saem depois do commit da transação.
- `supervisor/index.mjs`: estado enxuto (sem mensagens; só tarefas em andamento; 50 atividades; skills, memórias, permissões e apps da conta foram para `bot.profile`). `chat.page`, `chat.read` e `bot.profile` no lugar de `chat.history`/`room.history`. Eventos `message.added`, `message.updated`, `bot.updated`, `task.progress` (com o passo) e `chat.reset`, com `seq` crescente; o `state.get` informa o `seq` atual. Um passo do bot não dispara mais `activity.new`.
- `supervisor/queue.mjs`: os passos são só eventos; o prompt de uma sessão nova lê as últimas 400 mensagens. `supervisor/rooms.mjs`, `team.mjs` e `routines.mjs` leem por página. `supervisor/link.mjs`: a janela do PC pode usar `chat.page`, `chat.read` e `bot.profile` e recebe os eventos de mensagem.
- App (`mobile/App.js` + `mobile/chat-events.js`, módulo puro): conversa aberta carrega as últimas 40 e "Ver mensagens anteriores" traz 40 por vez (agora também no chat privado), mantendo a mensagem que se lia no lugar. Eventos aplicados sem pedir o estado; lacuna no `seq` ou reconexão recarregam estado e conversas abertas. Bolinha de não lidas nos cartões de bots e salas. Perfil carrega `bot.profile` ao abrir.
- `scripts/emulator/seed-long.mjs`: cria no emulador um chat com 5000 mensagens e uma sala com 3000 (Markdown, tabelas, código e anexos).

### Testes e emulador

- **193/193 testes passaram** (eram 187). Novos em `tests/conversations.test.mjs`: orçamento (5 bots × 5000 e 3 salas × 3000, mais 400 tarefas antigas e atividades: `state.get` abaixo de 50 KB e 50 ms), `chat.page` percorre 1234 mensagens sem repetir nem pular e marca como lida, migração 9 com 1000 mensagens na ordem, mensagem 5000 com o mesmo número de comandos SQL e escritas da mensagem 10, eventos com conteúdo e números seguidos (passos só como evento) e o redutor do app (páginas, eventos, listas, lacunas). `tests/link.test.mjs` confere os eventos de mensagem na janela do PC. Uma rodada anterior teve um `EPIPE` intermitente no teste de backup do Termux enquanto o emulador disputava a CPU; passou 3 de 3 isolado e na suíte final.
- Emulador Android 16, APK x86_64 da v56 sobre a v55: a migração 9 rodou nos dados reais (sala "Estudos" com 7 mensagens movidas, versão 9). Estado real do emulador: **45 KB** (era 115 KB com o build intermediário que ainda mandava 200 tarefas). Pelo adb: `state.get` 14 ms (mediana), página do chat de 5000 em 1,4 ms e da sala de 3000 em 1,8 ms.
- Abrir pelo app, medido quadro a quadro na gravação: chat de 5000 mensagens com as últimas já no fim **~270 ms** depois de a tela surgir; sala de 3000 **~400 ms** (o supervisor responde em ~2 ms; o resto é renderizar 40 mensagens com Markdown em `ScrollView`, que é o trabalho da v57). Aparece um quadro com o topo da página antes de descer ao fim, também para a v57 (lista invertida).
- "Ver mensagens anteriores" no chat e na sala: a página chega acima e a mensagem que se lia fica no lugar (corrigido durante o teste: a âncora estava no botão).
- Defeito achado no emulador e corrigido antes da entrega: abrir uma sala derrubava o app (`ReferenceError: call`), porque a propriedade foi removida da tela da sala e o microfone ainda a usava. Uma análise de escopo do `App.js` com o Babel do projeto não achou outras referências soltas.
- Ao vivo, nó de PC **isolado** (pareamento da v55, portas 3231/3233/3235): bot "Teste v56" (Claude haiku no PC) respondeu pelo app; "Pensando" e a resposta chegaram sem recarregar; a janela do PC (porta 3233) recebeu os eventos 29→35 seguidos e leu página e perfil pelo link. Reiniciar o supervisor com o chat aberto (`seq` voltou a 0) e mandar outra mensagem: chegou normalmente. Bot novo, rotina disparando e a lista reordenando apareceram sem recarregar.
- Limites: o Codex da conta estava no limite de uso até 13:01 durante o teste (`codex exec` no PC confirmou), por isso a resposta real foi com o Claude; a mensagem ao Codex mostrou o erro ao vivo como esperado. O aviso "O Codex não concluiu a resposta" não diz que é limite de uso (comportamento anterior, fora desta versão). Não testado no POCO físico.
- Provas em `.build-tools/emulator-state/v56/`: `abrir-chat.mp4`, `abrir-sala.mp4`, `abertura-quadros.png`, `home.png`, `topo.png`, `anteriores.png`, `sala-aberta.png`, `sala-anteriores-par.png`, `ao-vivo-2.png`, `claude-par.png` e `reconectado.png`.

### Entrega

APK ARM64 offline: `dist/apk/mybots-v56.apk` e `.sha256`, versionCode 56 / 0.34.0, 39.699.683 bytes. Certificado conferido com `apksigner verify --print-certs`: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK: `0821dd7b38707b77631f91f5d02369d9eea83ee3dd31a35c1236054ba434e401`.

Release pública [v56](https://github.com/AugustodoBRT/Mybots/releases/tag/v56), marcada como a mais recente, com o APK e o `.sha256` (o arquivo baixado da Release confere), tag no commit `4095f42`. PC atualizado com `scripts/build-desktop.sh`: interface regenerada, janela compilada e instalada, serviço `mybots-pc` reiniciado às 12:34:39, `active`, `/health` respondeu `{"ok":true,"phone":true}` e o celular reconectou às 12:34:41. A janela nova usa `chat.page`: as conversas dela só abrem depois que o celular estiver na v56. Nó isolado e emulador encerrados.

## 27/10/2026 — v57 (0.35.0): conversas rápidas, parte 2 (app)

Seção v57 do `PLANO-V54.md`. A separação veio primeiro, **sozinha no commit `46b3152`**: `screens/Chat.js`, `screens/Room.js`, `screens/Home.js`, `components/Message.js`, `state/store.js`, estilos e componentes compartilhados. Antes desse commit, os 193 testes passaram e início, chat, sala, perfil e Ajustes foram abertos no APK x86_64 do emulador, sem referência solta.

- A loja agora aplica os redutores da v56 e preserva as referências das fatias que não mudaram. Navegação, início, compartilhamento do Android, chat e sala assinam seus próprios dados com `useSyncExternalStore`. Um passo de A não notifica a assinatura do chat B nem a do início. Repetidos são ignorados, lacunas fazem resync e pedidos de resync/página concorrentes são agrupados; um resync aguarda a página antiga em andamento antes de buscar a atual.
- Chat e sala usam `FlatList` invertida, 15 itens iniciais, janela 7 e lotes de até 4 mensagens durante a rolagem, sem `scrollToEnd`. A página antiga chega ao rolar até o topo, com botão de reserva e âncora de leitura. O botão de descer continua aparecendo quando a pessoa está lendo acima.
- `Message` memoizado por id, status e tamanho, conferindo também o texto (correções de mesmo tamanho), metadados, arquivos e estado do botão de tentar novamente. Retornos de chamada estáveis evitam redesenhar as mensagens ao digitar. Markdown e trechos inline têm cache por id/texto, limitado a 240 mensagens; anexos continuam sendo buscados apenas ao tocar no arquivo.
- Cache persistente de até 40 mensagens por bot **e sala**, hidratado antes da conexão. A página atual substitui a prévia sem esvaziá-la. A exclusão limpa as mensagens na loja e no arquivo local; tombstones ficam sem mensagens. Corrigidos também `ask.sh` e `send-file.mjs`, que ainda chamavam o `chat.history` retirado na v56.
- Teclado com `react-native-keyboard-controller` 1.21.9, Reanimated 4.5.1 e Worklets 0.10.1 (Expo SDK 57). A animação usa transformação na thread de interface e ajusta o espaço da lista ao terminar; o cabeçalho permanece fixo. As novas dependências Gradle foram preparadas uma vez e os APKs seguintes compilaram offline.

### Testes e emulador

- **201/201 testes passaram**, zero falhas, cancelamentos ou skips. Os oito novos verificam ordem/repetição/lacuna, páginas e referências preservadas, isolamento de assinaturas, cache de bots/salas e exclusão, correções de mesmo tamanho/metadados/anexos, snapshot da árvore nativa de `Message` anterior à memoização, escopos das telas, compartilhamento por recência e compatibilidade do histórico do modo antigo no PC.
- Nó **isolado da v57**, identidade e projetos em `.build-tools/emulator-state/v57/isolated-node/`, portas 3231/3233/3235. O serviço real do PC não foi usado nos testes. Três bots com **Codex real gpt-6-luna**, no PC isolado, abriram e leram example.com e aguardaram por um texto deliberadamente inexistente. Os três tiveram tarefas `running` simultaneamente e responderam; os timeouts do `browser_wait` eram esperados.
- Chat com **5000** e sala com **3000** mensagens, gerados pelo `seed-long.mjs` na v56 e com as contagens conferidas novamente. Comparação por quadros no mesmo emulador Android 16, 1080×2400, modo gráfico por software, sem Gradle compilando:

| Desde o primeiro quadro com o cabeçalho da conversa até as mensagens recentes completas | v56 | v57 |
|---|---:|---:|
| Chat de 5000, sem prévia carregada | ~270 ms | **114 ms** |
| Sala de 3000, sem prévia carregada | ~400 ms | **150 ms** |
| Chat e sala com cache | — | **já completos no primeiro quadro da tela** |

Essa é a referência usada na medição da v56; não é o tempo entre encostar o dedo e o primeiro quadro. A gravação final não mostra o topo antes de ir ao fim. As primeiras medições da v57 foram 138/133 ms. `opening-metrics.json`, os vídeos e as folhas de quadros guardam as medidas finais.

- Rolagem passou da primeira página: mensagens anteriores a 4960 no chat e a 2960 na sala, sem perder o botão de voltar ao fim. Com três bots trabalhando, nenhum crash, ANR ou travamento da conversa. **O modo gráfico por software não atingiu zero quadros atrasados**: a primeira rodada registrou 27/628 (4,30%) no chat e 79/752 (10,51%) na sala. Reduzir o lote de montagem de 8 para 4 baixou os resultados a **13/817 (1,59%) no chat** e **31/789 (3,93%) na sala**, com percentil 95 de **38/34 ms** (antes 42/44 ms). Esses números ficam registrados, sem confundir ausência de travamento com 60 fps constantes.
- A tentativa complementar com GPU do PC (NVIDIA, emulador com `-gpu host`, inclusive sem Vulkan) falhou no driver gráfico antes de produzir uma medição confiável. Os resultados por software foram mantidos; não foi alegada validação no POCO físico.
- Cache do arquivo Android inspecionado: 40 mensagens do chat e 40 da sala. Bot descartável respondeu “Cache v57 confirmado.”; após excluí-lo, o arquivo tinha o tombstone com `messages: []`. Com o supervisor suspenso brevemente por sinal, um chat e a sala longa ainda abriram com as mensagens da prévia; ao retomá-lo, a conexão atualizou por cima. Teclado, ditado presente, estado vazio, início, chat, duas salas, perfil e Ajustes conferidos.
- Defeitos encontrados e corrigidos antes da entrega: Direct Share ainda ordenava pelos timestamps retirados da fatia de navegação (agora tem assinatura própria); `ListEmptyComponent` com Fragment não recebia a inversão do React Native (agora usa View e não mostra estado vazio enquanto há histórico a carregar); salas do cache também entram no estado inicial, antes da conexão. O mapa de fontes do APK foi comparado com os arquivos para conferir a revisão instalada.
- Provas e scripts de medição em `.build-tools/emulator-state/v57/`: `abrir-*-final.mp4`, `abrir-*-final-quadros.png`, `chat-carga-final.mp4`, `sala-carga.mp4`, `load-events.jsonl`, `load-samples.jsonl`, `load-results.json`, `gfxinfo-*-carga.txt`, `cache-deletion-check.json`, telas e logs de build/testes. As primeiras tentativas de navegação que não atingiram a sala não foram usadas como medidas dela.

### Entrega

APK ARM64 offline: `dist/apk/mybots-v57.apk` e `.sha256`, **versionCode 57 / 0.35.0**, 43.941.050 bytes. Só contém ABI ARM64. Certificado conferido: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256: `210f48aa9815aa9df7f83e0fb81c783fbdd2742673b6941cad2bd76ae4f15d5f`. As permissões do manifesto são idênticas às da v56. Build final offline passou; os fontes do mapa do APK correspondem aos arquivos finais.

A interface web final também foi gerada e aberta pelo nó isolado: início, chat de 5000, sala de 3000, perfil e Ajustes, com as mensagens recentes presentes e nenhum erro de JavaScript (`pc-check.json` e capturas).


Release pública [v57](https://github.com/AugustodoBRT/Mybots/releases/tag/v57), marcada como a mais recente, com APK e `.sha256`; tag no commit `686cb7c` (sem coautoria de IA). O APK baixado da Release passou na conferência do `.sha256` e é idêntico ao local. **PC atualizado depois da Release**, nesta mesma entrega: `scripts/build-desktop.sh` regenerou a interface, compilou e instalou a janela e reiniciou o serviço real em **27/10/2026 às 14:26:16 (Brasília)**. `mybots-pc` **active/running**, PID 308804; `/health` respondeu `{"ok":true,"phone":true}`. Binário instalado idêntico ao compilado (`0434aaaf2e40dbe6e8cf84fb90ecba00922688efc3407891dbaa7bd740f202f4`). Nó isolado e emulador encerrados após os testes; provas preservadas no diretório da v57. O diretório `output/` preexistente ficou fora dos commits.

## 27/10/2026 — v58 (0.36.0): navegador no estilo OpenBot, compartilhado entre os bots

Seção v58 do `PLANO-V54.md`, com a mudança pedida pela pessoa no lugar do item 4: **todos os bots usam por padrão o mesmo navegador** de cada aparelho.

- **Navegador compartilhado (PC)**: um Chrome do MyBots (`~/.mybots-pc/browsers/shared/chrome`), separado do Chrome pessoal, num único processo, com abas próprias de cada bot (até 5), como já era em Meu Chrome. Popups ficam com o bot que os abriu; parar um bot fecha só as abas dele. `own` virou `shared` na leitura; **Navegador separado** (`separate`) mantém um Chrome por bot no perfil antigo `browsers/<bot>`. Pouco acesso é sempre separado. Meu Chrome e Claude in Chrome não mudaram. Assumir trava só o bot assumido (só Meu Chrome continua travando todos).
- **Migração dos logins**: na primeira vez, os cookies persistentes de cada perfil antigo de bot que passou a `shared` são copiados para o Chrome compartilhado (marca `mybots-imported-to-shared`; o perfil antigo fica). Não vêm: cookies de sessão (somem ao fechar o navegador) e `localStorage`. **No celular, os bots precisam entrar de novo uma vez**: a WebView não deixa listar os cookies de cada perfil antigo.
- **Celular**: WebViews no perfil `shared` por padrão, `bot-<id>` no separado (o supervisor manda o perfil em cada comando; o painel também). Sem perfis de WebView, um bot separado apaga os logins do compartilhado ao navegar, com aviso.
- **Interface**: perfil → **Navegador** com Compartilhado (padrão), Separado, Meu Chrome e Claude in Chrome, dizendo que o navegador do PC e o do celular são diferentes. Painel com barra de abas (ícone, título, fechar, +), endereço sempre visível com voltar/avançar/recarregar, cursor e contorno do bot com a legenda do passo, lista de **Downloads** (Abrir e Enviar ao bot), **linha do tempo** com miniaturas na conversa e navegador **ao lado da conversa** em tela larga.
- **Supervisor**: migração 10 (`browser_steps` com miniatura, 120 por bot; `browser_downloads` do celular). RPCs `browser.steps`, `browser.stepImage`, `browser.downloads`, `browser.download.open` e `browser.download.send` (também na janela do PC). Eventos `browser.step` e `browser.download`. `PROMPT_VERSION=5` (instruções novas sobre o navegador compartilhado).

### Defeitos achados no emulador e corrigidos antes da entrega

- Faixa de abas esticava na vertical em tela cheia e espremia o visor (`flexGrow: 0`).
- **Tela ao vivo congelava** depois de Devolver e olhar de novo: o temporizador de ritmo da visualização anterior ficava marcado e bloqueava os quadros novos. Também passou a vir um quadro da página parada quando o screencast não manda nada. Teste de regressão novo (falha sem a correção).
- **Página ficava reduzida** depois de Assumir/Devolver e de uma miniatura: a captura com escala fazia o Chrome redimensionar a página. Capturas agora sem escala, e o teste confere que o tamanho da página não muda.
- Tamanho de arquivos pequenos aparecia como "1 KB"; conversa ficava estreita demais ao lado do navegador; a linha do tempo tenta de novo se a conexão ainda não estava pronta.

### Testes e emulador

- **209/209 testes** (eram 201): modos e migração (`own`→`shared`, Pouco acesso separado, perfil nos comandos do celular), legendas, entradas novas (avançar, nova aba, fechar aba), nomes de download, downloads do PC só na pasta do bot, linha do tempo (120 por bot, páginas, apagada com o bot), Chrome real compartilhado (login de A vale para B, separado não logado, popups e Assumir por bot, parar A não afeta B), cópia dos logins antigos, cursor/legenda antes do clique, download, miniatura, barra de abas com voltar/avançar e a regressão da tela congelada; ponta a ponta com o nó do PC: passos com miniatura, download do PC listado, aberto uma vez e enviado ao bot.
- Emulador Android 16 com **nó de PC isolado** (`.build-tools/emulator-state/v58/node.mjs`, cópia do nó da v57 com os perfis antigos dos bots "Carga v57 A/B/C") e **Codex real gpt-6-luna**. O serviço real do PC não foi usado.
  - **Migração**: antes do nó da v58, um cookie persistente de teste foi gravado no perfil antigo de "Carga v57 C" (`pre-login.mjs`, postman-echo.com). Depois, o mesmo bot migrado abriu `postman-echo.com/cookies` e leu `login_antigo=CargaC-v57`. Os três perfis antigos foram marcados como importados.
  - **Login compartilhado no PC**: o bot A abriu `the-internet.herokuapp.com/login` (site de teste, conta pública de teste); entrei pelo **Assumir** no app (usuário, senha em bolinhas, Login → área segura). O **bot novo B** abriu `/secure` e leu "Welcome to the Secure Area."; o bot **Navegador separado** foi mandado para `/login` com "You must login to view the secure area!".
  - **Login compartilhado no celular** (modo Só no celular, WebView): mesmo roteiro pelo Assumir no bot "Navegador"; o bot novo do celular entrou logado e o separado do celular não.
  - **Dois bots ao mesmo tempo**: A (example.com/#bot-a com espera) e B (checkboxes) rodaram juntos e cada um leu a própria aba.
  - Cursor, contorno e legenda num `browser_type` e num `browser_click` reais; linha do tempo abriu o passo 3 de 5 com o texto digitado; abas: + abriu, endereço digitado abriu example.org, × fechou; download de 188 bytes listado, **Enviar ao bot** (o bot leu o arquivo) e **Abrir** (folha de arquivo); tela larga no emulador em modo tablet (1600×2560) e na janela do PC (Chrome de teste 1920×1080, sem erro de JavaScript).
  - **Sem piscar (v54)**: reCAPTCHA demo gravado — **0 quadros vazios em 472** (só olhando) e **0 em 665** (assumido), mesmo recorte da v54. Assumir no celular, teclado direto no campo, senha secreta e zoom no desafio (v55) seguiram funcionando.
- Provas em `.build-tools/emulator-state/v58/`: `assumir-login-pc.mp4`, `assumir-login-celular.mp4`, `cursor-realce-legenda.mp4`, `recaptcha-olhando.mp4`, `recaptcha-assumido.mp4`, `analise-sem-piscar.txt`, `resposta-b-pc.txt`, `resposta-separado-pc.txt`, `resposta-b-celular.txt`, `resposta-separado-celular.txt`, `simultaneo-*.txt`, `download-resposta.txt`, `pc-janela-*.png`, `tablet-*.png` e as capturas de cada passo.
- Limites: Google continua recusando login em Chrome automatizado (para a conta Google, Meu Chrome). Perfil nomeado não foi feito. Não testado no POCO físico.

### Entrega

APK ARM64 offline: `dist/apk/mybots-v58.apk` e `.sha256`, **versionCode 58 / 0.36.0**, 43.966.766 bytes, só ABI ARM64. Certificado conferido com `apksigner verify --print-certs`: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK: `ad408ba59b6a79a859e3b17feb2fca5ad0861ebc103b3794f06efa80019b0941`.

Release pública [v58](https://github.com/AugustodoBRT/Mybots/releases/tag/v58), marcada como a mais recente, com APK e `.sha256`; o APK baixado da Release passou na conferência. Commits sem coautoria de IA (`071ab2c`, `3d28828`, `02d0bb5`). **PC atualizado depois da Release**: `scripts/build-desktop.sh` regenerou a interface, compilou e instalou a janela e reiniciou o serviço real em **27/10/2026 às 16:36:25 (Brasília)**; `mybots-pc` **active**, PID 475561, `/health` respondeu `{"ok":true,"phone":true}`. Na primeira vez que um bot usar o navegador no PC real, os logins dos perfis antigos dos bots são copiados para o navegador compartilhado. Nó isolado e emulador encerrados; provas preservadas em `.build-tools/emulator-state/v58/`. O diretório `output/` preexistente ficou fora dos commits.

## 27/10/2026 — v59 (0.37.0): bot livre, parte 1 (autonomia e controle do celular)

Seção v59 do `PLANO-V54.md`.

- **Nível Livre** (`access: 'free'`, acima de Acesso total), escolhido por bot só no app do celular, com aviso claro na primeira vez. Nada pede aprovação, exceto a lista **"Sempre perguntar"** (uma para todos os bots Livres, editada no perfil; começa com comandos perigosos, habilidades, anexar arquivos em sites e SMS) e os limites duros. Cartões do Livre não têm "Sempre permitir". Tudo segue na Atividade. `team_create_bot` recusa Livre e um bot Livre cria no máximo Acesso total; a janela do PC não escolhe Livre nem edita a lista.
- **Controle do Android** (`MyBotsAccess.kt`, `AccessibilityService`): `phone_screen` (elementos numerados, captura com números opcional, senhas `••••` e tapadas), `phone_tap`, `phone_type`, `phone_scroll`, `phone_open_app` (nome em português ou inglês, ou pacote), `phone_back`, `phone_fill_code` e `phone_ask_user`. Os comandos vão pela fila do navegador do app numa faixa própria; Parar, Assumir e fim do turno numa faixa imediata. O app só obedece bots que a **própria cópia** dele marca como Livre (`FreeGuard`), recusa agir no MyBots, instaladores, permissões e telas de Configurações sobre o MyBots, e apps que se escondem da acessibilidade (bancos) voltam como `refused` para o bot chamar a pessoa. Novo `supervisor/phone.mjs` (um bot por vez, Assumir/Devolver, Parar, pedido de ajuda que continua o trabalho ao devolver) e rota `/device/phone`.
- **Ver e assumir**: barra sobre os outros apps com o passo, Assumir e **Parar**; notificação fixa com Parar e Assumir; cartão "Celular ao vivo" na conversa (captura depois de cada passo, Parar, Assumir/Devolver); passos na linha do tempo ("No celular: …"). Parar marca o turno como parado no app (os passos nativos conferem a cada 50 ms) e o supervisor cancela o turno.
- **Códigos de verificação**: o listener esconde o código antes de mandar a notificação ao supervisor e guarda o código na memória do app (15 min); `phone_fill_code` só usa o código do remetente indicado e pede a pessoa quando a mensagem não cita o app/site do campo. Todo código visto vira segredo por 30 min: mascarado em qualquer tela lida, tapado nas capturas e removido de toda resposta do app. O supervisor também mascara códigos nas notificações e no `sms_search` (o teste antigo de SMS foi ajustado para isso).
- **Termux completo só no Livre** (bot no celular): Codex com `danger-full-access` e terminal ligado; Claude com Bash e arquivos, cada comando decidido pelo MyBots (arquivos do supervisor e chaves recusados, perigosos e "Comandos no Termux" pela lista). No Codex, "Comandos no Termux" na lista deixa o bot sem terminal. Fora do Livre, nada mudou.
- **App**: Ajustes → Notificações do celular → **Controle do celular** com o guia do Android 13+ ("Configuração restrita" → ⋮ → Permitir configurações restritas); perfil com Livre, a lista e o estado do controle; o app desfaz um Livre posto fora dele e restaura a lista se ela divergir da cópia do app. `PROMPT_VERSION` não mudou: as instruções novas só valem para bots Livres, que já ganham sessão nova ao mudar de nível.
- `docs/seguranca.md` explica o que o Livre permite e o que continua bloqueado; README, `docs/computador.md` e o plano atualizados. `phone.mjs` entrou em `scripts/package-supervisor.mjs`.

### Testes e emulador

- **217/217 testes** (eram 209), zero falhas ou skips. Novos em `tests/free.test.mjs`: política do Livre (nada pede exceto a lista; `phone`/`termux` só no Livre; interruptor desliga), modelo sem como subir de nível (equipe e janela do PC), argumentos das `phone_*`, comandos chegando ao app com turno e bot + linha do tempo + item da lista virando cartão, **Parar no meio de um passo** (fila real, o app recebe `phoneStop` e o turno vira cancelado), Parar/Assumir/Devolver pelo app com pedido de ajuda continuando o trabalho, códigos mascarados (remetente do SMS legível) e cartão quando a mensagem não cita o app, e Termux (Claude pergunta comandos perigosos, supervisor fora de alcance, Codex com e sem terminal).
- Emulador Android 16 (API 36) com APK x86_64 da v59 e **nó de PC isolado** (`.build-tools/emulator-state/v59/node.mjs`, cópia do nó da v58, portas 3231/3233/3235; o serviço real `mybots-pc` não foi usado). Bot "Celular v59" com **Codex real gpt-6-luna** no nó isolado. Nenhuma conta da pessoa foi usada (só apps do emulador e SMS de teste).
  - **Ligar a acessibilidade**: com o bloqueio do Android 13+ reproduzido (`appops ACCESS_RESTRICTED_SETTINGS deny`, porque APK instalado por adb não fica restrito), o serviço apareceu como "Controlled by Restricted Setting" e o Android recusou; seguindo o guia do app (Abrir informações do app → ⋮ → Allow restricted settings), o serviço foi ligado pela tela do Android e o app passou a mostrar "Controle do celular · Ligado".
  - **Livre**: escolhido no perfil, com o aviso da primeira vez; lista "Sempre perguntar" com os quatro itens padrão.
  - **Abrir Configurações e ler um item**: o bot abriu o app (a primeira tentativa com "Configurações" falhou no emulador em inglês; foi adicionado o nome equivalente) e respondeu "Google", o primeiro item. Barra com a legenda e Parar sobre o app.
  - **Abrir outro app e digitar**: abriu Contatos, criou contato e digitou "Teste v59" em First name (sem salvar).
  - **Parar**: entre passos (rolando Configurações), o pedido foi cancelado ~30 ms depois do toque na barra; **no meio de um passo** (abrindo o Gmail ainda frio), o passo nativo foi interrompido ("Parado: a pessoa interrompeu…") antes do supervisor registrar, e o turno foi cancelado ~170 ms depois. A barra e a notificação somem. Na mensagem seguinte o bot recusou retomar sem a pessoa pedir.
  - **Item da lista**: "Abrir apps no celular" ligado pela tela; o bot pediu para abrir o Relógio e veio o cartão "Abrir um app no celular · Abrir Clock", sem "Sempre permitir"; Permitir → respondeu a hora.
  - **Código de verificação** (SMS de teste via `adb emu sms send`): o supervisor gravou "Contacts: seu codigo de verificacao e [código protegido]"; `phone_fill_code` preencheu o campo do Contatos com o código. **Defeitos achados e corrigidos**: (1) o número do remetente ("555-0123") também era mascarado e "0123" virava candidato a código; agora só o texto da mensagem é lido e o remetente fica legível; (2) na primeira rodada, um `phone_screen` depois do preenchimento leu o campo e o código **chegou ao modelo** (sessão do Codex no PC), embora não estivesse na conversa, na Atividade, no banco nem nos logs. Com a correção (código como segredo por 30 min), a nova rodada com outro código: **0 ocorrências** no logcat, no log e nos arquivos do nó isolado, nas sessões do Codex, nos arquivos e no banco do supervisor; o bot leu "[código protegido]" no campo e na conversa do app Mensagens, e as capturas enviadas ao modelo têm as mensagens tapadas de preto.
  - **Livre posto por fora**: `bot.update` com `access: free` direto no supervisor (como um shell faria) → o app devolveu o bot para Acesso total e mostrou "Nível Livre desfeito".
- Provas em `.build-tools/emulator-state/v59/`: capturas numeradas `01` a `26`, `abrir-configuracoes-ler-item.mp4`, `abrir-contatos-digitar.mp4`, `parar-entre-passos.mp4`, `parar-no-meio-do-passo.mp4`, `codigo-de-verificacao.mp4`, `frames/` (folhas de quadros, antes/depois do Parar e as imagens enviadas ao modelo), respostas do bot (`resposta-*.txt`), `node.log` e `testes.log`.
- Limites: não testado no POCO físico nem com app de banco real. O Termux completo não foi exercitado no emulador (só nos testes), nem `phone_fill_code` no navegador do bot no celular (o bot de teste respondia pelo PC). A detecção do bloqueio "configurações restritas" (`AppOps`) não acusou o bloqueio no emulador; o guia aparece de qualquer forma no Android 13+ enquanto o serviço estiver desligado. A barra aparece nas capturas que o bot recebe, no topo da tela.

### Entrega

APK ARM64 offline: `dist/apk/mybots-v59.apk` e `.sha256`, **versionCode 59 / 0.37.0**, 44.015.582 bytes, só ABI ARM64. Certificado conferido com `apksigner verify --print-certs`: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK: `7305b7a81738b41c596d9a6d70d804c301ddc6e0ea7d03940d394dc41f83c183`. O manifesto ganhou o serviço `MyBotsAccess` (permissão `BIND_ACCESSIBILITY_SERVICE`) e o receptor da notificação; nenhuma permissão nova pedida ao Android.

Release pública [v59](https://github.com/AugustodoBRT/Mybots/releases/tag/v59), marcada como a mais recente, com APK e `.sha256`; o APK baixado da Release passou na conferência e é idêntico ao local. Tag no commit `be6d05b`; commits sem coautoria de IA (`4ddc422`, `be6d05b`). **PC atualizado depois da Release**: `scripts/build-desktop.sh` regenerou a interface, compilou e instalou a janela e reiniciou o serviço real em **27/10/2026 às 23:56:35 (Brasília)**; `mybots-pc` **active**, PID 790174, `/health` respondeu `{"ok":true,"phone":true}` e o celular reconectou às 23:56:41. Nó isolado e emulador encerrados; provas preservadas em `.build-tools/emulator-state/v59/`. O diretório `output/` preexistente ficou fora dos commits.

## 28/10/2026 — v60 (0.38.0): carteira do bot

Seção v60 do `PLANO-V54.md`. Começada pelo GPT (cadastro e regras nativos, detector de campos de cartão, número de cartão só com Luhn e bandeira, máscaras em leituras e capturas, busca de atualização ao voltar ao app depois de 1 hora) e terminada aqui.

**Pagamento (`browser_pay`)**: o bot declara loja, itens, categoria e total. Abaixo do Livre sempre pede aprovação (sem "Sempre permitir"); no Livre segue a lista "Sempre perguntar" ("Pagar com a carteira" ligado por padrão). As regras são conferidas **no app** (`WalletPolicy.kt`), com o total e o endereço lidos da própria página, e a compra é reservada no extrato (`WalletPay.kt`) antes de o cartão sair do cofre. No celular, o app preenche o checkout e os quadros de processadoras conhecidas pelo canal de cada quadro (`card-fill.js`, `card-observer.js`). No PC, o cartão vai cifrado para a chave de uso único do processo do navegador (`pay`/`pay_fill`/`pay_clear` em `pc/browser-worker.mjs`). O número e o código entram na redação antes de digitados. Notificação "Bot comprou X por R$ Y" com **Congelar carteira**; extrato com comprovante (campos tapados) e "Desconsiderar" em Ajustes → Carteira; "Congelar carteira" também na página ao vivo do navegador do bot. Congelar avisa o supervisor (`/device/phone`, evento `walletFrozen`), que apaga o cartão do checkout no PC e cancela as vezes que estavam pagando. Ao fim de cada vez no PC, o cartão deixado num formulário é apagado. A política em JS que não era usada (`wallet-policy.mjs`) saiu; o leitor de total tem uma só fonte (`wallet-checkout.mjs`, embutida no Android como asset, com teste de igualdade).

**Testes**: 237 automáticos (novos: `tests/wallet.test.mjs` e a regra nativa compilada com kotlinc em `tests/wallet-policy.test.mjs`; o catálogo passa a ter 49 ferramentas).

**Aceite no emulador** (Android 16, APK x86_64, nó de PC isolado com HOME próprio, loja de teste https local em `loja.192-168-21-61.nip.io` com certificado aceito só por esse HOME, cartão fictício final 3831, nenhuma conta da pessoa). O Codex estava sem cota até 6h24, então os bots usaram **Claude Haiku**.
- Cadastro do cartão (tela protegida: a captura sai preta; número e CVV mascarados até para a acessibilidade) e regras (R$ 100 por compra, R$ 150 por dia, R$ 500 por mês, uma loja, categoria livros); descongelar.
- Compra dentro do limite: cartão de aprovação, preenchimento, pedido nº 2026-1028-01 finalizado na loja, notificação, extrato e comprovante com os campos tapados.
- Recusas pelo app: R$ 899,00 acima do limite por compra (mesmo com a minha aprovação), limite do dia e loja não permitida. O bot explicou e não tentou contornar.
- "Desconsiderar" libera o limite.
- Congelar no meio: com o cartão preenchido e o bot aguardando aprovação para finalizar, "Congelar carteira" cancelou a vez na hora e nada chegou à loja.
- Fim da vez com o cartão no formulário: a loja recebeu o pedido seguinte com o cartão vazio.

**Defeitos achados e corrigidos no aceite**: o cartão ficava no formulário do Chrome do PC depois da vez (agora é apagado); congelar registrava "pagamento interrompido" também para vezes já encerradas (agora só para as em andamento).

**Busca de vazamento** (`.build-tools/emulator-state/v60/vazamento.txt`): número e CVV com **0 ocorrências** no logcat, no supervisor do celular, nas sessões das IAs dos bots e na loja. As ocorrências de "8296" no supervisor são tabelas Unicode e um identificador antigo. **Resíduo**: os arquivos de sessão do Chrome do bot no PC guardam o estado do formulário com o número; a pasta fica escondida das IAs pelo isolamento (documentado em `seguranca.md`).

**Não testado no emulador**: o pagamento no navegador do próprio celular (o bot responde pelo PC; o preenchimento nativo foi compilado e está coberto por testes de código); o total divergente declarado pelo bot (o modelo se recusou a declarar um total que a página não mostrava; a conferência está nos testes automáticos); o botão "Congelar carteira" da notificação (o toque automático acertou o corpo da notificação; a mesma função nativa foi testada pelo botão do app); quadros de processadoras reais (testados no Chrome com rotas simuladas). Para o aceite, o Claude foi apontado para `~/.claude` por `CLAUDE_CONFIG_DIR`, o que criou `~/.claude/.claude.json` (só lido quando essa variável existe).

**Entrega**: APK ARM64 offline `dist/apk/mybots-v60.apk` e `.sha256`, **versionCode 60 / 0.38.0**, 44.067.424 bytes, só ABI ARM64. Certificado conferido com `apksigner verify --print-certs`: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK: `fed9ff1e45fe049dea97f53f8b69b450103251c60526e80064c7017bf90c4680`. Nenhuma permissão nova pedida ao Android.

Release pública [v60](https://github.com/AugustodoBRT/Mybots/releases/tag/v60), marcada como a mais recente, com APK e `.sha256`; o APK baixado da Release é idêntico ao local. Tag no commit `7131ce5`; commits sem coautoria de IA (`5e39ba0`, `7131ce5`). **PC atualizado depois da Release**: `scripts/build-desktop.sh` regenerou a interface, compilou e instalou a janela e reiniciou o serviço real em **28/10/2026 às 03:48:03 (Brasília)**; `mybots-pc` **active** (PID 60732) e o celular reconectou às 03:48:06. Emulador, loja de teste e nó isolado encerrados; provas em `.build-tools/emulator-state/v60/`.

## 28/10/2026 — Skills dos bots, placa de vídeo e 30 rodadas (entre a v60 e a v61)

Pedido do usuário antes de seguir as versões: bots que usam **skills** (pasta com `SKILL.md` e scripts) do mesmo jeito no Claude Code e no Codex, a skill `explainer-video` como primeiro uso (vídeos para TikTok e YouTube), GPU para o render e salas com até 30 rodadas. Detalhes de segurança em `docs/seguranca.md` ("Skills dos bots e placa de vídeo").

- **Descoberta** (`lib/agent-skills.cjs`): `~/.agents/skills`, `~/.claude/skills` e `~/.codex/skills`, seguindo links e contando cada pasta real uma vez; `name`/`description` do frontmatter (inclusive valor em várias linhas). O PC responde `agent_skills` pelo link; o supervisor expõe `agent.skills` e só aceita em `bot.skills` caminhos que o PC acabou de listar.
- **Perfil do bot** (celular e janela do PC): seção **Skills** recolhida, com lista (nome, pasta de origem, descrição), chave por skill, "pode melhorar a skill" e **Usar a placa de vídeo**. Padrão: nada ligado.
- **Entrega ao modelo**: índice (nome, descrição, caminho do `SKILL.md`) junto das instruções de ferramentas, a cada turno (`--append-system-prompt` no Claude, `developer_instructions` no Codex). Foi para os runners, e não para `rooms.mjs`, porque assim vale também em conversa privada e em sessão retomada. `--setting-sources ''` e `skip_host_skill_discovery` continuam.
- **Sandbox** (`sandboxFor`): pasta da skill no mesmo caminho absoluto, `--ro-bind` ou `--bind`, depois das pastas escondidas; `/dev/dri` e `/dev/nvidia*` com `--dev-bind` só com a opção ligada. Médio: ler, rodar scripts e gravar (com "pode melhorar") na skill não abrem cartão (`commandInside`).
- **Tempo**: silêncio de até 45 min (era 10) e Bash do Claude até 1 h para bots com skill. `MAX_ROUNDS` 6 → 30; `README.md` corrigido; `lib/agent-skills.cjs` entrou no pacote do supervisor.
- **Testes**: 8 novos em `tests/agent-skills.test.mjs`; suíte inteira **245 de 245**.
- **Aceite real** (supervisor e nó do PC reais, bots no Médio, `explainer-video` com "pode melhorar" e GPU, pedido do vídeo vertical de 30 s da Lua): o **bot Claude** leu o `SKILL.md`, rodou o `setup.sh`, narrou com Kokoro local e entregou `lua_sumiu.mp4` (1080×1920, 29,6 s, h264 com áudio) e os contact sheets, com `gpu: ANGLE (NVIDIA GeForce RTX 3060 Laptop GPU…)` na primeira linha do log do render. O **bot Codex** também leu a skill e chegou ao mp4, mas o sandbox interno do Codex monta o próprio `/dev` e esconde `/dev/dri` e `/dev/nvidia*` (conferido no processo do Edge): **a GPU não chega ao Codex**. Decisão do usuário: com a GPU ligada, o Codex roda em `danger-full-access` (sem disco somente leitura; o bubblewrap do MyBots é o isolamento).

**Entrega (0.38.1 / versionCode 61)**: APK ARM64 offline `dist/apk/mybots-v61.apk` e `.sha256`, 44.077.608 bytes, certificado `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c` conferido com `apksigner verify --print-certs`. SHA-256 do APK: `53d009747314c4f216c556d1cdb838c7c7b1eee53129cf5bdefe5d4bbe6235f5`. É uma versão intermediária entre a v60 e a v61 do plano (a próxima versão do plano continua sendo a v61, agora com versionCode 62). O aceite do Codex com a GPU, depois da decisão do usuário, também chegou ao mp4 (1080×1920, 30 s) com `gpu: ANGLE (NVIDIA GeForce RTX 3060 Laptop GPU…)`.

Release pública [v61](https://github.com/AugustodoBRT/Mybots/releases/tag/v61) (0.38.1), marcada como a mais recente, com APK e `.sha256`; o APK baixado da Release é idêntico ao local. Tag no commit `25ceea7`; commits sem coautoria de IA (`f86c1f0`, `25ceea7`). **PC atualizado**: `scripts/build-desktop.sh` regenerou a interface, compilou e instalou a janela e reiniciou o serviço real em **28/10/2026 às 16:11:47 (Brasília)**; `mybots-pc` **active** (PID 316888).

## 28/10/2026 — v61 (0.39.0): negociar e agir em seu nome

Seção v61 do `PLANO-V54.md`. Por pedido do usuário durante o plano, **não há painel de negociações**; no lugar, a carteira ganhou uma aba própria com os cartões desenhados e a escolha de bots por cartão. A migração do banco é a **11** (o plano dizia 9, mas a 9 e a 10 já tinham saído).

**Negociação (supervisor)** — `supervisor/negotiation.mjs`, tabelas `negotiations` e `negotiation_offers`. O mandato (objetivo, comprar/vender, preço-alvo, teto ou mínimo, canais WhatsApp/OLX/Marketplace/e-mail, prazo, "pode fechar", tom, se se apresenta como assistente) só se cria e edita pelo app (`negotiation.save/cancel/respond`; o PC pareado não alcança). Três ferramentas novas (catálogo de 49 para 52): `negotiation_status`, `negotiation_offer` (declara canal, destinatário, valor e o texto exato antes de enviar) e `negotiation_close`. O supervisor recusa oferta acima do teto/abaixo do mínimo, canal fora do mandato, mandato de outro bot, mandato encerrado ou vencido, oferta com proposta pendente e texto com preço diferente do declarado. O prazo vencido encerra o mandato e recusa a proposta pendente (relógio do supervisor). Fechar dentro do mandato e com permissão fecha; fora do mandato ou sem permissão vira o cartão **Aceitar/Recusar** (entra na lista de decisões, sem "Sempre permitir"); a resposta chega ao bot como nova mensagem. Aceitar não paga: o pagamento segue pela carteira.

**App** — aba **Negociar** no perfil do bot (formulário do mandato, histórico, última oferta e status; tom e "apresentar-se como assistente"); cartão Aceitar/Recusar na tela inicial; o `negotiation_status` devolve ao bot como escrever (nome da pessoa, tom, apresentação; nunca negar ser assistente).

**Carteira com vários cartões** — item **Carteira** na barra de baixo (atalho também em Ajustes). Cada cartão é desenhado (marca por faixa de número, final, nome, validade, apelido; "CONGELADA" quando congelada) e tem **Escolher bots**: só os marcados pagam com ele (`WalletGuard.cardBots`, preferências privadas do app; escolher conta como mudar as regras e invalida reservas anteriores). Até 10 cartões, com apelido opcional. `browser_pay` ganhou o argumento `card` (4 últimos dígitos) para escolher entre os liberados; sem nenhum liberado, recusa. `WalletPolicy.pickCard` concentra a escolha. O cartão único da v60 migrou para a lista **sem nenhum bot liberado** (falha fechada). O extrato mostra o final do cartão usado.

### Testes

- **252/252** (eram 245), zero falhas e zero skips. Novos em `tests/negotiation.test.mjs` (7): limites puros (teto, mínimo, canal, prazo); oferta acima do teto bloqueada e texto com outro preço bloqueado; mandato vencido encerra a negociação (relógio encurtado, sem espera) e recusa a proposta pendente; fechar sem permissão gera o cartão Aceitar/Recusar e Aceitar/Recusar têm o efeito certo e avisam o bot; preço fora do mandato vai à pessoa mesmo com permissão, dentro fecha sozinho; mandato de outro bot e bot sem mandato; tom/apresentação no `negotiation_status`. Ajustados: contagem de ferramentas (52), `user_version` 11, `browser_pay` com `card`. Em `wallet-policy.test.mjs` (Kotlin compilado): escolha de cartão por bot. `tests/native-wallet-guard/run.sh`: bots por cartão e cartão apagado.
- Emulador Android 16 (x86_64), supervisor do celular, **Codex real gpt-6-luna**, bot "Negociador v61" (Acesso total) com mandato de compra (alvo R$ 800, teto R$ 900, WhatsApp/OLX): o bot leu o mandato, teve a oferta de R$ 1.100 **recusada pelo supervisor** ("no máximo R$ 900,00") e declarou R$ 820 com texto que se apresentava como assistente; ao fechar R$ 880 sem permissão apareceu o cartão **Aceitar/Recusar** na tela inicial (capturas em `.build-tools/emulator-state/v61/`); Aceitar fechou o mandato e o bot recebeu a decisão; mandato de venda com prazo de 15 s vencido: oferta recusada pelo prazo. Aba Carteira: o cartão da v60 (final 3831) migrou, apareceu desenhado como cartão, e marcar "Compras v60" em Escolher bots passou a mostrar "Usado por: Compras v60".
- Limites: **não testados no emulador** o cadastro de um segundo cartão pelo diálogo nativo, o pagamento com vários cartões (coberto só pelos testes de `pickCard`/`WalletGuard` e pela compilação), a aba **Negociar** do perfil e o envio real por WhatsApp/OLX/Marketplace (o MyBots confere o que o bot declara; o envio usa as ferramentas de sempre). O botão de adicionar cartão foi encolhido depois do APK do emulador. O supervisor roda no Termux; um bot Livre com shell poderia, em tese, editar o banco (limite documentado em `seguranca.md`).

### Entrega

APK ARM64 offline: `dist/apk/mybots-v62.apk` e `.sha256`, **versionCode 62 / 0.39.0**, 44.123.392 bytes, só ABI ARM64. Certificado conferido com `apksigner verify --print-certs`: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK: `6fd5838b9d522d6f1da1eb7999e36ba396c409ec97342902194514c5877906c3`. Nenhuma permissão nova pedida ao Android.

Release pública [v62](https://github.com/AugustodoBRT/Mybots/releases/tag/v62) (0.39.0), marcada como a mais recente, com APK e `.sha256`; o APK baixado da Release é idêntico ao local. Tag no commit `859b4a7`; commit sem coautoria de IA. **PC atualizado depois da Release**: `scripts/build-desktop.sh` regenerou a interface, compilou e instalou a janela e reiniciou o serviço real em **28/10/2026 às 16:53 (Brasília)**; `mybots-pc` **active** (PID 393274). Emulador encerrado; provas em `.build-tools/emulator-state/v61/`. O diretório `output/` preexistente ficou fora dos commits.

## 28/10/2026 — 0.39.1 (versionCode 63): Livre sem perguntar no celular e carteira mais livre

Pedido do usuário depois da v61: um bot Livre pedia permissão a cada app aberto, toque e volta, e a carteira exigia lojas e categorias.

- **Livre**: "Tocar e digitar em outros apps" e "Abrir apps no celular" saíram da lista "Sempre perguntar" (`FREE_ASK_RETIRED`); uma lista salva que ainda os traga é filtrada no supervisor e no app (a cópia do app não restaura mais esses itens). Pela leitura do código esses dois itens já vinham desligados por padrão, então o cartão que o usuário via vinha da lista dele; se ainda aparecer algum cartão no celular, o próximo passo é ver qual título ele mostra. Seguem pedindo só o que a pessoa ligar na lista (por exemplo, preencher códigos) e a carteira.
- **Carteira**: lojas permitidas e categorias podem ficar vazias (qualquer loja https); continuam obrigatórios os três limites e valem as lojas proibidas, o total da página, o cartão liberado por bot e o congelamento. "Pagar com a carteira" segue ligado por padrão na lista do Livre (dinheiro); desligue-o na lista para o bot comprar sem cartão de aprovação.
- **Testes**: 252/252. `free.test.mjs` (lista antiga com os itens aposentados nunca pergunta; abrir app e tocar sem cartão) e `wallet-policy.test.mjs` (Kotlin compilado: listas vazias liberam, proibidas e limites continuam). Não houve rodada nova no emulador: o editor de regras (diálogo nativo) e o Livre no celular real não foram exercitados.
- **Entrega**: APK ARM64 offline `dist/apk/mybots-v63.apk`, **versionCode 63 / 0.39.1**, 44.123.628 bytes, certificado `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c` conferido com `apksigner`. SHA-256: `f1a984f72be9091963815f9c17f396587959e28925fde6a160b7e5321614967a`.
Release pública [v63](https://github.com/AugustodoBRT/Mybots/releases/tag/v63) (0.39.1), a mais recente; o APK baixado é idêntico ao local. Commits sem coautoria de IA. **PC atualizado depois da Release**: `scripts/build-desktop.sh` em **28/10/2026 às 17:25 (Brasília)**; `mybots-pc` **active** (PID 432568).

## 28/10/2026 — v62 (0.40.0, versionCode 64): acabamentos que fazem diferença

Seção v62 do `PLANO-V54.md`, na ordem combinada com o usuário: ações na mensagem, busca, fila, streaming, notificação e modelo reserva. Migração do banco **12** (índices FTS5; `CREATE ... IF NOT EXISTS`, carga inicial que limpa o índice antes, então rodar de novo não duplica).

- **Ações na mensagem** (segurar): Copiar, Responder citando (prefixo `> …`), Fixar/Desafixar (`message.pin`, campo `pinned` na mensagem, marca "Fixada") e Reenviar (só suas mensagens, conversa privada e sala). Componentes novos `MessageActions.js` e `Search.js`; o `Message.js` ficou igual (o snapshot de renderização não mudou), o gesto está num envoltório `Actionable`.
- **Busca**: `chat.search` sobre `messages_fts` e `room_messages_fts` (FTS5, `unicode61 remove_diacritics 2`, última palavra como prefixo, consulta tratada como palavras). Lupa na Início; filtro "só fixadas". Resultado abre o bot ou a sala.
- **Fila**: `queue.pause` (pausa por bot, no banco; a tarefa em andamento termina e nada novo começa), item da fila mostra o texto e o X cancela (`task.cancel`), `task.steer` ("Corrigir rumo": para a tarefa em andamento, a instrução entra na frente e retoma a mesma sessão; a pausa não a segura; só conversa privada). Cartão **Fila** no chat.
- **Streaming**: `lib/stream-batch.cjs` (lotes de 32 ms, o primeiro vai na hora), Claude com `--include-partial-messages` só quando há quem ouça, Codex por itens (a resposta aparece ao terminar o item). Evento `message.draft` (não sequenciado, texto completo, idempotente) até o app e a janela do PC; o rascunho some quando a mensagem final entra. Funciona também pelo link do PC.
- **Notificação**: bot que avisa ganha **Responder** (RemoteInput → `POST /device/notification-action`, vira `chat.send`); pedido de aprovação ganha **Aprovar/Recusar** (uma vez, nunca "sempre", com `actionHash`; aparelho destravado no Android 12+; aviso some quando a aprovação é respondida em outro lugar). Pagamento, senha, código, terminal, habilidade, upload, desktop, Chrome principal, negociação, resumo longo (>600) ou com argumentos ocultos só abrem o app (`noticeable`, conferido de novo no supervisor). Detalhes em `docs/seguranca.md`.
- **Modelo reserva**: "Se o limite acabar" no perfil (`bot.fallback`, só de outra IA). Erro de limite/cota na conversa privada refaz o turno com a outra IA, com o histórico, mesmo bot (nível, concessões, "Sempre perguntar"), mensagem marcada "Reserva", sessão da reserva nunca gravada e a do bot apagada, uso e limites no provedor que respondeu.

### Testes

- Suíte inteira: **270 de 270** (eram 252; 18 novos), zero falhas e zero skips. Novos: `search.test.mjs` (3: busca em chats e salas sem acento, índice acompanha edição e apagar, migração rodando duas vezes, fixar), `queue-control.test.mjs` (4: pausa, cancelar item, corrigir rumo na frente e na mesma sessão, correção não presa pela pausa), `streaming.test.mjs` (4: lotes, Claude com mensagens parciais só com ouvinte, supervisor, store), `fallback.test.mjs` (4: sem reserva, com reserva e histórico, sem ampliar acesso, reserva inválida) e 3 em `access.test.mjs` (Aprovar/Recusar por HTTP, bloqueios, Responder). Ajustados `user_version` 12 (2 testes) e a lista do teste de referências soltas.
- **Emulador** (Android 16 x86_64, Codex real gpt-6-luna, `.build-tools/emulator-state/v62/`): resposta aparece como rascunho e some ao concluir; busca achou "semáforo" digitando "semaforo" (`busca.png`); segurar a mensagem abriu Copiar / Responder citando / Fixar e Fixar mostrou "Fixada" (`segurar-assistente.png`, `fixada.png`); cartão **Fila** com Corrigir rumo, Pausar e o X (`fila.png`); Corrigir rumo com Codex real em tarefa em andamento (`corrigir-rumo.txt`): a tarefa longa foi interrompida e a instrução respondida na frente; pausa segurou o item enquanto o resto da fila esperava, e retomar liberou; **Responder** da notificação chegou ao bot como mensagem (`notificacao.png`, `responder-digitando.png`); **Aprovar** de um bot Médio pela notificação: "Ação autorizada uma vez" e o bot respondeu "Vi 9 notificações recentes" (`aprovar4.png`).
- **Não testado**: modelo reserva no emulador (o Claude não está instalado nele; o fluxo está nos testes automáticos com runners simulados); o botão **Recusar** e o cancelamento do aviso pela tela (cobertos pelos testes HTTP); tocar em "Corrigir rumo" e enviar pela interface (o `input text` do adb não digitou no campo; o fluxo foi provado pela RPC com Codex real e o cartão foi visto na tela); Reenviar e Responder citando na tela; a busca e o rascunho na janela do PC; o rascunho com Claude real (testado só com um Claude simulado que emite `stream_event`); salas (rascunho por bot está no código e no teste da store).
- Limites conhecidos: com o Codex o "ao vivo" é por itens, então respostas curtas aparecem quase junto com o fim; Corrigir rumo interrompe e retoma (não dá para injetar texto num turno em andamento), e o que a IA já tinha escrito e não gravou na sessão se perde (a resposta do teste foi "Nenhuma." para "quantas seções você já tinha começado"); o modelo reserva e Corrigir rumo não valem em sala.

### Entrega da v62

APK ARM64 offline `dist/apk/mybots-v64.apk` e `.sha256`, **versionCode 64 / 0.40.0**, 44.150.980 bytes. Certificado conferido com `apksigner verify --print-certs`: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK: `21c511a67efc348f8980e5fa0b62f4f501a71f56375dbb1489c787926f2d2889`. Nenhuma permissão nova pedida ao Android (o receptor das ações da notificação não é exportado).

Release pública [v64](https://github.com/AugustodoBRT/Mybots/releases/tag/v64) (0.40.0), a mais recente, com APK e `.sha256`; o APK baixado da Release é idêntico ao local. Commit `aacba32`, sem coautoria de IA. **PC atualizado depois da Release**: `scripts/build-desktop.sh` em **28/10/2026 às ~18:12 (Brasília)**; `mybots-pc` **active**. Provas e capturas em `.build-tools/emulator-state/v62/`. O diretório `output/` preexistente ficou fora dos commits.

## 29/10/2026 — v63 parte 1 (0.41.0, versionCode 65): fundação e rostos

Seção v63 do `PLANO-V54.md`, parte 1, com o plano aprovado pelo usuário antes de codar. A v62 foi aceita pelo usuário no início da sessão.

**Gerador** — `lib/face.mjs`, sem DOM: o código do `laboratorio-de-bots.html` (aba Rostos) foi portado sem mudar o resultado; `tests/face.test.mjs` extrai o código do próprio HTML e compara **célula a célula** (12 sementes × 7 estados × 6 instantes). `makeFace(semente, peças)`: a esquisitice vem da semente (não há barra); peças fixas (cabeça, textura, olhos, boca, topo) mudam só o campo escolhido. Também: `encodeFrame` (quadro em texto, 6 caracteres por célula), `stillOf` (quadro parado calmo, sem piscar nem sorrir) e `layout` (a cabeça cabe numa caixa quadrada; caracteres de verdade só com célula ≥ 8 px).

**Risco técnico** (provas em `.build-tools/emulator-state/v63a/`: `medicoes.txt`, `medir.sh`). Emulador Android 16 x86 com vídeo por software, tela de teste temporária (removida) que rola sozinha; linha de base: 1 bot, atraso médio do JS 9 ms.

| 30 bots, 54 px | atraso médio | ticks lentos |
|---|---|---|
| nativo, parados | 9,0 ms | 0 |
| nativo, 8 animados | 9,6 ms | 1 |
| nativo, 30 animados | 17,3 ms | 38 |
| SVG, 8 animados | 10,4 ms | 13 |
| SVG, 30 animados | 22,5 ms | 37 (77% dos quadros ruins) |
| `Text` por linha, 30 animados | 34 ms | pico de 409 ms; 91 quadros desenhados |

Rosto grande (330 px): os três ficam na linha de base no JS. **Escolha**: view nativa Kotlin (`FaceView`/`FacePainter`) que só pinta o quadro em texto de `lib/face.mjs`; até 8 rostos animam por vez a 8 quadros por segundo (`FaceArt.js`), o resto da lista usa um quadro calmo guardado; respeita "reduzir movimento". No PC (web) fica o SVG até a parte 3. Fonte monoespaçada só com os caracteres usados: `BotGlyphs.ttf` (25 KB, convertida do woff2 do laboratório). Com os 30 bots reais do emulador, rolar a Home deu mediana de 38 ms por quadro (23% de quadros ruins pelo critério do Android): é o piso do emulador sem GPU, da mesma ordem das medições com 1 bot; **não foi medido em celular real**.

**Widget, atalhos e notificação**: o supervisor gera um quadro parado (`stillOf`) e o Kotlin só pinta. O resumo do widget (`/device/widget`) leva `still` (112 px), `big` (192 px) e `brand`; os atalhos de compartilhar recebem o quadro do JS; os avisos dos bots levam `face` e usam o rosto como imagem da notificação (`notificacao-rosto.png`). `BotFace.kt` (avatar antigo) foi apagado. A animação em quadros do widget saiu: agora é um quadro parado, como combinado.

**Tema** — `mobile/palettes.js` (sem React, testável) e `theme.js`: escuro com preto `#000000` de verdade, claro quente e laranja `#FF9F1C` (escuro) / `#A85600` (claro) como única cor de destaque; `C.mint` sumiu (186 usos viraram `C.accent`; os de "tudo certo" viraram `C.good`). `C` é reescrito no lugar por `setTheme` e os estilos são recriados (`themed()`), então a troca vale na hora, sem reiniciar (comprovado no emulador, `home-claro.png`). A preferência (Escuro, Claro, Seguir o sistema; padrão Escuro) fica em `person.theme` no supervisor e aparece em Ajustes > Aparência. No PC, `document.body` e a barra de rolagem seguem o tema (`paintPage`). Android: tema da janela claro/escuro (`values-night`), `userInterfaceStyle` automático.

**`bot.face`** — `{ seed, color, pieces }`, validado no supervisor (`validFace`), sem tabela nova; bots antigos usam o nome como semente e as 4 cores antigas continuam. `BotAvatar` virou o rosto em todo lugar (lista, chat, salas, Ajustes, atividade, widget, atalhos, notificações). No perfil: 8 cores e "Sortear outro rosto" no lugar das 4 formas (o seletor de peças fica para a parte 2).

**Telas** — Home nova (menu, marca, chip de modo, saudação com resumo, aprovações, Salas, Seus bots em linhas planas com rosto e estado em palavras, barra de comando flutuante), gaveta lateral (Conversas, Atividade, Carteira, Rotinas, Negociações, Ajustes; ponto laranja quando algo espera), listas de Rotinas e Negociações que levam ao perfil do bot na aba certa (`initialTab`), e `@bot tarefa` na busca (abre a conversa com o texto no campo; não envia sozinho). A barra de abas e a faixa "Hoje" saíram. Conversa e sala mantêm todas as ações (rosto, cores e balão do usuário mudaram). Listas de ações antes e depois: `acoes-antes.md` e `acoes-depois.md`; nada sumiu, a faixa "Hoje" virou texto e a aprovação continua na Home (a regra "aparece uma vez" fica para a parte 2, junto com a tela de aprovação).

### Testes
- Suíte inteira (`npm test`): **286 de 286** (eram 270; 16 novos), zero falhas e zero ignorados. Novos: `face.test.mjs` (6: idêntico ao laboratório, determinismo, cada peça muda só o que deve, 7 estados, "do mal" sozinho, tons nos dois temas), `face-bot.test.mjs` (6: validação do rosto, criar/atualizar/recusar, cores antigas, quadro parado do widget e da notificação, cabeça cabe na caixa, resumo do widget) e `theme.test.mjs` (4: escolha do tema, preto de verdade, contraste AA 4,5:1 de todos os textos sobre todas as superfícies nos dois temas, rostos com 3:1). O teste de contraste achou dois problemas reais (cinza fraco no escuro, laranja claro no claro), corrigidos. `usage.test.mjs` cobre `person.update` com tema.
- Emulador (Android 16 x86, `.build-tools/emulator-state/v63a/`): Home escura e clara (`home-final.png`, `home-claro.png`), gaveta, Rotinas, conversa com o rosto animando, `@Teste cheque o prazo` → conversa com o texto no campo (`busca-tarefa.png`, `tarefa-no-chat.png`), segurar a mensagem (`segurar.png`), notificação de rotina com o rosto e o botão Responder (`notificacao-rosto.png`).
- **Não testado**: tela Negociações; botão Reenviar e fila na tela nova; resposta ao vivo com o rosto novo; widget e atalhos de compartilhar no launcher (a geração do quadro está em testes e o Kotlin compilou, mas não vi o widget na tela); janela do PC com o rosto em SVG (só compilada pela exportação web); tema Seguir o sistema (a regra tem teste, não mexi no tema do Android); rostos em celular real e desempenho real; aparelho com "reduzir movimento".
- Limites conhecidos: no tema claro as cores de tipo de arquivo (PDF, DOC…) e dos gráficos continuam as do escuro (não passam por AA); rótulos em maiúsculas com espaçamento ainda existem em Ajustes, Atividade e perfil (parte 2); a faixa de aprovação aparece na Home e no chat.

### Entrega da v63 parte 1
APK ARM64 offline `dist/apk/mybots-v65.apk` e `.sha256`, **versionCode 65 / 0.41.0**, 44.238.812 bytes, só ARM64. Certificado conferido com `apksigner verify --print-certs`: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK: `b715b6be042ef724fec16e17c3ffbd30c37281b023af5ecfce5ddb0bc2b2f30c`. Nenhuma permissão nova pedida ao Android. Capturas em `docs/screenshots/v63a-*.png` e provas em `.build-tools/emulator-state/v63a/`.
Release pública [v65](https://github.com/AugustodoBRT/Mybots/releases/tag/v65) (0.41.0), a mais recente, com APK e `.sha256`; o APK baixado da Release é idêntico ao local. Commit `e0fe18e`, sem coautoria de IA. **PC atualizado depois da Release**: `scripts/build-desktop.sh` em **29/10/2026 às 01:42 (Brasília)**; `mybots-pc` **active** (PID 48443). Emulador e daemons do Gradle encerrados; o diretório `output/` e as pastas `personagens-*` preexistentes ficaram fora dos commits.

## 29/10/2026 — v63 parte 2 (0.42.0, versionCode 66): resto do celular

Seção v63 do `PLANO-V54.md`, parte 2, depois do aceite da parte 1 pelo usuário.

**Ajustes por categorias** (`components/Settings.js`): lista com busca (`settings-search.js`, sem acento nem maiúsculas) e uma página por categoria: **Conta e IA** (seu nome, Aparência, e-mail, conectores da conta, apps), **Bots** (lista que abre o perfil e Novo bot), **Celular** (tela apagada, widget, notificações; no PC o pareamento), **Computador**, **Senhas e carteira**, **Backup e diagnóstico** e **Sobre** (versão, atualização, privacidade). Todos os painéis antigos continuam, só mudaram de lugar. **Senhas guardadas** é uma tela própria (`components/Passwords.js`): busca por site ou usuário, agrupada por site (`password-groups.js`) numa `SectionList` que renderiza uma tela por vez; o resumo "1003 senhas · 30 bots com acesso" aparece na lista de categorias. O painel antigo `PasswordsPanel` saiu.

**Criar bot** (`components/NewBot.js`, `FacePicker.js`): 3 passos. Rosto (nome, rosto grande com caracteres de verdade, **Sortear** e **Montar** com cabeça, textura, olhos, boca e topo, 8 cores), jeito e acesso (modelos, personalidade, inteligência, onde vive, os 4 níveis; o botão fica no fim do conteúdo, não cobre o Médio) e primeira mensagem (fica no campo da conversa). Livre é aplicado depois da criação com o aviso de sempre. O mesmo seletor está no perfil, em "Rosto". Perfil: as 5 abas cabem na largura (ícone acima do texto), rótulos em frase normal.

**Uma decisão aparece uma vez**: a Atividade só conta as decisões e leva à tela inicial; Aprovar e Recusar ficam na Home e no chat. O botão do cartão de aprovação passou de "Permitir" para "Aprovar". **Texto**: todos os rótulos em maiúsculas com espaçamento das telas do celular viraram frase normal (Ajustes, Atividade, perfil, Negociar, navegador do bot, cartão de aprovação, selo "Congelada").

### Testes
- Suíte inteira (`npm test`): **294 de 294** (eram 286; 8 novos), zero falhas e zero ignorados. Novos: `settings.test.mjs` (4: busca dos ajustes, agrupar senhas, resumo, mil senhas agrupam e filtram em menos de 200 ms), `ui-rules.test.mjs` (3: nada em inglês, sem maiúsculas espaçadas, faixa lateral, gradiente ou barra de abas nas telas novas) e 1 em `face-bot.test.mjs` (criação como o assistente faz, com todos os níveis e locais).
- **Emulador** (Android 16 x86, `.build-tools/emulator-state/v63a/`, capturas em `docs/screenshots/v63b-*.png`): Ajustes e categorias nos dois temas; **1.003 senhas** (1.000 semeadas com um gancho temporário de teste, removido) abrem agrupadas e rolam com mediana de 32 ms por quadro e 21% de quadros ruins (`p2-senhas-rolando.txt`), contra 38 ms e 23% da Home com 30 bots no mesmo emulador sem GPU; assistente de novo bot nos 3 passos até criar o bot Zeca (rosto e cor gravados, primeira mensagem no campo); Sortear e Montar; perfil com as 5 abas; Carteira.
- **Não testado**: pesquisar nos Ajustes e na lista de senhas digitando; Adicionar e Importar senha pela tela nova; Conta e IA, Bots, Celular, Computador, Backup e Sobre abertos na tela (o código reaproveita os painéis; só abri Senhas e carteira); criar bot com Livre, Pouco acesso e Acesso total, e com Computador ou Onde estiver; o botão Aprovar e o contador da Atividade; modelos Faculdade e Google no assistente; Rotinas e Negociações (lista) com dados; perfil de bot antigo salvando o rosto; a janela do PC; celular real.
- Limites conhecidos: no tema claro os dentes brancos do rosto quase somem (a paleta clara é a do laboratório, mantida); senhas semeadas com `bots: []` aparecem como "bot apagado" (artefato do teste, a lista real usa `null` para todos); a janela do PC ainda usa o layout estreito (parte 3).

### Entrega da v63 parte 2
APK ARM64 offline `dist/apk/mybots-v66.apk` e `.sha256`, **versionCode 66 / 0.42.0**, 44.264.204 bytes, só ARM64. Certificado conferido com `apksigner verify --print-certs`: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK: `bd02ca40754476cf6e1875a4971e5484194fd78f5372a360d5b6b1817d2f42c3`. Nenhuma permissão nova pedida ao Android.
Release pública [v66](https://github.com/AugustodoBRT/Mybots/releases/tag/v66) (0.42.0), a mais recente, com APK e `.sha256`; o APK baixado da Release é idêntico ao local. Commit `33e0ec7`, sem coautoria de IA. **PC atualizado depois da Release**: `scripts/build-desktop.sh` em **29/10/2026 às 02:22 (Brasília)**; `mybots-pc` **active** (PID 92235). Emulador e daemons do Gradle encerrados; o diretório `output/` e as pastas `personagens-*` preexistentes ficaram fora dos commits.

## 29/10/2026 — v63 parte 3 (0.43.0, versionCode 67): a janela do PC

Seção v63 do `PLANO-V54.md`, parte 3, depois do aceite da parte 2 pelo usuário. Estrutura do plano, sem base do Stitch.

**`components/DesktopShell.js`** (substitui `DesktopShell`, `SideRow`, `DeskWelcome` e `TodayPanel` de `shared.js`):
- **Barra de ícones** de 56 px: Conversas, Atividade (ponto laranja quando algo espera), Rotinas e Negociações (as mesmas listas do celular); embaixo os limites do plano em anéis (Claude e Codex, da janela de 5 horas), Ajuda (atalhos) e Ajustes. A **Carteira** não aparece: cartões e senhas ficam no cofre do Android.
- **Lista de conversas** (300 px, divisória que se arrasta de 240 a 440): busca que abre o Ctrl+K, seção Salas recolhível, uma linha por bot ou sala (rosto com estado e animação, nome, prévia de uma linha, hora, ponto de não lido), menu de clique direito no bot (abrir, perfil), rodapé com o estado do celular. Sem cartões, saudação nem aprovações. Menos de 900 px: só os rostos.
- **Abas** no alto, uma por conversa aberta, voltar e avançar, chip do modelo, **Abrir navegador** (liga o painel do navegador ao vivo que já existia na conversa), **Perfil** e **Aprovações** (painel direito, fechado por padrão, com decisões, pendências, próximas rotinas e o que os bots fizeram). O cabeçalho da conversa perdeu os botões que as abas já têm.
- **Sem conversa aberta**: o rosto grande do bot mais ativo (com caracteres de verdade, num canvas na web), "Boa noite, Augusto.", "3 trabalhando. 1 espera você.", a aprovação pendente como bloco simples e três ações discretas (Novo bot, Nova sala, Buscar).
- **Teclado**: Ctrl+K (buscar e trocar, setas e Enter), Ctrl+N (novo bot), Esc (fecha janela, painel, menu). Clique direito na mensagem abre copiar, citar, fixar e reenviar.
- **Conversa** numa coluna de 760 px, respostas sem balão, Fila logo acima do campo. **Anexos**: o ＋ e arrastar arquivos para a janela (até 5 arquivos e 2,5 MB, pelo mesmo `chat.send` do celular).
- **Ajustes em duas colunas** (categorias à esquerda; as que só fazem sentido no celular não aparecem) e **Atividade em três colunas** (Precisa de você, Em andamento, Concluído hoje) em `Settings.js` e `Activity.js`. O assistente de novo bot fica numa coluna de 680 px.
- **Rosto na web**: `FaceArt` ganhou um painter de canvas (como o laboratório), com a fonte `BotGlyphs` carregada pelo app; o SVG fica só de reserva.

### Testes
- Suíte inteira (`npm test`): **295 de 295** (eram 294; 1 novo), zero falhas e zero ignorados. Novo: `tests/desktop-window.test.mjs`, que exporta a interface web, sobe um supervisor de verdade com 3 bots e abre a janela no Chrome (Playwright): saudação e ações, barra de ícones, lista, aba por conversa, painel que começa fechado e fecha com Esc, anexo pelo botão e recusa de arquivo acima do limite, Ctrl+K e Enter, Ctrl+N, Ajustes em duas colunas sem Senhas e carteira, Atividade em três colunas, janela de 860 px só com rostos, e nenhum erro no navegador. `ui-rules.test.mjs` passou a cobrir `DesktopShell.js` e `Activity.js`.
- Capturas em `.build-tools/emulator-state/v63c/pc-*.png` (início, conversa, painel, Ctrl+K, menu da mensagem, Ajustes, Atividade, novo bot, janela estreita, tema claro) com o roteiro de `.build-tools/pc-shots.mjs`; cópias em `docs/screenshots/v63c-*.png`.
- **Não testado**: o serviço e a janela real (Tauri) já instalados, só o mesmo código no Chrome; o navegador ao vivo do bot e o botão "Abrir navegador" com um bot de verdade; uma aprovação pendente de verdade no painel e na tela inicial; a sala aberta na janela nova; Rotinas e Negociações com dados; Esc fechando cada diálogo; anéis de limite com o Claude conectado; o celular (o código novo só mexe nele em `Chat.js`, `FaceArt.js` e `App.js`, e nada disso foi aberto num aparelho nesta rodada).
- **Não feito** (do plano): "Atualização pronta · Reiniciar" no pé da lista (o PC se atualiza por `build-desktop.sh`, sem aviso na janela); perfil do bot em página larga com categorias à esquerda (continua no diálogo com abas no alto); divisórias arrastáveis além da da lista (o painel de navegador e o de Aprovações têm largura fixa).

### Entrega da v63 parte 3
APK ARM64 offline `dist/apk/mybots-v67.apk` e `.sha256`, **versionCode 67 / 0.43.0**, 44.292.548 bytes, só ARM64. Certificado conferido com `apksigner verify --print-certs`: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK: `b430be2d1f87e8f0534a11895a1406298e3cd5a4585cb94cc38b1e9040cf0fa3`. Nenhuma permissão nova pedida ao Android.
Release pública [v67](https://github.com/AugustodoBRT/Mybots/releases/tag/v67) (0.43.0), a mais recente, com APK e `.sha256`; o APK baixado da Release é idêntico ao local. Commit `654cea5`, sem coautoria de IA. **PC atualizado depois da Release**: `scripts/build-desktop.sh` em **29/10/2026 às 03:15 (Brasília)**; `mybots-pc` **active** (PID 164592); a interface instalada contém a janela nova. Emulador e daemons do Gradle encerrados; o diretório `output/` e as pastas `personagens-*` preexistentes ficaram fora dos commits.

A v63 (design novo) está completa nas três partes (0.41.0, 0.42.0 e 0.43.0).

## 29/10/2026 — 0.43.1 (versionCode 68): páginas inteiras e símbolos das IAs na janela do PC

Pedido do usuário depois de usar a 0.43.0: as opções da barra da esquerda (Atividade, Rotinas, Negociações, Ajustes) abriam numa janelinha, e as telas ficavam espremidas; o certo é preencher a janela e manter a barra à esquerda para navegar. Os limites das IAs no pé da barra quase não se viam, e não precisavam do nome: só o símbolo do Codex ou do Claude.

- **Páginas inteiras** (`DesktopShell.js`, `page`/`onPage`/`pages`): clicar num ícone troca a janela toda (a lista de conversas sai) e a barra fica; o ícone da página aberta fica marcado e **Conversas** volta. Ajustes (`SettingsSheet inline`, categorias à esquerda e o conteúdo ao lado), Atividade (`ActivityPage`, três colunas na largura da janela) e Rotinas e Negociações (`inline` em `Lists.js`) deixaram de ser diálogos no PC; no celular continuam folhas.
- **Limites**: o anel ficou maior (46 px) com o símbolo da IA dentro (a rosácea do Codex e o sol de raios do Claude, desenhados em SVG) e a porcentagem livre embaixo; fica vermelho abaixo de 15%. A barra ganhou largura (64 px) e os ícones ficaram maiores.
- **Testes**: suíte inteira (`npm test`) **295 de 295**, zero falhas e zero ignorados. `desktop-window.test.mjs` agora confere que as páginas ocupam a janela (a lista some, não há botão de fechar, o conteúdo começa além da coluna de categorias, a terceira coluna da Atividade usa a largura), que a barra continua em todas, que Rotinas e Negociações abrem, que o limite aparece como "Codex: N% livre" sem o nome escrito e que Conversas volta.
- **Não testado**: o símbolo do Claude (o roteiro só tem limites do Codex); a janela instalada de verdade; telas de celular (nada mudou nelas além do código compartilhado).

### Entrega da 0.43.1
APK ARM64 offline `dist/apk/mybots-v68.apk` e `.sha256`, **versionCode 68 / 0.43.1**, 44.295.204 bytes, só ARM64. Certificado conferido com `apksigner verify --print-certs`: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK: `03d7a82183f526c787a2844fe4d0d65c7b63bb047af7ff3c9c497384f0217d48`. Nenhuma permissão nova pedida ao Android.
Release pública [v68](https://github.com/AugustodoBRT/Mybots/releases/tag/v68) (0.43.1), a mais recente, com APK e `.sha256`; o APK baixado da Release é idêntico ao local. Commit `eb70d2d`, sem coautoria de IA. **PC atualizado depois da Release**: `scripts/build-desktop.sh` em **29/10/2026 às 03:29 (Brasília)**; `mybots-pc` **active** (PID 181165); a interface instalada foi gerada às 03:28 e traz a janela nova. O diretório `output/` e as pastas `personagens-*` preexistentes ficaram fora dos commits.

## 29/10/2026 — 0.43.2 (versionCode 69): Atividade em painel, gráfico de linha e gasto em dólar por bot

Pedido do usuário depois de ver a Atividade da 0.43.1 na tela inteira do PC (1835 px): ainda espremida (três colunas, a do meio com tudo e rolando), o gráfico devia ser de linha e não de colunas, mostrar também o gasto em dólar, e a lista de bots devia trazer o gasto individual de cada um.

- **Layout** (`Activity.js`): painel em duas áreas. À esquerda (a maior): os limites dos planos lado a lado, o gasto da semana e o gasto de cada bot; à direita: Precisa de você, Em andamento e Concluído hoje, com rolagem própria. No celular a mesma informação desce numa coluna só.
- **Gráfico de linha** (`Usage.js`, `UsageChart`, SVG): um ponto por dia com o valor em dólar sobre ele, grade e eixo em dólar, e embaixo o dia e os tokens. Mostra o total da semana em dólar e em tokens. Sem colunas.
- **Dólar** (`lib/pricing.mjs`, `Database.usage()`): o supervisor calcula o custo de cada resposta (entrada nova, entrada em cache e saída, por milhão de tokens, pelo modelo) e soma por bot (hoje, semana, mês) e por dia (`usage.bots[id].cost`, `usage.days[].cost`). É uma **estimativa de equivalente em API** (assinatura não cobra por token), e a tela diz isso. Preços de referência (achados em listas públicas de fontes secundárias, que divergem em alguns itens; a página oficial não apareceu na busca): Opus 5.5 US$ 4/20, Sonnet 5.5 US$ 2/10, Haiku 5.5 US$ 0,10/0,50, Codex gpt-6.1-sol US$ 2/10 (cache US$ 0,10), com cache do Claude a 10% da entrada. Modelos sem preço próprio (Fable, Luna…) usam o principal do provedor. A criação de cache do Claude é cobrada como entrada normal (pequena subestimativa). **Confira os preços em `lib/pricing.mjs` antes de confiar nos valores.**
- **Gasto individual**: todos os bots aparecem, ordenados pelo gasto da semana, com dólar da semana, barra de participação, respostas, tokens processados (com % em cache), tokens escritos e o dólar de hoje; quem não respondeu mostra "Nenhuma resposta nesta semana".
- **Testes**: suíte inteira (`npm test`) **298 de 298**, zero falhas e zero ignorados. Novos: `pricing.test.mjs` (3: conta de entrada, cache e saída; preço do provedor para modelo desconhecido; o supervisor soma por bot e por dia) e a janela do PC agora confere o gráfico como linha com valores em dólar, o título "Gasto de cada bot" com todos os bots e a posição das duas áreas. Capturas em `docs/screenshots/v63c-pc-6-atividade-pagina.png` (1840 px).
- **Não testado**: a Atividade nova no celular (o código é o mesmo, mas não abri o emulador); gastos reais com Claude (só linhas simuladas); preços exatos (ver acima).

### Entrega da 0.43.2
APK ARM64 offline `dist/apk/mybots-v69.apk` e `.sha256`, **versionCode 69 / 0.43.2**, 44.301.800 bytes, só ARM64. Certificado conferido com `apksigner verify --print-certs`: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK: `ef18320633ca6b94289efc7ea4741f8b3d7e34fe130bbb2b13687961ae0ffaac`. Nenhuma permissão nova pedida ao Android.
Release pública [v69](https://github.com/AugustodoBRT/Mybots/releases/tag/v69) (0.43.2), a mais recente, com APK e `.sha256`; o APK baixado da Release é idêntico ao local. Commit `1b33178`, sem coautoria de IA. **PC atualizado depois da Release**: `scripts/build-desktop.sh` em **29/10/2026 às 03:42 (Brasília)**; `mybots-pc` **active** (PID 197099); a interface instalada contém o painel novo ("Gasto de cada bot"). O diretório `output/` e as pastas `personagens-*` preexistentes ficaram fora dos commits.

## 29/10/2026 — 0.43.3 (versionCode 70): Atividade não mostra zero quando o celular é antigo

Achado do usuário na janela do PC: a Atividade da 0.43.2 mostrava **US$ 0,00** no total, no gráfico e em todos os bots, apesar de haver 15,3 mi tokens de uso. **Causa**: a janela do PC já era a nova, mas o supervisor que roda no celular ainda era o da versão anterior (ele só muda quando o app do celular é atualizado) e não manda o custo; a tela tratava o campo ausente como zero. Conferi que o pacote do supervisor do APK 0.43.2 leva `lib/pricing.mjs` e o cálculo, então atualizar o app do celular resolve o dado real.
- **Correção na tela** (`Usage.js`): se o supervisor não manda o custo (`hasCost`), o gráfico passa a mostrar tokens por dia, o total vira "N mi tokens" com "≈ US$ X estimados", cada bot ganha um valor estimado aqui com o preço do modelo principal do provedor (marcado com "≈") e um aviso em âmbar diz que o celular está numa versão anterior e que atualizar o app mostra o dia a dia em dólar. Nunca mais "US$ 0,00" por falta de dado.
- **Teste**: `desktop-window.test.mjs` ganhou o caso do celular antigo (o supervisor de teste passa a omitir o custo): confere o título "Uso nos últimos 7 dias", o aviso, o "≈ US$" nos bots, o gráfico em tokens e que não aparece fileira de "US$ 0,00".
- **Não testado**: com o celular real (conferido só simulando o supervisor antigo); o dólar real depois de atualizar o app (conferir ao abrir a Atividade depois da atualização).

### Entrega da 0.43.3
APK ARM64 offline `dist/apk/mybots-v70.apk` e `.sha256`, **versionCode 70 / 0.43.3**, 44.305.576 bytes, só ARM64. Certificado conferido com `apksigner verify --print-certs`: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK: `7378b6ede949b5bca40e4de22c846ce06c0867891fa0eac54d87fe852b47f396`. Suíte: 298 de 298. Nenhuma permissão nova pedida ao Android.
Release pública [v70](https://github.com/AugustodoBRT/Mybots/releases/tag/v70) (0.43.3), a mais recente, com APK e `.sha256`; o APK baixado da Release é idêntico ao local. Commit `915d59e`, sem coautoria de IA. **PC atualizado depois da Release**: `scripts/build-desktop.sh` em **29/10/2026 às 03:54 (Brasília)**; `mybots-pc` **active** (PID 212572); a interface instalada traz o aviso do celular antigo. O diretório `output/` e as pastas `personagens-*` preexistentes ficaram fora dos commits.

## 29/10/2026 — 0.44.0 (versionCode 71): rostos de partículas "Mimo" no lugar dos rostos de caracteres

Troca de estilo aprovada pelo usuário depois do laboratório de partículas (`docs/design/laboratorio-de-particulas.html`).
- **Núcleo** `lib/mimo.mjs` (puro, igual no celular e no PC): corpo de partículas gerado pela semente, 5 formatos de olho, 7 bocas, topos **só sem enfeite, orelha de gato e orelha redonda**, 16 expressões (**sem "apaixonado"**), 8 cores. `lib/mimo-canvas.mjs` pinta no canvas da janela do PC; `MimoSim.kt`/`MimoPaint.kt` são a porta 1:1 para o celular (`MimoView`), com tabelas em `mimo-data.json` gerado por `scripts/mimo-data.mjs`.
- **A expressão segue o que acontece** (`lib/mimo-mood.mjs` + `mobile/mood-director.js`): trabalhando → "trabalhando"; você escreve → curioso; rascunho crescendo → falando; resposta chega → falando e depois concluído; erro → erro; nova aprovação → surpreso e depois esperando; dormindo → dormindo; parado de vez em quando faz o surto "do mal".
- **Tamanho pequeno** (≤ 90 dp, ideia do usuário): em vez de simular poucas partículas, o corpo é feito num tamanho virtual de 66 dp com 1.400 partículas, vira imagem e é só reduzido; parado fica em cache por aparência+expressão. Mais detalhe (espessura) para olhos e boca em tamanhos pequenos.
- **Medição no emulador (x86, software, 31 bots na lista):** antes da imagem reduzida 31% de quadros lentos (mediana 32 ms); depois **2,3%** (mediana 26 ms, p90 31 ms). Capturas em `.build-tools/emulator-state/v64/`.
- **Seletor** (`FacePicker`): Sortear/Montar com corpo, largura, altura, olhos, formato, distância, boca, topo, bochechas, cor e prévia de expressão. `validFace` do supervisor aceita `{seed,color,mimo}`; o formato antigo `pieces` é aceito e ignorado.
- Removidos: `lib/face.mjs`, `mobile/faces.js`, `FaceView.kt`, fonte `BotGlyphs.ttf`. Widget, notificação e atalhos de compartilhamento usam `MimoStill`.
- **Testes:** `npm test` 309/309 (inclui paridade JavaScript × Kotlin do corpo, das cores e dos desenhos).
- **Não testado:** expressões reagindo ao vivo no emulador (resposta ao vivo, erro, aprovação); tema claro no celular; animação dos pequenos em aparelho real; janela do PC instalada. Nada publicado ainda: APK ARM64 v71 e Release pendentes.

### 0.44.0 — desenho na GPU (ajuste do mesmo dia)
Pedido do usuário: qualidade de 7 mil partículas e animação "lisinha" de 60 fps. Pesquisa (pontos GL com posição no vértice rendem 10 mil ou mais partículas a 60 fps; o gargalo é preenchimento, então partículas menores ajudam) levou a:
- **`MimoGl.kt`**: o rosto que se mexe é desenhado em OpenGL ES 2.0 (um ponto por partícula, bordas suaves no shader, sombra no chão), numa thread própria que simula e desenha a cada vsync (`Choreographer`); a tela do app não faz a conta. Contagens: 7.000 (≥250 dp), 5.500, 4.500, 4.000, 3.500, 3.000. Se o GL falhar, volta ao desenho de Canvas.
- **Rostos parados** (lista, mensagens): imagem feita uma vez em segundo plano, com 4.500 partículas, no dobro do tamanho real, e guardada em cache.
- **Partículas finas**: raio mínimo menor (0,55 em vez de 1,0–1,3), o "gordo" que o usuário notou.
- Emulador (software): cabeçalho com 16 ms de mediana e p90 (vsync de 60 fps), 2% de quadros lentos, sem erro de EGL depois de esperar a thread ao destruir a superfície. **Não medido em celular real** (a GPU do emulador é por software).
- Pendente: a janela do PC ainda usa o raio mínimo antigo e o canvas; conferir "Teste" com expressão de erro na lista (parece ser o estado real do bot, mas não verifiquei a causa).

## 29/10/2026 — 0.44.1 (versionCode 72): três achados do celular real
Relatados pelo usuário com capturas do celular:
- **Gráfico da Atividade com legenda embolada** (celular estreito): rótulos de dia e tokens se sobrepunham. Em largura menor que 560 o eixo mostra só o dia da semana e o número do dia (os tokens ficam no total); margens menores. Conferido no emulador.
- **"Linha do tempo do navegador" sempre presa no fim da conversa**: o cartão ficava para sempre com os passos da última tarefa. Agora só aparece enquanto o bot trabalha e até 15 minutos depois do último passo (`at` do passo).
- **Teclado tampando o campo de mensagem**: reproduzido no emulador (API 36, edge to edge): o `KeyboardAvoidingView` da biblioteca deixava o campo abaixo do topo do teclado. Chat e Sala passaram a usar `keyboard.js` (`useKeyboardPad`): a tela põe padding igual a quanto o teclado avança sobre ela, medido pela posição real do teclado (a altura que o Android informa não inclui a barra de navegação). Conferido no emulador: o campo aparece inteiro acima do teclado.
- `npm test` 309/309. **Não testado**: no celular real (o teclado dele é outro e a barra de navegação também), Sala com teclado e os formulários de Perfil/Novo bot (não mudaram).

## 29/10/2026 — 0.44.2 (versionCode 73): janela do PC e conversa mais limpas
Pedidos do usuário depois de usar a janela do PC:
- **Rostos da lista no PC** com o mesmo tratamento do celular: feitos em 66 unidades com muitas partículas e reduzidos (`FaceArt` web), raio mínimo fino (`airyMinR` em `lib/mimo.mjs`, `minR` em `compute`), em vez das partículas grossas.
- **Conversa privada sem foto nem nome** nas mensagens do bot (como no WhatsApp), no celular e no PC; foto e nome só em sala (`group` em `Message`). A hora, o modelo e os tokens continuam.
- **Conversa na largura toda** no PC (sem a coluna centralizada de 760 px com duas barras pretas): a fala do bot fica à esquerda, a sua à direita.
- **Um só botão na barra de abas** (ícone de barra lateral, com o número de aprovações) abre a **barra lateral direita "Opções"**: modelo e raciocínio, navegador do bot, perfil e permissões, aprovações e hoje.
- **"Abrir navegador" não abria nada** no PC: o painel só existia se o bot já tivesse uma página aberta no computador. Agora o painel avisa que o navegador do bot não está aberto no computador (e que a página aparece ali quando ele abrir uma).
- **Logos oficiais** do Claude e da OpenAI nos anéis de limite, no lugar dos SVGs desenhados (`mobile/brand.js`, do Simple Icons, CC0; as marcas são de Anthropic e OpenAI).
- Testes: `message-tree.json` regenerado (a mensagem mudou de propósito); `desktop-window.test.mjs` usa o botão de opções e o aviso do navegador. `npm test` 309/309.
- **Não testado**: o logo do Claude no anel (só havia o limite do Codex no teste), a janela do PC instalada e o chat privado no celular real.

### Entrega da 0.44.2
APK ARM64 offline `dist/apk/mybots-v73.apk` e `.sha256`, **versionCode 73 / 0.44.2**, 44.344.267 bytes, só ARM64. Certificado conferido com `apksigner verify --print-certs` (`fac61745…033b9c`). Release pública [v73](https://github.com/AugustodoBRT/Mybots/releases/tag/v73), a mais recente; o APK baixado é idêntico ao local. Janela do PC refeita com `scripts/build-desktop.sh`. Daqui em diante, cada tarefa termina com essa entrega (pedido do usuário).

## 29/10/2026 — 0.44.3 (versionCode 74): telas protegidas da carteira no estilo do app
Pedido do usuário: "Regras da carteira" e "Novo cartão" eram caixas padrão do Android, feias; queria no estilo do app.
- Novo `AppDialog.kt` (`AppDialogUi`): caixa arredondada com as cores do app (escuro OLED ou claro, conforme o tema que a tela informa na chamada: `cardEditor(light)` e `walletRulesEditor(light)`), título grande, campos em caixas arredondadas com rótulo em cima, botões em pílula (Cancelar de contorno, Salvar em laranja) e interruptor para "Carteira congelada". Rola quando o teclado abre.
- **Segurança igual à anterior**: continuam telas nativas (o que se digita não passa pelo JavaScript nem pela IA); o cartão mantém `FLAG_SECURE` (a tela não aparece em captura), sem sugestões, sem preenchimento automático, campos limpos ao fechar; a regra de que um editor não abre junto com outro (`WalletEditorGate`) e a validação de antes ficaram como estavam. Cartão: validade em três colunas (mês, ano, CVV).
- Conferido no emulador: as duas telas. Para ver a do cartão desliguei o `FLAG_SECURE` só no APK de teste do emulador e religuei no código; o APK entregue o tem ligado.
- `npm test` 309/309 (na primeira rodada três testes de Chrome real passaram do tempo com o emulador fechando e passaram sozinhos e na rodada seguinte). **Não testado**: tema claro dessas telas, salvar um cartão real e as regras no celular real.

### Entrega da 0.44.3
APK ARM64 offline `dist/apk/mybots-v74.apk` e `.sha256`, **versionCode 74 / 0.44.3**, 44.344.339 bytes, só ARM64. Certificado conferido com `apksigner verify --print-certs` (`fac61745…033b9c`). Release pública [v74](https://github.com/AugustodoBRT/Mybots/releases/tag/v74), a mais recente; o APK baixado é idêntico ao local. Janela do PC refeita com `scripts/build-desktop.sh`.

## 29/10/2026 — 0.44.4 (versionCode 75): navegador do celular, leitura de páginas antigas e fórmulas em documentos
Achados do usuário e de um bot dele numa tarefa real (SIGAA, resolução de lista em PDF/Word).
- **Botão Assumir fora da tela no celular**: com uma página aberta, a moldura do navegador (proporção 1:1,6) ocupava a tela inteira e o Assumir ficava abaixo, sem rolagem. A moldura agora tem metade da altura da tela (`BotBrowserPanel`), e o Assumir e o campo de mensagem ficam visíveis (conferido no emulador).
- **`browser_read`, `browser_find` e `browser_screenshot` falhavam com `Value [] … JSONArray` no SIGAA**: o portal usa Prototype.js, que dá `toJSON` a arrays, textos e números, e o `JSON.stringify` devolve texto dentro de texto (`"\"[]\""`). Os scripts do app agora rodam sem esses `toJSON` e os devolvem depois (`plain` em `BotBrowser.kt`: `js`, coleta de campos protegidos e login). **Não testado numa página real com Prototype.js** (só compilado e o painel conferido); o SIGAA do usuário é o teste.
- **Fórmulas LaTeX nos arquivos**: `supervisor/math.mjs` lê LaTeX (frações, raízes, potências e índices, letras gregas, operadores, somatórios, integrais, texto e acentos) e o `file_create` gera fórmula de verdade: HTML/PDF com fração empilhada, Word com **equações nativas** (OMML) e `.txt` em Unicode. `$5 e $10` continua sendo dinheiro. O chat segue lendo fórmulas como texto (`keepMath` só nos arquivos).
- **HTML bruto** passado ao `file_create`: PDF e HTML mantêm a página (sem `<script>` e `on…=`), Word, Excel e CSV recebem o texto da página em vez de tags escapadas.
- **PDF com tempo esgotado**: a WebView do PDF agora é medida, posicionada e retomada (`resumeTimers`, `onResume`) antes de imprimir; era a suspeita de a impressão não começar com o app em segundo plano. **Não confirmado** (sem reproduzir).
- **Não feito**: gráfico do Markdown como figura no Word/PDF-do-Word (o Word recebe a tabela de dados; exigiria rasterizar a figura ou montar um gráfico nativo), e `email_search` (é falta de conta de e-mail conectada). Próximo: transmitir o navegador do celular para o PC (abas, ampliar, assumir).
- `npm test` 311/311 (`creator-math.test.mjs` novo).

### Entrega da 0.44.4
APK ARM64 offline `dist/apk/mybots-v75.apk` e `.sha256`, **versionCode 75 / 0.44.4**, 44.349.487 bytes, só ARM64. Certificado conferido com `apksigner verify --print-certs` (`fac61745…033b9c`). Release pública [v75](https://github.com/AugustodoBRT/Mybots/releases/tag/v75), a mais recente; o APK baixado é idêntico ao local. Janela do PC refeita com `scripts/build-desktop.sh`.

## 29/10/2026 — 0.45.0 (versionCode 76): imagens no chat, geração de imagem do Codex e PDF corrigido
Pedidos do usuário: ver imagens direto no chat como no WhatsApp, os modelos poderem gerar imagens, e dois defeitos (PDF no celular e a fila/linha do tempo na conversa).
- **Imagens na conversa** (`components/ImageBubble.js`, `attachment-images.js`): anexos de imagem (PNG, JPEG, WebP, GIF até 8 MB), do bot ou seus, aparecem na bolha, com proporção própria; o toque abre Abrir, Compartilhar e Salvar. A leitura usa o mesmo `file.read` e tenta de novo (até 5 vezes) se a conexão ainda não subiu. Conferido no emulador.
- **Geração de imagem pelo Codex**: o recurso `image_generation` estava desligado de propósito; está ligado. O Codex não avisa nos eventos que fez a imagem: ele salva em `$CODEX_HOME/generated_images/<sessão>/`; ao fim da resposta o app pega as imagens novas dali (`generatedImages` em `lib/codex-runner.cjs`) e as anexa à resposta (`adoptImages` em `tools.mjs`, só as criadas naquela resposta). Testado com o Codex real deste computador (2 imagens geradas e salvas na pasta; as duas gastaram o plano ChatGPT). O bot recebe a dica de que sabe criar imagens e de que elas aparecem sozinhas. **O Claude não gera imagem.** **Não testado**: a ponta inteira num celular com Codex (o emulador tem login do Codex próprio, mas não gerei imagem por lá); no computador com bubblewrap a pasta `CODEX_HOME` pode não ser visível.
- **PDF no celular dava "O PDF demorou demais"** (reproduzido no emulador): a WebView que monta o PDF não tinha nenhuma referência segurando-a, o Android encerrava o processo dela no ato. Agora ela fica guardada até terminar (`pdfView`), com prioridade importante, e a falha do renderizador vira erro na hora. PDF de teste sai em menos de 1 s.
- **Fórmulas com barra perdida**: um modelo que escreve `\frac` num JSON sem dobrar a barra entrega um caractere de controle (`\f`, `\b`, tab); o criador de arquivos recupera. O bloco `chart` aceita `values` ou `y` além de `data`.
- **Fila e linha do tempo**: o painel "Fila" só aparece com mais de uma instrução na fila (ou pausada); a linha do tempo do navegador só aparece quando o navegador está aberto.
- `npm test` 313/313 (`generated-images.test.mjs` novo e casos a mais em `creator-math.test.mjs`).
- **Ainda não feito**: gráfico do Markdown como figura no Word (o Word recebe a tabela); transmitir o navegador do celular para o PC (abas, ampliar, assumir), pedido do usuário.

### Entrega da 0.45.0
APK ARM64 offline `dist/apk/mybots-v76.apk` e `.sha256`, **versionCode 76 / 0.45.0**, 44.355.607 bytes, só ARM64. Certificado conferido com `apksigner verify --print-certs` (`fac61745…033b9c`). Release pública [v76](https://github.com/AugustodoBRT/Mybots/releases/tag/v76), a mais recente; o APK baixado é idêntico ao local. Janela do PC refeita com `scripts/build-desktop.sh`.

## 29/10/2026 — 0.45.1 (versionCode 77): colar e arrastar arquivos na janela do PC
Pedido do usuário: na janela do PC só dava para anexar pelo botão "+" (escolhendo nos arquivos); queria colar com Ctrl+V (print, foto copiada) e arrastar arquivos para a conversa.
- **Colar (Ctrl+V)** em qualquer lugar da janela: print, imagem ou arquivo copiado vira anexo da mensagem; texto copiado continua sendo texto (se a área de transferência tem texto, o app não intercepta).
- **Arrastar**: já havia o código, mas a janela do app (Tauri) tinha o tratamento de arrastar do próprio sistema ligado, que impede o `drop` da página; ficou `dragDropEnabled: false` em `desktop/src-tauri/tauri.conf.json`. Ao arrastar um arquivo aparece uma faixa "Solte para anexar à mensagem".
- Os mesmos limites: até 5 arquivos e 2,5 MB juntos no PC.
- O envio dos anexos até um bot do celular foi conferido no teste da janela (supervisor de teste): a mensagem sai com a imagem em bolha e o arquivo como cartão. **Não testado**: a janela instalada (Tauri) de verdade, em especial colar arquivos copiados do gerenciador de arquivos (o WebKitGTK no Linux às vezes só entrega imagens), e arrastar do gerenciador de arquivos.
- Anexar em **salas** pelo PC continua só pelo celular.

### Entrega da 0.45.1
APK ARM64 offline `dist/apk/mybots-v77.apk` e `.sha256`, **versionCode 77 / 0.45.1**, 44.357.191 bytes, só ARM64. Certificado conferido com `apksigner verify --print-certs` (`fac61745…033b9c`). Release pública [v77](https://github.com/AugustodoBRT/Mybots/releases/tag/v77), a mais recente; o APK baixado é idêntico ao local. Janela do PC refeita com `scripts/build-desktop.sh` (inclui `dragDropEnabled: false`).

## 29/10/2026 — 0.45.2 (versionCode 78): anexos de até 10 MB pela janela do PC
Pergunta do usuário: por que só 2,5 MB? O limite vinha da primeira versão da janela (0.43.0), que supôs que o canal até o celular era pequeno. Conferido: o canal do nó aceita quadros de 32 MB (`MAX_FRAME`), o supervisor do celular aceita 20 MB por quadro e 10 MB por arquivo e por mensagem (`Attachments`). O limite da janela passou a **10 MB por mensagem** (até 5 arquivos), igual ao do celular; o teste agora recusa 11 MB. `docs/computador.md` e `docs/seguranca.md` ajustados. Não exercitado com um arquivo de 9 a 10 MB de verdade pelo celular (a conta: 10 MB em base64 são 13,4 MB, abaixo dos 20 MB do quadro).

### Entrega da 0.45.2
APK ARM64 offline `dist/apk/mybots-v78.apk` e `.sha256`, **versionCode 78 / 0.45.2**, 44.356.995 bytes, só ARM64. Certificado conferido (`fac61745…033b9c`). Release pública [v78](https://github.com/AugustodoBRT/Mybots/releases/tag/v78), a mais recente; o APK baixado é idêntico ao local. Janela do PC refeita com `scripts/build-desktop.sh`.

## 29/10/2026 — 0.45.3 (versionCode 79): bot manda arquivo de qualquer tamanho
Pergunta do usuário: se um bot do Claude gerar um vídeo de 200 MB, ele não consegue mandar? (no outro app funciona).
- Antes, tudo passava inteiro pela memória: `file_create` até 20 MB (feito de texto) e os anexos que o bot podia mandar eram só os que já estavam guardados (anexo seu, download do navegador, arquivo criado). Um arquivo que o bot gerasse no disco (um vídeo feito com ffmpeg) não tinha como ir para a conversa.
- **`file_send` com `path`** (e `id` como antes): o bot manda um arquivo do celular pelo caminho; o supervisor **copia o arquivo para os anexos sem lê-lo na memória** (`Attachments.adopt`, `copyFileSync`), até 4 GB (o teto real é o espaço do disco). Vale para arquivos da **pasta de trabalho do bot** e, com a permissão de Termux, da **pasta do Termux sem pastas ocultas** (onde ficam os dados e as chaves do app); links simbólicos para fora são resolvidos e recusados. A mensagem do bot traz Abrir, Compartilhar e Salvar. O tipo vem da extensão (mp4, mov, mp3, zip, png…).
- **Leitura em partes sem carregar o arquivo**: `file.read` lê só o pedaço (3 MB) com `readSync`; a janela do PC grava em disco parte por parte (`saveFile`), em vez de juntar tudo na memória. O celular já guardava por partes.
- O bot não lê arquivo de mais de 50 MB com `attachment_read` (avisa que é para mandar com `file_send`).
- Testes: `big-files.test.mjs` (60 MB: copia, lê em 20 partes, recusa `/etc/passwd`, `..` e link simbólico). `npm test` 314/314.
- **Não feito**: (1) arquivo do **computador** (bot que roda no PC): o supervisor está no celular e o canal PC→celular manda o arquivo inteiro em uma mensagem; falta um envio em partes do PC para o celular; (2) **você mandar** arquivo grande para o bot (o limite de 10 MB por mensagem continua: o arquivo vai em base64 numa mensagem só); (3) não testei com um vídeo de verdade no celular real.

### Entrega da 0.45.3
APK ARM64 offline `dist/apk/mybots-v79.apk` e `.sha256`, **versionCode 79 / 0.45.3**, 44.358.623 bytes, só ARM64. Certificado conferido (`fac61745…033b9c`). Release pública [v79](https://github.com/AugustodoBRT/Mybots/releases/tag/v79), a mais recente; o APK baixado é idêntico ao local. Janela do PC refeita com `scripts/build-desktop.sh`.

## 29/10/2026 — 0.46.0 (versionCode 80): o navegador do bot no celular, ao vivo na janela do PC
Pedido do usuário: no PC, ao abrir o navegador de um bot que roda no celular, ver a página, assumir e controlar (antes só aparecia o aviso de que não estava aberto no computador).
- **Na janela do PC**, em Opções → Navegador do bot (ou o atalho da barra de abas), um bot cujo navegador não está no computador mostra o **navegador do celular**: a aba (título e endereço), a barra com Voltar, Avançar e Recarregar, e a **página como imagens** (uma depois da outra, alguns quadros por segundo, com `maskedScreenshot` do app: campos de cartão e códigos continuam cobertos). `components/PhoneBrowserLive.js`.
- **Assumir** (e Devolver ao bot) usa o mesmo controle de sempre. Depois de assumir: **clique** do mouse (as coordenadas vão na escala da imagem, e o app converte para a página), **roda do mouse** (rola), **teclado** (letras como texto no campo em foco, Enter, Backspace, Tab, setas…) e **Ctrl+V** (cola o texto). Antes de assumir, os comandos são recusados pelo supervisor (`browser.phoneInput` exige o controle com a pessoa); os do bot ficam recusados enquanto a pessoa está com ele, como antes.
- Supervisor: `browser.phoneFrame` e `browser.phoneInput` (liberados à janela do PC em `DESKTOP_METHODS`; o canal de entrada não é o dos comandos do bot: `Browser.view`). No app: ação `text` no `ACT_JS` (insere no campo em foco com `execCommand`), Backspace e Delete de verdade, e a operação `nav` (voltar, avançar, recarregar).
- Uma página só: o navegador do celular não tem várias abas (as abas ao vivo existem só no Chrome do computador); a aba mostrada é a única página.
- Conferido: teste com celular simulado (`browser.test.mjs`), a janela (`desktop-window.test.mjs`) e **no emulador de verdade**: a tela volta como imagem; sem assumir, `phoneInput` é recusado; assumindo, clique, rolagem, tecla e recarregar chegam ao navegador; digitar sem campo em foco avisa. `npm test` 315/315.
- **Não testado**: a janela instalada de verdade (clicar, rolar e digitar com o mouse e o teclado numa página real com campos), o desempenho num celular real e as pessoas com o app em segundo plano e a tela apagada (o app precisa estar ativo, como já era para o navegador do bot).

### Entrega da 0.46.0
APK ARM64 offline `dist/apk/mybots-v80.apk` e `.sha256`, **versionCode 80 / 0.46.0**, 44.366.563 bytes, só ARM64. Certificado conferido (`fac61745…033b9c`). Release pública [v80](https://github.com/AugustodoBRT/Mybots/releases/tag/v80), a mais recente; o APK baixado é idêntico ao local. Janela do PC refeita com `scripts/build-desktop.sh`.

## 29/10/2026 — 0.46.1 (versionCode 81): os bots Codex enxergam as imagens que você manda
Pergunta do usuário: parece que os bots Codex não enxergam imagens?
- **Verificado**: o Codex lia imagens só pela ferramenta `attachment_read` (no emulador, o bot de teste descreveu um círculo laranja que recebeu), mas dependia de o modelo decidir chamar a ferramenta, e imagens de **mais de 5 MB** (um print em tela cheia, por exemplo) davam "A imagem passa de 5 MB".
- **Agora**: as imagens (PNG, JPEG, WebP, GIF, até 10 MB, até 4) da sua mensagem vão **junto da pergunta** ao Codex (`--image`, em `chatArguments`/`runReply`; `queue.mjs` escolhe as imagens da mensagem): o modelo as vê na hora, sem ferramenta, e o Codex reduz as grandes. Testado com o Codex real (`-i arquivo -` com o prompt no stdin: descreveu "círculo laranja centralizado sobre fundo preto") e com um teste do supervisor (a mensagem com imagem chega à execução com o caminho guardado; arquivo que não é imagem não vai).
- **Não muda**: bots do **Claude** e bots Codex que rodam no **computador** leem a imagem com `attachment_read` (até 5 MB), como antes; as imagens que o próprio bot gera não são reenviadas a ele.
- `npm test` 316/316.

### Entrega da 0.46.1
APK ARM64 offline `dist/apk/mybots-v81.apk` e `.sha256`, **versionCode 81 / 0.46.1**, 44.366.859 bytes, só ARM64. Certificado conferido (`fac61745…033b9c`). Release pública [v81](https://github.com/AugustodoBRT/Mybots/releases/tag/v81), a mais recente; o APK baixado é idêntico ao local. Janela do PC refeita com `scripts/build-desktop.sh`.
Nota: o primeiro APK desta versão (não publicado) saiu com um defeito meu (o mesmo nome `images` duas vezes em `runReply` quebrava toda resposta de bot Codex); a suíte o pegou (5 testes), corrigi antes de publicar e refiz o APK. A etapa de entrega agora para se `npm test` falhar.

## 0.46.2 (versionCode 82) — salas e times sem limite de rodadas
- `MAX_ROUNDS` removido de `supervisor/rooms.mjs`: bots que se chamam com @ (resposta ou `team_post`) continuam até ninguém ser chamado. A fila de 12 respostas por sala e a trava contra chamar quem já espera continuam.
- Testes ajustados (cadeia de 40 respostas em `rooms.test.mjs`). `npm test` 317/317. Release v82 publicada, APK conferido, PC atualizado. Não testado em celular real.

## 0.46.3 (versionCode 83) — o app volta a sincronizar
- Defeito: `validateBackup` (`mobile/local.js`) só aceitava skills antigas (id UUID) e rejeitava as de pastas do computador (`{ path, write }`). O `bots.merge` do app falhava com "Perfil inválido no backup" a cada conexão; o app ficava sem atualizar (mensagens do PC não apareciam, "supervisor desconectado"). Achado com bots Helena, Otávio, Rafael, Marta e Caio no celular do usuário (script de diagnóstico via WebSocket no Termux).
- Teste novo em `maintenance.test.mjs`. `npm test` 318/318. Release v83, APK conferido, PC atualizado. Não testado em celular real.

## 0.46.4 (versionCode 84) — sessão perdida não trava mais o bot
- Defeito: o supervisor guardava o id da sessão do Codex de um bot (na sala ou no privado) mesmo quando a execução morria antes de o Codex gravar o arquivo dela. Daí em diante todo turno tentava `resume` desse id e o Codex respondia `no rollout found for thread id …`; o app mostrava só "Confira codex login status". Achado com o Otávio na sala Estúdio (o privado funcionava porque usa outra sessão). Diagnóstico com um script temporário no `codex` do PC, já removido.
- Correção (`supervisor/queue.mjs`): se o erro for "no rollout found" (Codex) ou "No conversation found with session id" (Claude), o app apaga a sessão guardada daquele bot naquela conversa, registra `session_reset` na atividade, reabre a autorização das ferramentas e refaz o turno uma vez numa sessão nova, com o prompt completo (histórico). Se a nova também falhar, mostra o erro e não repete.
- Testes novos em `session-gone.test.mjs` (privado, sala sem tocar na sessão dos outros, falha dupla). `npm test` 321/321. Não testado em celular real.
- Entrega: Release v84 publicada (APK conferido contra o local, mesmo certificado do v83), push feito, PC atualizado com `scripts/build-desktop.sh`.

## 0.46.5 (versionCode 85) — Devolver ao bot não some mais; arquivos do PC sem limite de 10 MB
- Defeito: depois de tocar em Assumir e o turno terminar, o supervisor continuava com o celular "assumido" (o app já tinha soltado) e o card com o botão Devolver só aparecia para o bot que estava no controle; o bot ficava bloqueado sem botão. Correção (`supervisor/phone.mjs`): ao terminar o turno o controle volta ao bot; o card "Você está no controle do celular" com **Devolver ao bot** aparece sempre que a pessoa assumiu; e, enquanto a pessoa está no controle, o passo do bot **espera** (Parar ainda cancela) em vez de falhar, e segue sozinho ao devolver.
- Anexos da janela do PC: sem limite de tamanho. O arquivo fica como Blob na janela e vai ao celular em partes de 3 MB (`file.uploadStart` / `file.uploadChunk`, liberados em `DESKTOP_METHODS`), é montado em disco no supervisor (teto de 4 GB, como os arquivos que o bot manda) e a mensagem referencia `{ upload }`. Máximo de 5 arquivos por mensagem continua. O seletor nativo do celular segue em 10 MB (não mexi).
- Testes novos/ajustados em `free.test.mjs`, `apps.test.mjs`, `desktop-window.test.mjs`.

## 0.46.6 (versionCode 86) — bot do PC manda arquivo do PC na conversa
- Defeito (visto na sala Estúdio): o Otávio, que roda no PC, chamava `file_send` com o caminho de um PNG do PC e o supervisor (no celular) respondia "arquivos do computador ainda não podem ser mandados por caminho"; o Lucas, só no celular, não recebia as imagens.
- Correção: para um turno na pista `pc`, `file.send` com `path` pede o arquivo ao PC (`pc_file` / `link.pcFile`, partes de 3 MB, sem limite de tamanho até 4 GB) e o supervisor o guarda como arquivo do bot (`tools.pcFile`). O PC só entrega o que o bot já pode alcançar (`botFilePart` em `pc/server.mjs`): pasta do bot, pastas liberadas ou a home no Acesso total, nunca pastas ocultas, segredos ou atalhos que saem dessas pastas.
- Teste novo em `link.test.mjs`. `npm test` 323/323 (o Chrome compartilhado oscila na suíte inteira e passa isolado). Não testado em celular real.

## 0.46.7 (versionCode 87) — Google no navegador compartilhado e YouTube no celular
- Navegador do PC (`launchContext` em `pc/browser-worker.mjs`): sem a flag `--enable-automation`, com `--disable-blink-features=AutomationControlled` e user agent normal do Chrome instalado (sem "HeadlessChrome"), para o login do Google não dizer "navegador pode não ser seguro". Pedido pela pessoa, ciente do risco de conta (uso: login feito por ela com Assumir, conta separada recomendada). Não verifiquei o login no Google de verdade.
- Celular: `isAccessibilityTool="true"` em `mybots_access.xml`, a pedido da pessoa, para o YouTube (que esconde a tela de upload de serviços que não são ferramentas de acessibilidade, no Android 14+) deixar o bot tocar e digitar. Contrapartida registrada em `docs/seguranca.md`. Não testado em celular real.

## 0.46.8 (versionCode 88) — bots do celular navegam no Chromium do PC
- Pedido da pessoa: o navegador do app (WebView) é lento; o Chromium do PC roda liso. Agora um bot em **Só no celular** usa o Chromium do computador (Playwright, perfil compartilhado ou separado) sempre que o PC está conectado; o WebView do celular só é usado com o PC desligado ou em Meu Chrome/Chrome principal. A IA continua rodando no celular.
- `Link.browserFor` decide; `Link.command` envia `pc_command` sem `id` de execução (`botId` + `mode`) para `browser.*`; o nó (`pc/server.mjs`) aceita esse caminho só para modos compartilhado/separado e as mesmas operações de navegador. `ToolPolicy`/`tools.mjs` (`viaPc`) cobre leitura, login cifrado e pagamento. A página ao vivo no app passa a mostrar o Chromium do PC (`pages[bot].where === 'pc'`). Teste novo `tests/phone-bot-pc-browser.test.mjs`.
- **Não testado**: celular real com o PC conectado (login cifrado e pagamento por esse caminho só por leitura de código); o navegador ao vivo do PC aparece no app depois da primeira ação do bot.

## 0.46.9 (versionCode 89) — navegador na barra direita da janela do PC, sempre solto
- Pedido da pessoa (copiar o OpenBot): na janela do PC, **Abrir navegador** (barra Opções) abre o Chromium do computador na própria barra direita, com ✕ para fechar. Abre sem depender do bot (um navegador vazio começa no Google) e a pessoa **sempre pode mexer**: sem Assumir/Devolver; bot e pessoa usam a mesma página. O nó aceita a entrada da janela sem "assumido" (`personInput(..., direct)`); a do celular continua exigindo Assumir.
- Janela do PC mostra sempre o Chromium do PC (não mais o navegador do celular) para qualquer bot.
- Não feito: grade de abas com miniaturas e botão de expandir como no OpenBot (as abas continuam na barra de abas do navegador). Não testado na janela instalada com uma página real.

## 0.46.10 (versionCode 90) — barra direita da janela do PC no estilo do OpenBot
- Pedido da pessoa: a barra "Opções" parecia amadora e abria coisas fora dela (modelo/raciocínio e perfil abriam a mesma página do app, em diálogo). Agora a barra direita tem **abas** (Navegador, Configurações, Hoje, Arquivo), "+" para abrir outra, alargar e fechar. Sem nada aberto mostra só os botões **Abrir Navegador**, **Abrir Configurações do agente** e **Aprovações e hoje**. Tudo abre **dentro da barra**.
- "Modelo e raciocínio" e "Perfil e permissões" viraram uma opção só (Configurações do agente): o `BotProfile` ganhou `inline` e é renderizado na barra, não em diálogo, na janela do PC.
- Navegador na barra: um cartão por aba do Chromium do bot (miniatura da última imagem vista e título). Clicar num cartão leva a aba para **tela cheia sobre o app inteiro**, como um navegador normal (abas, endereço, página), com um campo "Mensagem para <bot>" embaixo para falar com o bot e vê-lo trabalhar e trocar de aba. Esc volta. As miniaturas vêm dos quadros ao vivo (já com campos de senha mascarados): aba que ninguém viu ainda mostra só o ícone.
- Não feito: "Abrir Arquivos" e "Abrir Voz" do OpenBot (não existem no app). Cartões e tela cheia não testados com um Chromium real conectado, só a montagem da barra (`tests/desktop-window.test.mjs`).

## 0.46.11 (versionCode 91) — navegador em tela cheia com cara de navegador de verdade
- Pedido da pessoa: a aba aberta em tela cheia estava "bugada" (faixas laterais, barra de zoom/"Ver como celular"/Teclado/Enter/Tab/Esc, moldura e título de celular). Agora, na janela do PC: abas do navegador no topo (ícone, título, ✕, +), voltar/avançar/recarregar e endereço logo abaixo, e a página ocupa **toda** a área, sem borda.
- O Chromium do PC passa a ter o tamanho exato da área da janela (`fit` no `viewport`: `personInput` aceita, `deviceView` aplica sem emulação de celular nem toque, `viewportSize` devolve esse tamanho). Antes ficava fixo em 1280x800 e sobrava faixa. Roda com mouse: clique, **roda do mouse rola** a página sob o ponteiro e o teclado físico digita (Tab, Esc, setas, Enter, Backspace repassados).
- Continua o limite de 5 abas por bot (`tab_new`). Testes: `browser-control` (Chromium real) e `browser-tools`. Não testado na janela instalada com o bot trabalhando.

## 0.46.12 (versionCode 92) — navegador da janela do PC fluido e sem gestos de celular
- Pedido da pessoa: travado (~5 fps), resolução ruim, bolinha verde ao clicar e zoom no duplo clique. Causas: a janela recebia o Chromium como vídeo JPEG em base64 dentro de JSON, limitado a 15 quadros/s e qualidade 70 (5 fps e 55 sem o modo interativo), com o React redesenhado a cada quadro; o círculo de toque e o zoom por duplo toque eram do celular.
- Agora, só para a janela do PC (sink `direct` → opção `fast`): quadros **binários** (`windowFrame` em `pc/ui.mjs`, sem base64/JSON), decodificados com `createImageBitmap` (`mobile/window-frame.js`) e pintados direto num `<canvas>` sem re-render; até **60 quadros/s**, JPEG qualidade 85, sem redução por congestionamento (é o mesmo computador), página na resolução real da tela (`deviceScaleFactor` = `devicePixelRatio`). Sem bolinha, sem zoom, arrastar não rola (a roda do mouse rola). O navegador do celular continua com o ritmo econômico de antes.
- Teste com Chromium real: ≥60 quadros em 2 s numa página animada, no tamanho exato da área (`tests/browser-control.test.mjs`); `tests/window-frame.test.mjs` para o formato binário. Ainda é um fluxo de imagens (não a janela do Chromium em si): mouse direito, arrastar para selecionar texto e hover de verdade ficam para depois. Não testado na janela instalada.

## 0.46.13 (versionCode 93) — o Chrome de verdade dentro da janela do PC (Hyprland)
- Pedido da pessoa: nada de navegador em JPEG ("não consigo nem selecionar palavras"). Um Chromium não pode ser embutido em outra janela no Wayland, então a janela do MyBots **encaixa o Chrome real dos bots por cima da sua própria área** (`pc/dock.mjs`, via `hyprctl`): é o Chrome de verdade, com abas, barra de endereço, mouse, seleção, teclado e velocidade normais.
- Como funciona: com Hyprland o navegador dos bots passa a abrir como **janela real** (`MYBOTS_REAL_BROWSER`, classe `mybots-browser`, sem viewport emulado), guardada fora de vista na área especial `special:mybots` por uma regra de janela. Clicar numa aba da barra → `browser.dock` coloca o Chrome sobre a janela do MyBots (menos uma faixa de 64 px embaixo, onde o app mantém **Voltar ao MyBots** e o campo "Mensagem para <bot>"); voltar o guarda de novo. Um laço de 150 ms acompanha a janela se ela mexer. O bot continua usando o mesmo Chrome (o que ele faz aparece ao vivo).
- Sem Hyprland, ou se o encaixe falhar, volta o fluxo de imagens de antes (0.46.12). Desligar: `MYBOTS_REAL_BROWSER=0` no serviço do nó.
- Testes: `tests/dock.test.mjs` (geometria e guarda, com `hyprctl` simulado) e uma prova real no Hyprland da pessoa (Chrome encaixado sobre uma janela, captura de tela conferida). Não testado: a janela do MyBots instalada; várias abas de bots diferentes na mesma janela do Chrome (cada bot ainda vê só as suas).
- Limites: o Chrome real mostra as abas de todos os bots do navegador compartilhado; a aba extra `about:blank` do Playwright aparece; fechar a janela do Chrome pelo ✕ fecha o navegador dos bots (reabre sozinho na próxima ação).

## 0.47.0 (versionCode 94) — a janela do PC agora é Electron, com o Chromium de verdade dentro
- Pedido da pessoa: igual ao OpenBot (Electron), com o navegador dos bots **dentro da janela** (um app só na barra de tarefas, não o Chrome como segundo app), sem streaming de imagens. A janela Tauri foi trocada por `desktop/electron/` (usa o `/usr/bin/electron` do sistema; `scripts/build-desktop.sh` instala o lançador em `~/.local/bin/mybots-desktop`, bandeja e `--hidden` no início da sessão como antes).
- Navegador: cada aba é uma `WebContentsView` do Chromium (`desktop/electron/tabs.js`, sessão persistente), posta por cima da área que a interface deixa livre (`mybotsNative.place`). A interface (React) desenha só abas, endereço, voltar/avançar/recarregar e o campo "Mensagem para <bot>"; o resto é Chromium real: mouse, seleção, teclado, rolagem e velocidade normais. Sidebar: cartões das abas com miniatura (`capturePage`).
- Bots: o worker do navegador compartilhado se conecta ao mesmo Chromium por CDP (porta aleatória em `~/.mybots-pc/electron.json`, modo 0600) e abre/fecha/ativa abas por um servidor de controle local com token (Electron não aceita `Target.createTarget`). Sem a janela, o navegador de antes (headless) continua valendo. As abas que a pessoa não está vendo ficam por baixo da interface, em tamanho cheio, para o Chromium continuar pintando (screenshots dos bots funcionam).
- Janela fechada = estacionada: no Hyprland vai para a área especial `special:mybots` (não é "escondida", senão o Chromium para de pintar e os bots travam); em outros ambientes cai em `hide()` (os bots podem perder imagens até a janela abrir).
- User agent sem "Electron" (login do Google). Falhas em abas não viram diálogo. Não feito: downloads dos bots por esse navegador, popups de bot (viram aba nova sem dono), o navegador separado por bot continua headless fora da janela.
- Testes: `tests/electron-browser.test.mjs` (Electron real: aba, imagem, fechar), captura de tela conferida na janela real (Wikipedia). O fallback por imagens (0.46.12) continua para o navegador sem Electron.

## 0.47.1 (versionCode 95) — login do Google no navegador da janela e abas novas no Google
- Pedido da pessoa: o Google dizia "navegador pode não ser seguro" no login. A pedido e ciente do risco à conta (uso: conta separada recomendada), o Chromium da janela passa a se apresentar como Chrome: sem `navigator.webdriver` (`--disable-blink-features=AutomationControlled`), client hints com a marca "Google Chrome" (mesma versão do motor; `Emulation.setUserAgentOverride` por aba em `desktop/electron/tabs.js`) e idioma pt-BR. Não verifiquei o login no Google de verdade; com um bot conectado por CDP o Google ainda pode detectar a automação.
- Pedido da pessoa: ao abrir o navegador sem nada aberto, as abas novas caem no google.com. A aba inicial e todas as que a pessoa cria (+) abrem em https://www.google.com/; fechar a última aba abre outra no Google. As abas dos bots continuam em branco até o bot navegar.

## 0.47.2 (versionCode 96) — sem "Meu Chrome" na interface
- Pedido da pessoa: não usar o modo Meu Chrome nem levar cookies do Chrome dela; o login do Google deve funcionar no navegador do próprio MyBots. A opção "Meu Chrome" saiu do perfil do bot e o modelo "Google" passou a usar o navegador compartilhado (ela entra uma vez; o bot pede com `browser_ask_user`). O código do modo continua no supervisor só para bots que já o tinham.
- Login do Google na janela (Electron): **ainda não confirmado**. A página de login abre; não consegui concluir um envio de e-mail pela automação para ver se o bloqueio "navegador pode não ser seguro" aparece antes da senha. O Google bloqueia navegadores embutidos de propósito; só testando pela pessoa, sem bot conectado ao navegador, dá para saber.

## 0.47.3 (versionCode 97) — login do Google aceito no navegador da janela
- A pedido da pessoa (que autorizou, ciente do risco à conta): o Google recusava o login ("navegador pode não ser seguro", `signin/rejected`) logo após o e-mail. Diagnóstico por eco de cabeçalhos e inspeção da página: o Electron não enviava `Sec-CH-UA*` e o `window.chrome` vinha vazio. Agora `desktop/electron/tabs.js` envia `Sec-CH-UA`, `Sec-CH-UA-Mobile` e `Sec-CH-UA-Platform` como um Chrome, e `desktop/electron/tab-preload.js` completa `window.chrome` (`app`, `csi`, `loadTimes`). Junto das mudanças da 0.47.1 (sem `navigator.webdriver`, marca "Google Chrome" nos client hints, pt-BR).
- Verificado na tela da pessoa: digitado só "augusto" no e-mail, o Google passou a responder "Não foi possível encontrar essa conta" (resposta normal a um e-mail inexistente) em vez de bloquear. Não entrei com conta real; senha e verificação em duas etapas podem ter outras checagens.

## 0.47.4–0.47.5 (versionCode 98–99) — sem barra embaixo; o rosto do bot flutua sobre o navegador
- Pedido da pessoa: tirar a barra de baixo do navegador em tela cheia e deixar só o rosto do bot (com animação) num canto; ao clicar, abre um campo para mandar mensagem. O navegador agora ocupa a janela toda (abas e endereço no topo, "Voltar" ao lado das abas).
- O rosto é uma `WebContentsView` transparente do Electron acima da aba (`desktop/electron/main.js`: `overlay:*`), carregando a mesma interface em modo `?overlay=1` (`mobile/components/DesktopOverlay.js`). Quem mostra/esconde e recebe a mensagem é a interface (`native.overlayShow/overlayHide/onOverlayMessage`); o rosto anima como o do bot (trabalhando/parado), clicar abre o campo, Enter envia, Esc fecha. Ele fica sempre por cima da aba ativa (`above` em `tabs.js`).
- Conferido na janela real (captura): rosto no canto inferior direito, campo "Mensagem para <bot>" ao clicar. Não conferido: a mensagem chegando ao bot por esse caminho (usa o mesmo `send` do app).
- 0.47.5: o rosto ficou menor (44 px) e a abertura é animada (260 ms): ao clicar o rosto cresce para 56 px e o campo se desdobra ao lado; clicar de novo (ou Esc/Enter) dobra de volta. A view do Electron ganha o tamanho aberto *antes* da animação e só encolhe *depois* dela terminar, para o movimento não ser cortado; respeita `prefers-reduced-motion`. Conferido por capturas durante a transição e a mensagem chegou ao chat do bot (`teste do rosto do bot`).

## 0.47.6 (versionCode 100) — sem contorno amarelo no campo; mensagens mais afastadas
- Pedido da pessoa: ao clicar para escrever no campo do bot aparecia um retângulo amarelo de foco. Em `mobile/desktop.js` saíram o contorno de `textarea:focus-visible` e a borda/sombra de `[data-desktop-composer]:focus-within`; campos de texto ficam sem contorno ao receber foco. Botões e abas mantêm o contorno de foco por teclado.
- Também: a coluna de leitura do PC (`readingColumn` em `mobile/desktop.js`) foi de 1080 para 1560 px; mensagens do bot ficam na esquerda e as da pessoa na direita, mais afastadas, como no OpenBot.

## 0.47.7 (versionCode 101) — balões também no celular
- Pedido da pessoa: o APK ainda mostrava as respostas do bot soltas, sem balão. Em `mobile/styles.js` a base (celular) agora tem balão cinza para o bot (canto superior esquerdo reto) e balão marrom para a pessoa, como no PC, com largura máxima de 88%/82%. Não conferido em celular real nem no emulador.

## 0.47.8 (versionCode 102) — balão do usuário legível no celular
- Erro da 0.47.7: o balão da pessoa escolhia a cor comparando `C.bg` com `#131416` (fundo só do PC); no celular o fundo é preto, caía no bege claro e o texto claro sumia. Agora o escuro/claro vem da luminosidade de `C.bg`.

## 0.47.9 (versionCode 103) — logo nova em todo lugar
- Logo da pessoa (`logo/assinatura/`: gato âmbar `#EABB75` sobre `#111215`) aplicada: ícone do celular (adaptive foreground/background e `ic_launcher*.webp`, ícone de notificação monocromático `mybots_notification.xml`), tela de abertura (`splashscreen_logo` em todas as densidades; fundo `#111215` no claro e no escuro), `mobile/assets/brand/*`, ícones do Electron/Tauri, `public/icon.svg` e README (`docs/screenshots/logo.png`, `icone.png`). Fonte dos PNGs: `logo/assinatura/icone.png`.
- Não conferido: aparência real no launcher do celular e na barra de tarefas do Hyprland.
- Ajuste do ícone do PC (sem mudar o APK): o gato agora ocupa todo o quadrado, sem fundo (o fundo escuro sumia na barra e o gato parecia pequeno) (`desktop/electron/icon.png`, Tauri e `~/.local/share/icons/.../mybots.png`), porque com margem grande parecia pequeno na barra. A bandeja e a barra só pegam o ícone novo depois de reabrir a janela do MyBots.

## 0.48.0 (versionCode 104) — novas IAs: Antigravity (agy) e opencode (fases 0 e 1; PC)
- Plano em `docs/PLANO-AGY-OPENCODE.md`. Os bots agora podem usar **Antigravity** (`agy`) e **opencode** além de Codex e Claude. Escolha em Perfil/Novo bot → IA (a lista vem dos modelos que o computador informa).
- Código: `lib/agy-runner.cjs` + `lib/agy.mjs` (catálogo por `agy models`, cada nível de raciocínio vira esforço; `agy -p=… --output-format stream-json --dangerously-skip-permissions`, conversa por `--conversation`), `lib/opencode-runner.cjs` + `lib/opencode.mjs` (catálogo por `opencode models --verbose`, variantes viram esforço; `opencode run --format json -m provedor/modelo`, sessão por `-s`, permissões e MCP via `OPENCODE_CONFIG_CONTENT`), `lib/cli-run.cjs` (processo, tempos, abortar, linhas JSON). `lib/models.mjs` tem `PROVIDERS`/`PROVIDER_NAMES` com as quatro; fila, nós do PC, banco e app usam a lista em vez de `codex`/`claude` fixos.
- Livre por padrão (decisão da pessoa): agy roda com todas as permissões (`--dangerously-skip-permissions`) e opencode com `permission: { "*": "allow" }`; só um bot **sem** "Mexer no computador" perde shell/edição no opencode. No PC cada turno continua dentro do bubblewrap, que agora esconde o login das outras IAs (`.codex`, `.claude`, `.gemini`, `.local/share/opencode`) e deixa o da própria.
- Ferramentas do MyBots: o `mybots-tools` entra como MCP stdio (`supervisor/mcp/index.mjs`) com o token do turno no ambiente. No opencode vai na configuração do turno; no agy é registrado uma vez com `agy mcp add mybots-tools` (a lista do agy é global, então ele aparece também nas sessões normais do agy da pessoa e sai sem fazer nada se não houver turno do MyBots).
- Sessões: o banco aceita também `ses_…` do opencode. Custo: agy e opencode não têm preço de API (estimativa 0). Sem janelas de limite (5 h/7 dias) para eles.
- Conferido de verdade neste PC: conversa, retomada da sessão, ferramenta `task_create_item` com cartão de aprovação e execução dentro do bubblewrap, para os dois CLIs. Testes novos em `tests/agy-opencode.test.mjs` (CLIs falsos).
- **Não feito ainda**: Termux (fase 4), aprovações do agy/opencode pelo cartão do MyBots em ações do computador (eles rodam livres), imagens anexadas direto ao modelo, tela de Uso com os novos.

## 0.48.1 (versionCode 105) — agy e opencode no Termux (fase 4)
- `supervisor/agy-wrapper.sh` e `supervisor/opencode-wrapper.sh` (nativo no PATH, senão o do Debian do proot-distro; o token do turno entra por `env`, pois o proot-distro limpa o ambiente). O pareamento (`mybots-pair.sh`) os cria em `~/.mybots` e exporta `AGY_BIN`, `OPENCODE_BIN` e `MYBOTS_MCP_NODE=node`; `mybots-restart.sh` repete. O pacote do supervisor leva os dois scripts. Guia em `docs/agy-opencode-termux.md`.
- opencode passou a receber o `mybots-tools` por MCP **remoto** (HTTP `/mcp` + token), sem precisar de node dentro do Debian. O agy continua com MCP stdio (o `agy mcp add` é global; o token vai no ambiente); o nó dentro do Debian vem de `MYBOTS_MCP_NODE`.
- Wrapper que sai com 127 (programa ausente) aparece como "Instale…", não como falta de login.
- Verificado no emulador x86_64 (Termux + proot Debian, opencode 1.18.30 copiado deste PC): catálogo, conversa e `task_create_item` com cartão de aprovação. **Não verificado**: agy no Termux (login Google interativo) e ARM64 real.
- Lição: um `supervisor.lock` vazio (processo morto durante a escrita) trava a subida com "Não foi possível iniciar o supervisor"; apagar o arquivo resolve.

## 0.49.0 (versionCode 106) — Escritório 3D na janela do PC
- Nova aba **Escritório** (ícone de sala na barra da esquerda, só no PC). Cada sala do app vira uma ilha flutuando no espaço, montada pelos bots que estão nela; os bots sem sala ficam no "Escritório" central. `mobile/components/Office.web.js` (a página; `Office.js` é o vazio do celular), `mobile/office/engine.js` (cena, câmera, comportamento, rótulos), `office/rooms.js` (salas procedurais), `office/bot.js` (o bot 3D com o código do app: partículas, rosto por `repel`, humores e cores do `lib/mimo.mjs`, brilho e rastro). three.js 0.160 copiado em `office/vendor/` e carregado só quando a aba abre (pacote separado).
- **Procedural:** a semente é o id da sala, então cada sala é diferente e sempre igual a si mesma. Cada bot traz a mesa (tela na cor dele), um pufe na cor dele (onde dorme) e um objeto que combina com o nome/instruções (estantes para estudos, câmera para vídeo, rack para código, cofre para finanças, globo para web, cavalete para arte, relógio para rotinas, fliperama para jogos; senão aquário, telescópio, planta…). Na primeira vez que uma sala aparece, ela é decorada na sua frente, item por item (lembrado em `localStorage`).
- **Comportamento ao vivo:** trabalhando → senta na mesa (tela acende, balão com o passo atual); esperando aprovação → vai até a porta; desconectado → dorme no pufe; livre → passeia e conversa com outro livre ("…"); quando termina uma tarefa, comemora. Um bot que passa a trabalhar em outra sala voa pelo espaço até ela. Sem limite de bots: as partículas por bot diminuem conforme o time cresce.
- Controles: arrastar anda, rolar aproxima, clique duplo numa sala vai até ela, clique num bot abre a conversa; botões "Ver tudo" e um por sala. Embaixo: trabalhando, esperando, dormindo, tokens hoje; ao lado, "Agora no escritório".
- Conferido na janela real com os 11 bots e a sala "Estúdio" (captura). Não conferido: desempenho com dezenas de bots; o celular não tem a aba.

## 0.49.1 (versionCode 107) — Escritório: um andar só, com salas ligadas
- Pedido da pessoa: em vez de ilhas separadas, as salas formam **um andar só**, de tamanhos diferentes, ligadas. `mobile/office/rooms.js` agora tem `buildBuilding`: cada sala cresce com os bots dela (largura e profundidade variam pela semente do id), as salas ficam lado a lado em fileiras, com **porta nas paredes que dividem** e **uma porta no lado sul de cada sala** para um corredor ao longo da fileira, mais um corredor no lado oeste que liga as fileiras; tudo na mesma laje flutuante. Paredes: norte e oeste altas, sul baixa (para a câmera ver dentro).
- Os bots **andam de uma sala para outra** pelas portas: caminho A* numa grade única do andar (0,25 de passo), com portas, móveis e paredes como obstáculos (`findPath` do prédio, `roomAt`). Sem voo entre salas. Quem espera aprovação fica na porta da própria sala (o batente brilha); livres passeiam também por outras salas (18% das vezes).
- A câmera enquadra o andar todo ("Ver tudo"), e de novo ao mudar o tamanho da área enquanto a pessoa não mexeu.
- Conferido com os 11 bots reais (Escritório pequeno e Estúdio grande, ligados) e num teste com 10 bots em 3 salas. Não conferido: dezenas de salas e o desempenho delas.

## 0.50.0 (versionCode 108) — Escritório vivo e trabalho integrado no PC

- Selecionar um bot na cena ou na lista abre sua conversa dentro do escritório; botões das salas abrem a conversa da equipe. Painel ajustável/recolhível com busca, aprovações e acesso à criação de bots/salas. As prévias de arquivos continuam dentro do aplicativo, sem desmontar a cena.
- Rascunhos individuais preservados ao trocar bots pela navegação desktop; conclusão de envio não apaga o rascunho de outro bot selecionado. Conversa recolhida não captura arquivos colados/arrastados.
- Navegação: corrigida a ordem das coordenadas dos móveis, removido o trajeto direto quando não há caminho, validação nas fronteiras das células para não cortar quinas e destinos resolvidos para locais navegáveis.
- Ambiente: salas dimensionadas pelas fileiras de mesas, piso menos contrastado, iluminação mais uniforme, janelas visíveis, sofás, mesas de apoio e decoração. Bots com corpo mais definido e transições suaves.
- Plano completo e checklists em `docs/planos/escritorio-vivo.md`; capturas de referência em `docs/screenshots/escritorio-conversa-pc.png` e `escritorio-conversa-estreito.png`.
- Validação: **345 testes aprovados, nenhum pulado**, incluindo navegação com 1/8/24 bots, mensagem/resposta dentro da cena, rascunhos, arquivo, sala, manutenção do canvas e janela estreita. O escritório 3D permanece exclusivo do PC; o APK recebe os ajustes compartilhados de conversa.
- APK ARM64 compilado offline, versão 108 / 0.50.0; certificado SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`, compatível com as versões anteriores. SHA-256 do APK: `c49c05280890110ccea2f4f5b2a701c9b54dfd832281a9b7bc1b36ccf570218a`.
- Emulador x86_64: instalação por cima e abertura da versão 108 conferidas. A validação de conexão ao Termux ficou limitada: o ambiente preservado tem endpoint antigo sem serviço acessível e o aplicativo mostra “O backup contém um bot inválido” nos dados locais anteriores. Não foram apagados os dados do emulador nem considerada essa conferência como teste de execução completo. O teste integrado web usa supervisor isolado e passou.
- Entrega publicada em [v108](https://github.com/AugustodoBRT/Mybots/releases/tag/v108), com `mybots-v108.apk` e `.sha256`; o digest informado pelo GitHub coincide com o APK local. Código enviado em `836937f`.
- PC atualizado com `scripts/build-desktop.sh`. Serviço `mybots-pc` conferido `active/running`, reiniciado em 01/11/2026 às 14h02 (Brasília), interface HTTP 200. A janela real foi recarregada e confirmou a cena do escritório e o campo “Buscar bots no escritório”.

## 0.51.0 (versionCode 109) — tarefas e rascunhos no escritório

- Aba **Tarefas** no escritório: responsável, pedido, etapa informada ao vivo, estado, aprovações, cancelamento individual e última resposta disponível na conversa. O painel acompanha diretamente a seleção atual, sem fazer a tela inteira assinar cada atualização de progresso.
- Rascunhos de salas e anexos de bots/salas ficam preservados ao trocar de conversa durante a sessão. No PC, conversas de sala também aceitam anexos até 10 MB no total; os arquivos enviados são compartilhados com os membros pelos mecanismos existentes.
- `Esc` fecha primeiro a prévia e, depois, o painel do escritório; botões acessíveis permitem ajustar sua largura. O objetivo de tarefas em andamento passa a acompanhar o estado público do supervisor em uma prévia limitada.
- **345 testes aprovados**, nenhum pulado. O teste do escritório validou a criação e aprovação de uma pendência real em supervisor isolado, cancelamento, progresso ao vivo, envio de anexo de sala, troca de rascunhos/anexos e fechamento de prévia com `Esc`. Conferência visual em `docs/screenshots/escritorio-tarefas-pc.png`.
- APK ARM64 compilado offline, pacote `com.mybots.app`, versão 109 / 0.51.0; certificado SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`; SHA-256 do APK `383c6ce422d87164156a44afb79a388a464029b5268a05b1c9194b370679fd6e`.
- Emulador x86_64: instalação por cima e abertura da versão 109 verificadas. O teste de conexão ao Termux continua limitado pelo endpoint antigo e dados locais inválidos registrados na versão 108; nenhum dado foi apagado. O fluxo de aprovar/cancelar foi validado no navegador com supervisor isolado.
- Release pública [v109](https://github.com/AugustodoBRT/Mybots/releases/tag/v109), com APK e `.sha256`; o digest publicado confere com o arquivo local. Código enviado no commit `321d0e5`.
- PC atualizado com `scripts/build-desktop.sh`; serviço `mybots-pc` conferido ativo desde 01/11/2026 às 18h32 (Brasília). Janela real recarregada e abertura da aba Tarefas no escritório confirmada.

## 0.53.0 (versionCode 111) — acesso simples e contas Google pelo navegador

- Removidos, no celular e no PC, os níveis de acesso, “Onde ele vive”, os ajustes finos de permissões, a escolha de navegador e os painéis de conexão de e-mail/apps das contas da IA. Bots novos e existentes usam acesso total e presença automática; o único interruptor de permissão é **Controlar o celular**. Uma opção antiga que já bloqueava o controle continua respeitada na migração.
- Gmail, Agenda, Drive e outros serviços passam pelo navegador para todos os provedores. As ferramentas antigas de IMAP e os conectores da conta deixam de ser oferecidos ao modelo; nenhum conector precisa estar configurado para abrir um site. Quando faltar login, o bot pede que a pessoa entre na página. As instruções antigas são substituídas em conversas privadas e salas.
- **Ajustes → Conta e IA** permite guardar várias contas Google e abrir o login adicional no navegador compartilhado. Cada bot escolhe sua conta em **Perfil → Acesso → Conta Google**; a navegação usa essa conta, e o modelo recebe a orientação de conferir o e-mail antes de agir. Cadastrar um e-mail não representa uma autenticação concluída. Os logins do celular e do PC permanecem independentes.
- Todos os bots respondem pelo celular quando o PC estiver desligado ou sem a IA conectada. Quando houver uma IA disponível no PC, a execução passa para ele automaticamente. Pedidos não ficam numa fila artificial esperando o computador ligar; o bot deve explicar limitações de recursos indisponíveis.
- Contas Google e escolhas por bot ficam no backup. Corrigida também a validação do identificador de sessão do opencode (`ses_…`) no cache/backup: esse formato já era aceito pelo supervisor, mas impedia preparar uma atualização com os dados antigos.
- Testes do contrato antigo de níveis/aprovações foram atualizados para o acesso total; permanecem as verificações de privacidade entre bots, credenciais protegidas, isolamento de arquivos, cancelamento, Parar/Assumir, regras da carteira e limites das negociações.
- Validação: **348 testes aprovados, nenhum pulado**; ferramentas reais do Codex e Claude com APIs simuladas, navegador, arquivos, rotinas, carteira, salas, interrupção e migração. A conferência no navegador validou a seleção de conta, o interruptor do celular e a adição de outra conta. Capturas em `docs/screenshots/acesso-simplificado-pc.png` e `docs/screenshots/contas-google-pc.png`.
- Android x86_64: versão 111 instalada e aberta sobre os dados existentes; **48 testes embarcados passaram no emulador**. O cache com sessão do opencode deixou de ser recusado. Houve conexão ao supervisor durante a atualização; após reiniciar o emulador, o ambiente antigo do Termux voltou a falhar no início do supervisor. A autenticação real de contas Google e o controle de outros apps não foram declarados validados nesse ambiente. As APIs desses fluxos passaram nos testes isolados.
- APK ARM64 compilado offline, versão 111 / 0.53.0; certificado SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`, compatível com as versões anteriores. SHA-256 do APK: `a995ec632ec31a258e00d3bdf700ff3ac3facd2982ade5d6fe6e51e78f46b20e`.
- Publicação: [v111](https://github.com/AugustodoBRT/Mybots/releases/tag/v111), com APK e `.sha256`. O digest informado pelo GitHub coincide com o arquivo local. Código enviado em `d740607`.
- PC atualizado com `scripts/build-desktop.sh`; serviço `mybots-pc` ativo/running desde 02/11/2026 às 11h10 (Brasília), interface HTTP saudável e celular pareado. A janela aberta foi recarregada sem descartar campos de texto. A alteração de escritório que já estava no checkout e os arquivos de imagens do usuário foram preservados fora dos commits desta entrega.

## 0.53.1 (versionCode 112) — confirmação ao adicionar uma conta Google

- Relato: ao digitar um e-mail no perfil e tocar em **Adicionar**, o campo ficava vazio e nenhuma conta aparecia. Diagnóstico por consulta somente de leitura ao celular pareado: o supervisor ainda não oferecia `googleAccounts` nem `phoneControl`, enquanto o PC já usava a interface nova. A implementação antiga de `bot.update` ignorava `googleAccount` e devolvia sucesso.
- O cliente agora valida o endereço e exige que a resposta do celular confirme exatamente a conta salva. Se o celular ainda estiver na versão antiga, preserva o e-mail digitado e orienta atualizar e abrir o MyBots no celular. Erros do perfil aparecem em uma área fixa visível, sem depender da posição da rolagem.
- Com a versão atual, adicionar salva e seleciona a conta, limpa o campo e mostra **Entrar nesta conta no navegador**. O cadastro do e-mail continua separado da autenticação no Google.
- Validação: **349 testes aprovados, nenhum pulado**, incluindo a regressão com resposta de um supervisor antigo e a persistência com o supervisor atual. Teste da interface real exportada, com supervisor isolado: e-mail preservado e erro visível no caso antigo; conta adicionada, selecionada e botão de login presente no caso atual, em janela larga e estreita. Captura com endereço fictício em `docs/screenshots/conta-google-celular-desatualizado.png`.
- Android x86_64: instalação por cima e abertura da versão 112 / 0.53.1 confirmadas. O ambiente preservado do Termux continua sem concluir a inicialização no tempo da conferência; não foi apagado nem usado para declarar login real no Google validado. O fluxo de gravação foi exercitado com o supervisor isolado na interface exportada.
- APK ARM64 compilado offline e conferido como `com.mybots.app`, versão 112 / 0.53.1, somente `arm64-v8a`; certificado SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 do APK: `e4beb0bbcc63b3cec90da25db86267d6b7172f83e5972efd13307e8d532d4697`.
- Publicação: [v112](https://github.com/AugustodoBRT/Mybots/releases/tag/v112), marcada como a versão mais recente; APK e `.sha256` publicados, digest do GitHub igual ao arquivo local. Código enviado em `333d3f2`.
- PC atualizado por `scripts/build-desktop.sh`, serviço `mybots-pc` conferido ativo e interface saudável. A janela aberta foi recarregada após confirmar que não havia texto digitado para preservar. Permanecem fora do commit a alteração prévia de `Office.web.js` e os arquivos de imagens do usuário.

## 0.53.2 (versionCode 113) — recuperar a aba do bot após ela ser fechada

- Relato: o bot disse ter conferido o portal da faculdade, mas a janela só mostrava a aba do Google. Conferência somente de leitura dos registros da tarefa: `browser_read`, `browser_open` e `browser_tabs` falharam; não houve leitura bem-sucedida do portal nesse pedido. A resposta daquela tarefa não comprova o estado atual da atividade.
- Reproduzido com Chromium e com a janela Electron isolada: fechar a última aba do bot pela janela deixava a sessão apontando para uma página já encerrada, causando falha nos comandos seguintes. A inicialização agora verifica se há uma página viva e recupera uma aba quando necessário, sem usar ou fechar abas de outros bots. A transmissão da página também volta quando estava sendo acompanhada.
- Material de login/pagamento e referências a elementos da aba fechada são descartados. Fechar a aba ativa quando existe outra continua selecionando a restante; Parar continua encerrando apenas as abas do bot correspondente.
- As abas criadas pelo worker passam a registrar o identificador do bot na janela. O teste Electron verifica que a aba recuperada aparece na lista visível com o dono correto e com o endereço aberto pelo bot.
- A orientação entregue a todos os provedores em cada turno exige leitura bem-sucedida no pedido atual para dizer que conferiu um site. Se a consulta falhar, o bot deve avisar e distinguir dados anteriores de uma verificação atual; essa orientação não foi apresentada como garantia absoluta de comportamento do modelo.
- Validação: **350 testes aprovados, nenhum pulado**, incluindo os CLIs reais do Codex e Claude com APIs simuladas. A regressão falhou antes da correção com `Target page, context or browser has been closed` e passou depois; os testes cobrem recuperação da última aba, seleção da restante, retomada da transmissão, preservação de outro bot e endereço/identificação na lista de abas da janela Electron real em ambiente isolado.
- APK ARM64 compilado offline, versão 113 / 0.53.2, somente `arm64-v8a`; certificado SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`, compatível com a instalação anterior. SHA-256 do APK: `848dc9cfe964aab1e0a8aaf16c3d9e3a77b12dd5068a386be087617bff63b5a3`.
- Emulador x86_64: versão 113 instalada sobre os dados existentes e tela inicial aberta. A conferência nativa continua limitada pelo ambiente anterior do Termux, que ainda mostra preparação do núcleo; não foram apagados dados nem alegado teste do SIGAA real. A recuperação do navegador do PC foi validada na janela Electron isolada.
- Publicação: [v113](https://github.com/AugustodoBRT/Mybots/releases/tag/v113), marcada como a versão mais recente, com APK e `.sha256`; digest publicado igual ao APK local. Código enviado em `a0369a7`.
- PC atualizado com `scripts/build-desktop.sh`, depois de confirmar ausência de tarefas em execução. Serviço `mybots-pc` conferido `active/running` desde 02/11/2026 às 14h13 (Brasília), interface saudável. Como não houve alteração de interface nesta correção, não foi necessário recarregar a janela aberta. A alteração prévia de `Office.web.js` e os arquivos de imagens do usuário foram preservados fora dos commits.

## 0.54.0 (versionCode 114) — Beta, fase 1: o computador funciona sozinho

- O nó do PC passa a subir um supervisor completo próprio (`pc/local.mjs`): o mesmo código do celular, como processo filho, com banco em `~/.mybots-pc/supervisor/`, escutando só em `127.0.0.1:3221`. Ele se pareia sozinho com o próprio nó por loopback (código de uso único à parte, `pairing-local.json`, aceito só de endereço local) e usa o executor do nó, então sandbox, desktop e navegador do PC valem para os bots dele. Reinicia sozinho se cair; o pareamento é refeito se a porta ou o certificado do nó mudarem.
- A janela do PC escolhe a fonte dos dados: **Este computador** (supervisor próprio) ou **Celular** (como antes). Escolha em Ajustes → Celular, aviso "Usar só este computador" quando o celular some por mais de 2 minutos, rodapé "Só neste computador". Quem nunca pareou um celular começa no computador; quem já pareou fica no celular. Trocar de fonte reconecta as janelas sozinhas.
- Avisos dos bots do supervisor próprio saem como notificações do sistema (`notify-send`), com Aprovar/Recusar quando há suporte a ações.
- O supervisor próprio não aparece como "celular pareado" (não ocupa a ponte da janela nem gera o aviso de rede).
- Limites desta fase: cada lado guarda os seus próprios bots (a sincronização vem na Fase 4); o nível Livre continua só no celular; backup, senhas, e-mail e carteira continuam só nele.
- Lançador do serviço deste PC (`~/.mybots-pc/tailscale-userspace/mybots-node.mjs`, com o endereço do Tailscale) recebeu `local: {}`; cópia em `.bak` na mesma pasta.
- Validação: 353 testes aprovados (3 novos em `tests/pc-standalone.test.mjs`: bot, conversa e resposta sem celular; lista de métodos, Livre e troca de fonte; reinício do nó mantendo dados e pareamento). No PC real: supervisor próprio online, enxergando Codex, Claude, Antigravity e opencode com todos os modelos, banco novo vazio. Janela com a fonte "Este computador" não foi aberta à mão no PC real para não mudar a sua escolha atual (celular).

## 0.55.0 (versionCode 115) — Beta, fase 2: relé para conectar de qualquer rede

- Novo relé (`relay/server.mjs`): servidor mínimo que só liga dois sockets e encaminha bytes. Sem banco, sem arquivos, sem log de conteúdo. Três papéis (host = o PC esperando numa sala, guest = o celular, accept = a conexão de dados de uma sessão). Limites por endereço, de salas e de sockets, túnel ocioso fechado, `/health`.
- Segurança de ponta a ponta sem protocolo novo: o TLS 1.3 com certificado fixado e a prova HMAC da conexão direta correm por dentro do túnel. O relé não vê conteúdo e um relé ou intruso na sala é recusado pelo certificado (teste dedicado). A sala é derivada do segredo do pareamento.
- Celular (`supervisor/link.mjs`, `supervisor/relay.mjs`): tenta primeiro a rede local e o Tailscale; o relé entra em paralelo se a direta falhar ou passar de 1,5 s. Conectado pelo relé, testa a direta a cada 45 s e volta a ela sozinho. O estado do link passa a informar `via` (direto ou relé). O QR leva o endereço do relé e celulares já pareados o aprendem na próxima conexão direta.
- PC (`pc/server.mjs`): espera em uma sala por celular pareado (só saída, nada aberto em casa), reconecta com pausa crescente e entrega cada túnel ao mesmo servidor TLS da conexão direta. Sem relé configurado, nada muda.
- Correção achada nos testes: o `ws` entrega os primeiros bytes junto do handshake logo depois do `open`; o stream do túnel agora é criado antes do `open`, senão o ClientHello se perdia.
- VM da Oracle (São Paulo, Ubuntu 24.04, x86_64, 1 GB): bot antigo (`multi_bot.py`) e pasta `~/extrator` apagados a pedido (código já no GitHub); Node 22.23.4 pelo tarball oficial com hash conferido; porta 3240 aberta na Security List e no iptables (salvo em `rules.v4`); serviço systemd `mybots-relay` (usuário comum, reinício automático, 300 MB de limite, sistema de arquivos protegido).
- Validação: 359 testes aprovados (6 novos em `tests/relay.test.mjs`: relé como cano e recusas, limite por endereço, QR e configuração, conexão e turno de bot completo pelo túnel com volta à direta, certificado fixado contra impostor na sala, sem relé nada muda). Teste real contra o relé da VM: PC na sala, celular de teste conectou pelo relé em ~2 s e um turno completo levou 64 ms.
- Limites: o endereço do relé está embutido como padrão do beta (`MYBOTS_RELAY` troca); a porta 3240 pode ser barrada por redes restritivas; o relé não tem autenticação própria (a proteção é a sala secreta e o TLS fixado), então um abuso de banda por quem conhece uma sala só afetaria essa sala.

## 0.56.0 (versionCode 116) — Beta, fase 3: registro de mudanças

- Banco na versão 13: tabelas `sync_state` (id único do aparelho, contador, indicador de aplicação) e `changes` (uma linha por registro: tabela, chave, `seq` local, `lamport`, `origin`, `at`, `deleted`). O registro é mantido por gatilhos do SQLite (inserir, atualizar, apagar), então nenhuma escrita escapa, venha de onde vier.
- Acompanhados: bots, mensagens, mensagens de salas, memória, permissões (grants), salas, rotinas, pendências e as configurações da pessoa (nome, tema, contas Google, fuso). Só no aparelho: tarefas, sessões das IAs, aprovações, atividade, notificações, batimentos, conectores, uso, passos e downloads do navegador, negociações, habilidades, limites, pausas de fila e dados de pareamento.
- Atualização de bancos existentes: tudo o que já existe entra no registro, com o horário do próprio registro (mensagens e bots usam o horário do conteúdo; o que não tem horário vale como nunca editado). Repetir a etapa não duplica nada nem muda o id do aparelho.
- `changesSince(after, limit)`: páginas de mudanças com o conteúdo atual (lido na hora) ou marca de apagado; `withoutLogging` para a Fase 4 aplicar mudanças do outro aparelho sem devolvê-las. RPCs `sync.status` e `sync.changes` no supervisor (celular e PC usam o mesmo código).
- Desempenho medido: migrar 100 mil mensagens em 339 ms; 5 mil inserções com registro em 430 ms (0,09 ms cada); 2 mil atualizações da mesma mensagem (streaming) em 144 ms; página de 1000 mudanças em 27 ms.
- Validação: 367 testes aprovados (8 novos em `tests/changes.test.mjs`: id e contador, uma linha por registro, o que não entra, configurações da pessoa, paginação e apagados, `withoutLogging`, atualização de banco existente sem duplicar, RPCs). Os três testes que conferiam a versão do banco passaram de 12 para 13. Não há mudança visível na tela nesta fase.
- Limites: esta fase só prepara a sincronização; nada é enviado entre os aparelhos. O PC próprio e o celular passam a ter ids de aparelho diferentes automaticamente.

## 0.57.0 (versionCode 117) — Beta, fase 4: celular e computador se sincronizam

- Novo motor `pc/sync.mjs`, no nó do PC: puxa as mudanças do celular para o supervisor próprio do computador e as do computador para o celular, em páginas de 300, com progresso. Dispara ao conectar, a cada evento de dado (no máximo uma rodada por segundo), a cada minuto e pelo botão "Sincronizar agora". Cursores por par de aparelhos em `sync-state.json`; aparelho reinstalado é lido de novo desde o início sem duplicar.
- Banco na versão 14: `applyChanges` aplica a versão mais recente (horário, contador de Lamport, id do aparelho) sem devolvê-la, guarda a versão de origem no registro, move o contador de Lamport, e registra conflito em Atividade nos dois aparelhos quando os dois editaram o mesmo registro com conteúdo diferente (até 20 por rodada). Anexos entram no registro; rotinas só registram mudança de conteúdo e liga/desliga (rodar não conta como editar). Permissões não são aplicadas do outro aparelho; o nível de acesso guardado de um bot nunca sobe.
- Rotinas compartilhadas rodam em um aparelho só: o celular enquanto está ligado, o computador enquanto o celular está fora de alcance. Achado nos testes: o produto já normaliza todo bot para acesso `full` e casa `any` ao ler (`defaultBotAccess`), então o "dono" das rotinas é decidido pela presença do celular, não por `home`.
- Arquivos: as linhas dos anexos sincronizam e os bytes vêm em partes de 3 MB, até 20 MB; maiores ficam onde foram criados.
- Segurança: as chamadas `sync.*` só passam pelo nó (o celular as aceita só do computador pareado e a janela é recusada); campos gravados vêm de lista fixa de colunas, nunca do que o outro aparelho enviar; tamanhos e tipos validados.
- Tela: cartão "Sincronização" em Ajustes → Computador (celular) e em Ajustes → Celular (janela), com estado, "Copiando n de N", conflitos e "Sincronizar agora" na janela. Depois da primeira sincronização a janela abre no MyBots do próprio computador por padrão.
- Validação: 379 testes aprovados na suíte inteira, exceto o teste da janela Electron (`electron-browser.test.mjs`), que falhou uma vez sob carga (navega a um site externo) e passou isolado, igual nas execuções anteriores. Novos: `tests/sync.test.mjs` (10: primeira cópia, dois sentidos sem eco, versão mais recente e conflito, apagar, nível de acesso, rotinas e dono, arquivos, aparelho reinstalado, histórico grande com falha no meio, versão incompatível), um de ponta a ponta com a fiação real (celular pareado, nó, supervisor do PC e janela, ao vivo nos dois sentidos) e a migração 13→14.
- Não testado: com o celular de verdade (volume real de mensagens, relé fora de casa) e a tela no celular. O celular precisa do v117 para sincronizar; com o v116 o computador avisa "o celular precisa do MyBots mais novo".

## 0.58.0 (versionCode 118) — Beta, fase 5: fechamento

- Estado da conexão: o `Link` do celular e o nó do PC passam a saber por onde a conexão foi feita (`pathOf` em `supervisor/discovery.mjs`: `local`, `lan`, `tailscale`, `internet` ou `relay`; sem endereço remoto é relé). O celular mostra em Ajustes → Computador ("Conectado pela rede local", "pelo relé do MyBots (de fora de casa)"…); a janela mostra em Ajustes → Celular e, no rodapé, o estado da sincronização.
- Sincronização: "Conferir tudo de novo" (`desktop.sync` com `reset`) zera só os cursores de leitura e roda uma rodada; nada é apagado e o que já é igual é ignorado. A data da primeira sincronização é mantida.
- Textos: privacidade passa a dizer que os dados ficam nos dois aparelhos e que o relé só encaminha dados cifrados; novo cartão "Versão beta" em Ajustes → Sobre com o que está em teste e os limites. README com a seção do beta.
- Migração e posse dos bots: sem etapa à parte. A migração é a primeira sincronização (validada com o celular real: 30 bots, 790 mensagens, 7 salas, 3 rotinas e 67 anexos, sem conflitos). A posse ficou como a presença do celular decide as rotinas, porque o produto já normaliza todo bot para casa `any`.
- Validação: testes novos de caminho da conexão (`pathOf`, caminho `local` direto e `relay`), de "Conferir tudo de novo" e da fiação real.
- Fora desta versão, por decisão: relé também na porta 443 (exigiria abrir outra porta na Oracle e uma lista de relés no cliente); diagnóstico exportável; sincronização de permissões e senhas.

## 0.59.0 (versionCode 119) — Beta, fase 6: o app do celular sem Termux

- **Canal seguro do app** (`mobile/pc-channel.js`, JS puro com `@noble/curves`, `@noble/ciphers` e `@noble/hashes`, o mesmo código no celular e no PC): pareamento com código de uso único do QR (96 bits) que também prova ao celular que o PC é o certo; segredo de 256 bits entregue já dentro da sessão cifrada; em cada conexão chaves novas X25519 (sigilo futuro), ChaCha20-Poly1305 com contador por sentido e prova HMAC dos dois lados sobre todo o aperto de mão. Quadros pequenos até o outro lado provar quem é (um desconhecido não faz o PC guardar megabytes), junção de pedaços em tempo linear, decodificador UTF-8 próprio (o Hermes pode não ter `TextDecoder`) e fonte de aleatoriedade injetável (SecureRandom do Android, pelo módulo nativo).
- **PC** (`pc/app-channel.mjs`, `pc/server.mjs`, `pc/ui.mjs`): porta própria do app (a do nó + 3, 3233 por padrão) e o túnel do relé, distinguido pelo primeiro byte (TLS 0x16 do Termux, "M" do canal do app). A porta TLS do Termux ficou exatamente como era (uma primeira versão farejava também a porta TLS e quebrava o handshake do Termux: o teste do supervisor próprio pegou e foi desfeito). Celulares do app ficam em `apps.json`, separados dos do Termux, e usam o MyBots próprio do computador pelo mesmo caminho da janela (`ui.serve`), com a lista fechada de métodos; recusado o que é da tela do PC (salvar em Downloads, microfone, QR, escolha de fonte, botões de sincronizar, esquecer celulares) e todo `sync.*`. Avisos dos bots passam ao app. Pareamento também pelo relé, numa sala nomeada a partir do código do QR enquanto ele vale. Lista de celulares do app na janela (Ajustes → Celular) com **Esquecer**, que corta o acesso na hora e tira a sala do relé.
- **App** (`mobile/pc-client.js`, `mobile/pc-backend.js`, `mobile/components/Setup.js`, `mobile/App.js`, `mobile/components/Settings.js`): primeira tela "Bem-vindo" com "Ler o QR do computador" e o caminho avançado do Termux; o `SupervisorClient` de sempre conversa com o PC por um socket que se faz passar por WebSocket (o resto do app não muda); pareamento guardado cifrado pelo Keystore (novas funções `readPcLink`, `savePcLink`, `clearPcLink` e `randomBase64` no módulo nativo); Ajustes → Computador mostra o estado e permite parear de novo ou esquecer; Ajustes → Termux (avançado) traz o tutorial do processo todo e o botão para ativar (e "Voltar a usar só o computador"). Escondido sem Termux: backup, senhas e carteira, controle do celular, nível Livre. Quem já usava o Termux continua exatamente como estava. Corrigido no caminho: o cache de conversas descartava a escolha do backend a cada salvamento.
- **Segurança do Android**: liberar tráfego sem TLS para qualquer endereço foi barrado e não foi feito. O app só fala sem TLS com o relé e o loopback (`network_security_config.xml`); por isso o modo sem Termux conecta pelo relé, inclusive em casa, e depende dele estar no ar. Liberar a rede local fica como decisão do dono.
- **Validação**: testes novos `tests/pc-channel.test.mjs` (9: pareamento, mensagens de 1 MB em pedaços de 7 bytes, nada legível na rede, segredo errado, homem no meio, código de uso único, adulteração/repetição/troca de ordem, desconhecidos e quadro enorme, fonte de aleatoriedade) e `tests/pc-app.test.mjs` (7, com o `SupervisorClient` real do app contra um nó real: QR, pareamento direto e pelo relé, ler e escrever o MyBots do PC, métodos recusados, estranhos, janela e app juntos, esquecer um celular) mais o da escolha do backend no cache.
- **NÃO testado**: o app em Android de verdade ou no emulador (o novo caminho do React Native, a tela de boas-vindas, o leitor de QR, o módulo nativo e as bibliotecas de criptografia no Hermes rodaram só como JavaScript em Node e em compilação). Também não foi testado: o desempenho da criptografia em JS num celular fraco, nem avisos com o app em segundo plano (só com o app aberto) e o navegador ao vivo do bot sem Termux (não implementado).

## 0.60.0 (versionCode 120) — Etapa 0 da distribuição: relé com TLS (wss, porta 443)

- **VM da Oracle**: Caddy 2.11.7 (repositório oficial) com `mybots-rele.duckdns.org { reverse_proxy 127.0.0.1:3240 }`, certificado Let's Encrypt obtido sozinho (desafio na 443) e renovação automática; `duckdns.timer` (a cada 5 min, `~/duckdns-update.sh` lê `~/.duckdns-token` e não imprime o token); iptables abriu 443 e 80, salvo em `/etc/iptables/rules.v4`. O relé (`relay/server.mjs`) foi atualizado na VM e continua em `0.0.0.0:3240`, então o `ws://` antigo segue valendo.
- **Código**: `DEFAULT_RELAY` agora é `wss://mybots-rele.duckdns.org`; `validRelay` já aceitava `wss://`. `relayCandidates` tenta o `wss://` e cai para o `ws://136.248.104.150:3240` (PC e Termux: `dialRelay`, `acceptRelay`, `hostRelay`); um relé definido à mão em `MYBOTS_RELAY` não tem reserva. O relé lê `X-Forwarded-For` quando a conexão vem do loopback (atrás do Caddy todo cliente parecia o mesmo endereço e o limite de 24 por endereço valeria para todos juntos) e aceita `tls: {key, cert}` para os testes.
- **Android**: `mobile/pc-client.js` usa só `wss://` (um pareamento feito com o IP antigo é movido para o nome por `secureRelay`); `network_security_config.xml` perdeu o IP do relé: só `127.0.0.1` e `localhost` sem TLS. A segurança não enfraqueceu: o certificado é verificado pelo Android e o canal de ponta a ponta continua por dentro.
- **Validação**: testes novos de `wss://` com certificado de teste (túnel nos dois sentidos, certificado realmente verificado, endereços, reserva, `X-Forwarded-For`, `secureRelay`); teste real opt-in `tests/relay-real.test.mjs` contra a VM: PC conecta em ~340 ms, celular + sessão ~450 ms, ida e volta de bytes 32–88 ms (média ~42 ms) pelo `wss://`.
- **NÃO testado**: o app sem Termux (v119/v120) em Android de verdade ou no emulador, nem a conexão `wss://` a partir do Android (TLS do sistema com o certificado Let's Encrypt, em redes reais). Também não testado: a renovação do certificado (só a emissão) e a queda do DuckDNS.

## 0.61.0 (versionCode 121) — Fase 1 da distribuição: instaladores do PC (Linux)

- **Empacotamento**: `packaging/` (electron-builder 26, Electron 44.9.3) gera AppImage e .deb a partir de `dist/stage` (`scripts/stage-desktop.mjs`: mesma estrutura de pastas do repositório, interface `pc/ui` já exportada, `ws`, `playwright-core`, `qrcode`, `selfsigned`, `electron-updater`). Sem asar (as IAs e o supervisor leem arquivos do app com um Node comum); o `afterPack` copia os `node_modules` aninhados, que o electron-builder omite. As IAs e o Chrome não vão junto.
- **Um app só**: no app instalado o Electron sobe `pc/node.mjs` como filho (`ELECTRON_RUN_AS_NODE`), reinicia se cair e o encerra ao sair (sair do app = bots offline; na bandeja o item diz isso). Um lançador `node` em `<pasta do nó>/bin` (variável `MYBOTS_NODE`, `lib/node-binary.cjs`) serve ao que as IAs iniciam (servidor de ferramentas). PATH do shell de login é herdado (npm global, nvm). No desenvolvimento nada muda: a janela só se liga ao serviço systemd.
- **Primeira execução** (`desktop/electron/welcome.html`, também no menu da bandeja): IAs instaladas/conectadas com o comando para instalar e entrar, Chrome (opcional, a janela tem navegador próprio) e o QR do celular. `node pc/node.mjs doctor` e `pair --json` alimentam a tela.
- **Atualização**: Release rolante `pc-latest` (pré-lançamento, não é a "latest" do APK) com `latest*.yml`. AppImage e Windows baixam sozinhos; .deb e macOS avisam com o link (a cada 6 h e ao abrir).
- **Portabilidade (1.0, parcial)**: ver PLANO-DISTRIBUICAO.md seção 5.
- **CI**: `.github/workflows/desktop.yml` (testes informativos, interface, matriz de empacotamento, publicação em `pc-latest`).
- **Validação**: testes novos (`desktop-updates`, `platform`: certificado, processo, pânico, pastas). O app empacotado foi aberto aqui (diretório desempacotado e AppImage): nó sobe, janela carrega a interface, assistente abre e lê as IAs e gera o QR. Um erro meu no meio do caminho (o `if` do modo oculto) foi pego pelo teste `electron-browser`.
- **NÃO testado**: instalação do .deb em Debian/Ubuntu limpos; AppImage em Ubuntu 24.04 (restrição de userns do AppArmor, documentada no README); atualização automática de ponta a ponta (não há versão anterior publicada); a CI no GitHub (nunca rodou); Windows e macOS inteiros; o app sem Termux em Android de verdade (v119 em diante).

## 0.62.0 (versionCode 122) — Windows: portabilidade do PC (beta)

- **Auditoria do que quebrava no Windows** e correção de cada ponto:
  - **Início das IAs** (`lib/cli-bin.cjs`): no Windows o npm instala `codex`, `claude`, etc. como `.cmd`, que o Node não inicia sem shell (e um shell poria o prompt numa linha de comando). O atalho é lido, acha-se o JavaScript por trás e ele roda direto com o Node, com os argumentos intactos; `.exe` roda como está. Usado por todos os executores (Codex, Claude, Antigravity, opencode e a lista de modelos). Em Linux, macOS e Android nada muda. Entrou também no pacote do supervisor do Termux.
  - **Chrome** (`pc/chrome.mjs`): o caminho `/usr/bin/google-chrome-stable` estava fixo. Agora acha Chrome (ou Edge no Windows) por sistema, lê a versão pelo arquivo no Windows (o `chrome.exe --version` não imprime nada lá), usa o user agent do sistema certo e a pasta de perfil do "Meu Chrome" de cada sistema. A flag do Wayland só vale no Linux.
  - **Processos** (`pc/platform.mjs`): `killTree` (grupo de processos no Linux e macOS, `taskkill /T` no Windows) no lugar de `process.kill(-pid)`; `openCommand` para abrir arquivos (`explorer`, `open`, `xdg-open`); `noticeCommand` para avisos (toast por PowerShell, `osascript`, `notify-send`), com o texto sempre no ambiente e nunca dentro do comando.
  - **Lançador `node.cmd`**: o supervisor próprio e as habilidades não podem iniciar um `.cmd`; passam a usar o próprio programa rodando como Node puro (`nodeRun` em `lib/node-binary.cjs`).
  - **Janela e início**: início com o Windows e o macOS pelo `setLoginItemSettings` (uma vez, só no app instalado); dicas de cliente do navegador da janela por sistema; `windowsHide` em todos os processos filhos para não piscar console.
- **Validação**: 420 testes aprovados (9 novos em `tests/cli-bin.test.mjs` e `tests/platform.test.mjs`, com atalhos reais do npm, a ordem do PATH, um prompt cheio de caracteres de shell, texto hostil em avisos, Chrome por sistema e árvore de processos). Tudo com funções de sistema simuladas, em Linux.
- **NÃO testado**: tudo isso num Windows de verdade (é o roteiro de [windows.md](windows.md)); o toast por PowerShell; o instalador NSIS e o workflow do Windows no GitHub nunca rodaram antes desta versão. Segue sem isolamento no Windows (Codex só leitura, Claude com cartões de aprovação) e sem controle de tela e ditado.

## 0.63.0 (versionCode 123) — Computador só com Claude: criar bot funciona

- **Defeito achado no primeiro teste no Windows** (instalado só o Claude Code): o assistente de primeira execução reconhecia o Claude, mas a tela de criar bot só pedia o Codex e não oferecia nenhum modelo. Causa: o modelo padrão (`defaultSelection` do `state.get`) era escolhido só entre os modelos do próprio supervisor (Codex), ignorando as IAs do computador; sem Codex o padrão vinha vazio e a tela assumia "Codex", sem modelos para escolher. O resumo de conexão (`connection`) também só olhava o Codex.
- **Correção**: o padrão sai do catálogo completo (próprios + do computador), mantendo o Codex quando existe; o resumo de conexão conta as IAs logadas só no computador ("Claude conectado", "Codex e Claude conectados"); a tela de modelos, sem escolha feita, parte da IA do primeiro modelo oferecido.
- **CI**: o workflow ganhou o destino `release` (só tags `pc-*`, nunca as do app) para publicar uma pré-Release à parte, como `pc-windows-beta`, sem as listas de atualização e sem tocar a `pc-latest` do Linux.
- **Atualização com botão, como no celular** (`desktop/electron/updates.js`, `updates-core.js`, `preload.js`, `mobile/components/DesktopUpdate.js`): a janela mostra "Nova versão X · Atualizar e reiniciar" (e a linha de versão com "Procurar atualizações" em Ajustes → Sobre); o clique baixa, mostra a porcentagem, instala em silêncio e o app abre sozinho de novo. Nada é baixado antes do clique. Windows e AppImage fazem o ciclo inteiro; o `.deb` e o macOS sem assinatura não conseguem se instalar sozinhos, então o botão leva à página de download. A lógica é uma máquina de estados pura e testada (`nextState`): o aviso periódico nunca interrompe um download, uma falha volta ao botão com o motivo.
- **Porta do app** (`pc/server.mjs`): a porta do app (a TLS + 3) usa a porta *pedida* e não a sorteada, e, se estiver ocupada, usa outra livre em vez de impedir o nó de subir. O defeito travou uma execução da suíte por 9 minutos (colisão de portas entre testes) e podia impedir o nó de iniciar num computador com a 3233 ocupada.
- **Validação**: `tests/only-claude.test.mjs` reproduz o caso (computador só com Claude: padrão, conexão, criar bot e a resposta do Claude) e confere que quem tem Codex e Claude continua com o Codex como padrão.

## 0.64.0 (versionCode 124) — Canal de atualização do computador para Linux, Windows e macOS

- **Canal único** (`pc-latest`): a CI publica Linux (AppImage e .deb), Windows (.exe) e macOS (.dmg, Apple Silicon e Intel) juntos, cada um com a lista de atualização do seu sistema (`latest-linux.yml`, `latest.yml`, `latest-mac.yml`) e o `.sha256`. É onde o app procura versões novas. A pré-Release `pc-windows-beta`, usada só para o primeiro teste no Windows, fica como histórico.
- **Botão de atualizar em todos**: Windows e AppImage baixam, instalam e reiniciam sozinhos ao clicar; .deb e macOS sem assinatura não conseguem se instalar sozinhos (limite do sistema), então o botão abre a página de download.
- **Esta versão não traz funcionalidade nova**: é o veículo para o seu Windows 0.63.0 ver "Nova versão 0.64.0 · Atualizar e reiniciar" e o ciclo completo ser exercitado de verdade pela primeira vez.
- **Validação**: o Windows 0.62.0 e o 0.63.0 foram instalados e usados num Windows de verdade (a pessoa relatou que funciona; o defeito do Claude sozinho foi achado e corrigido nesse teste). O macOS **nunca foi testado**, nem compilado antes desta versão. O ciclo de atualização (clicar, baixar, reiniciar) ainda não foi visto de ponta a ponta.

## 0.65.0 (versionCode 125) — O Linux do dono passa a usar o app oficial

- **O PC Linux do dono passou a rodar o AppImage oficial** (0.64.0), no lugar do modo de desenvolvimento, e atualiza pelo botão. Troca feita com os dados preservados (mesma pasta `~/.mybots-pc`, backup em `~/.mybots-pc.backup-20261103`), serviço `mybots-pc` desabilitado (arquivos mantidos) e o launcher `mybots-desktop` apontando para o AppImage. Conferido depois da troca: portas 3230, 3232 e 3233, supervisor próprio, as quatro IAs, 11 bots, celular reconectado e sincronização em dia.
- **Defeito achado na troca** (`desktop/electron/hypr-core.js`): a janela do app instalado tem a classe `mybots` e a do modo de desenvolvimento `mybots-desktop`; o app só procurava a segunda. No Hyprland, sem achar a janela ele a escondia em vez de estacioná-la no workspace especial, que existe para o navegador dos bots, dentro da janela, continuar renderizando. Agora aceita as duas classes (a regra do Hyprland também). O `.deb` anuncia a classe certa (`StartupWMClass: mybots`).
- **`MYBOTS_PC_ADVERTISE`** (`pc/platform.mjs`, `pc/node.mjs`): endereços extras que o PC oferece ao celular, por exemplo o do Tailscale quando ele roda sem interface de rede (modo usuário), que o lançador próprio do dono anunciava. Só nomes e IPs simples, até 4.
- **`scripts/build-desktop.sh` ganhou uma trava**: num computador que usa o AppImage oficial ele não faz nada (reescreveria o launcher com o de desenvolvimento). `FORCE_DEV=1` volta ao modo antigo.
- **Entrega do PC mudou**: não é mais `build-desktop.sh`; é publicar os instaladores pela CI (`pc-latest`) e clicar em Atualizar no app (ver PLANO-DESENVOLVIMENTO.md).
- **Validação**: `tests/hypr.test.mjs` (classe da janela, regra de estacionar e endereços extras). Esta é a primeira versão que o app instalado (Windows e AppImage) deve oferecer pelo botão.

## 0.66.0 (versionCode 126) — PDF no MyBots do computador

- **Defeito achado no primeiro uso por outra pessoa** (um amigo no Linux): o bot respondeu "não consegui ler os PDFs: o app MyBots não está ativo". Causa: ler e criar PDF dependia do **app do celular** (leitor nativo do Android, `browser.device('pdfRead')`). No MyBots que roda só no computador (Fase 1) não há esse app, então **PDF nunca funcionou lá**. Lacuna minha da Fase 1.
- **Correção** (`pc/pdf.mjs`, ligado em `supervisor/index.mjs` só quando o supervisor é o do computador): o computador lê o PDF sozinho, com `unpdf` (pdf.js, que não executa scripts do arquivo), devolvendo o texto de cada página no mesmo formato do leitor do celular. Faixas de páginas respeitadas, limite de 30 s, PDF com senha e arquivo danificado com mensagem clara. Um PDF **só de imagens (escaneado)** diz isso, em vez de devolver páginas em branco. Ler as páginas **como imagem** e **criar PDF** ainda não existem no computador (precisam de um renderizador/navegador); criar PDF responde com o que fazer no lugar (Word, planilha ou HTML). No supervisor do celular nada mudou.
- **Dependência nova**: `unpdf` 2.1.0 (3,7 MB, JavaScript puro; o renderizador opcional não é instalado).
- **Validação**: `tests/pdf-computer.test.mjs` (PDF real do repositório com acentos, faixas de páginas, PDF só de imagens, arquivo falso e danificado, criar PDF, e o caminho completo pelo supervisor do computador comparado com o do celular).
- **Segundo erro do mesmo relato, em aberto**: "o navegador do MyBots não respondeu" (Google Drive). **Não reproduzido**: no app instalado (AppImage) do dono o navegador dos bots funciona (visão ao vivo com quadros e sem erro). Pede o `node.log` e o ambiente do amigo (como instalou, se há Chrome, o modo de navegador do bot).

## 0.67.0 (versionCode 127)

- **Janela invisível no Hyprland**: aberto pelo menu (via `systemd --user`) o app não recebia `HYPRLAND_INSTANCE_SIGNATURE`, achava que não estava no Hyprland e deixava a janela no workspace escondido `special:mybots`. Agora `findHypr()` (`desktop/electron/main.js`) descobre o Hyprland em execução pela pasta de sockets em `$XDG_RUNTIME_DIR/hypr`.
- **Atualização com 404**: se o download falhar (o feed pode ter passado para uma versão mais nova), o app mostra o erro e verifica de novo na hora (`desktop/electron/updates.js`).
- **README**: badges com a versão atual de Android, Linux, Windows e macOS, lidas das Releases.

## 0.68.0 (versionCode 128): MyBots no iPhone (web app)

- **Web app do iPhone**: a mesma interface do app, exportada para o navegador (`scripts/build-pwa.mjs`) e publicada em `https://mybots-rele.duckdns.org/` (`scripts/publish-pwa.sh`). Sem Termux: o computador é o backend, pelo mesmo canal cifrado do Android sem Termux (`mobile/pc-channel.js`, `pc-client.js`).
- **Pareamento**: Ajustes → Celular → **Mostrar QR (iPhone)** (e "Copiar o link") no computador; a câmera do iPhone abre `…/#p=<pareamento>`. O pareamento vai no fragmento (nunca chega a um servidor), a página o guarda e limpa a barra de endereço. Reserva: colar o link.
- **Só relé**: página HTTPS não abre `ws://` do computador; `pc-client.js` pula o caminho direto quando `location.protocol === 'https:'`.
- **Servidor**: Caddy da VM serve o site estático e continua encaminhando WebSocket e `/health` ao relé; CSP restringe a página a falar só com o relé; backup em `/etc/caddy/Caddyfile.bak-pwa`.
- **Ajustes de interface**: em quem usa o computador como base (Android sem Termux e iPhone) a Início diz "No computador" e "Bots e conversas ficam no computador"; anexos pelo seletor do navegador; arquivos do bot viram download (`mobile/web-file.js`); sem ditado (o microfone do teclado faz isso).
- **Validação**: `tests/pwa.test.mjs` (link do iPhone, `parseQr` com fragmento, só relé em HTTPS), `tests/link.test.mjs` (QR do iPhone), teste de ponta a ponta no Chrome (`.build-tools/pwa-e2e.mjs`: pareia pelo link, recarrega sem duplicar aparelho, bot do computador aparece, com a CSP) e a página em produção (carrega sem erro e abre o WebSocket do relé).
- **Limites**: sem notificações em segundo plano, navegador ao vivo, senhas e carteira; depende do computador ligado; o Safari apaga dados de sites após 7 dias sem uso fora da Tela de Início.

## 0.69.0 (versionCode 129): várias contas de cada IA

- **Contas extras por IA** (`lib/accounts.mjs`): além do login da própria IA (a "conta principal", que nunca é tocada), dá para criar contas extras de Codex, Claude, Antigravity e opencode, no celular (Termux) e no computador. Cada conta é uma pasta em `~/.mybots-accounts/<ia>/<conta>` (0700) entregue ao comando da IA pela variável que ela já lê: `CODEX_HOME`, `CLAUDE_CONFIG_DIR`, `XDG_*_HOME` (opencode) e `HOME` (Antigravity, experimental). O bot guarda só o nome (`aiAccount`, um id curto como `trabalho`), então dois aparelhos com uma conta de mesmo nome se entendem mesmo cada um guardando o próprio login. Sem conta escolhida (ou com um nome que o aparelho não tem), vale a principal.
- **Entrar numa conta**: Ajustes → Contas de IA → Adicionar conta → o app mostra o comando exato (por exemplo `CODEX_HOME="…" codex login`) para colar no Termux ou num terminal do computador; **Verificar** lê quem entrou. Uma IA conta como conectada quando qualquer conta dela está, e o catálogo de modelos vem da primeira conectada.
- **Escolher no bot**: o campo **Conta** aparece ao lado de IA, modelo e raciocínio (perfil, conversa e novo bot) quando há mais de uma conta da IA onde o bot vive. Trocar de conta (ou de IA) começa uma sessão nova, porque a sessão mora na pasta da conta que a fez.
- **Execução**: `runReply` (`supervisor/queue.mjs`) entrega o ambiente da conta ao executor da IA; no computador o isolamento (bubblewrap) esconde a pasta de todas as contas e monta de volta só a da vez, e esconde o login principal da própria IA quando o turno usa uma conta extra (`sandboxFor`). No Termux os wrappers do Claude, do Antigravity e do opencode compartilham a pasta e levam a variável para dentro do proot (testado só com um `proot-distro` de mentira).
- **Operações** (`ai.accounts`: listar, adicionar, remover, verificar, mostrar o comando): no supervisor do celular direto, no computador pelo nó (`link.aiAccounts`, mensagem `ai_accounts`); o estado traz `aiAccounts: { here, computer }` e o nó informa as contas junto do status.
- **Defeito antigo achado e corrigido**: o supervisor do computador nunca recebia `MYBOTS_DEVICE_KIND=computer` (só os testes passavam `kind`), então se achava um celular; isso desligava a leitura de PDF pelo computador da v126 e o filtro de rotinas por aparelho. `pc/local.mjs` agora define a variável.
- **Validação**: `tests/ai-accounts.test.mjs` (ids, pasta privada, limites, ambiente de cada IA, comando de entrada, execução com a conta escolhida, sandbox, supervisor ponta a ponta), `tests/ai-accounts-pc.test.mjs` (app → supervisor do computador → nó, e `deviceKind`), CLIs reais do Codex e do Claude (conta nova sem login, principal intacta), tela no Chrome.
- **Limites**: o login de cada conta é feito pelo terminal (como o da conta principal); no Windows e no macOS não há isolamento, então um comando de bot poderia ler as pastas das contas; Antigravity com conta extra é experimental; o limite de uso mostrado (5 horas e semana) é o da conta principal.

## 0.70.0 (versionCode 130): capacidade das IAs na barra lateral

- **Cinco horas e semana separadas**: a barra lateral (e o trilho estreito dos Ajustes) mostra, para cada IA, o que resta da janela de 5 horas e da semana, cada uma com a própria barra (`AiMark` em `mobile/components/DesktopShell.js`). Antes só aparecia a de 5 horas.
- **Claude aparece sozinho**: o Claude Code só informa os limites junto de uma resposta, então a barra do Claude ficava vazia até o primeiro uso. Agora, com o Claude conectado e sem números (ou com números de mais de 2 horas), o supervisor faz uma pergunta mínima ao Haiku para ler os limites, no máximo uma vez a cada 2 horas e nunca duas em 10 minutos (`refreshClaudeLimits` em `supervisor/index.mjs`).
- **Antigravity e opencode**: não informam o consumo da assinatura, então não têm barra.
- **Validação**: `tests/ai-accounts.test.mjs` (pede uma vez, não repete, e o estado traz as duas janelas) e a tela no Chrome.

## 0.71.0 (versionCode 131): aviso de versão nova sem reiniciar o app

- **Computador**: o app procurava versão nova ao abrir e a cada 6 horas; quem deixava o app aberto só via o aviso horas depois (ou nunca, se só fechasse a janela para a bandeja). Agora procura a cada hora e também sempre que a janela volta à tela ou ganha o foco, se a última procura tiver mais de 10 minutos (`checkIfStale` em `desktop/electron/updates.js`, chamado por `show()` e pelo evento `focus`). O aviso aparece na janela ("Nova versão · Atualizar e reiniciar"), na bandeja e como notificação.
- **Android**: ao voltar para o app, ele confere de novo se a última conferência tiver mais de 15 minutos (antes, 1 hora).

## 0.71.1 (versionCode 132): Antigravity sem alucinar procurando as ferramentas

- **Defeito achado**: com o Gemini (Antigravity), o bot não abria o navegador e ficava rodando `find`, `mount`, `ls ~/.gemini` e até editando `mcp_config.json`. Os próprios bots explicaram: o servidor de ferramentas `mybots-tools` não subia, com `fork/exec /home/augusto/.mybots-pc/bin/node: no such file or directory`. O sandbox (`sandboxFor`, em `pc/server.mjs`) esconde `~/.mybots-pc` inteira e o Node que o MCP usa mora em `~/.mybots-pc/bin/node`. Sem as ferramentas, o modelo improvisava e narrava no chat (cada texto antes de uma ferramenta vira mensagem), o que virou o monólogo em laço visto num passo ~190.
- **Correção**: o sandbox remonta só `~/.mybots-pc/bin` (somente leitura, um script de uma linha) por cima da pasta escondida; o `ui-token` e o resto continuam ocultos.
- **Antigravity**: a instrução diz que as ferramentas já estão carregadas, manda parar e contar o erro exato se uma falhar, e pede no máximo uma frase curta entre as etapas, sem reler nem tirar screenshot à toa. Se o modelo insistir em procurar no disco (mais de 3 comandos em `.gemini`, `mount` e afins) ou tentar editar `mcp_config.json`, a execução é interrompida com uma mensagem clara.
- **Validação**: `tests/agy-opencode.test.mjs` (corte da busca, edição do `mcp_config`, `bin` remontado depois do tmpfs), `bwrap` real (o `node` roda dentro do sandbox, o `ui-token` não aparece) e os dois bots do app no computador.
- **Limites**: não testado em celular real; o fluxo ponta a ponta com o Gemini ainda precisa ser conferido no app depois de atualizar.

## 0.71.2 (versionCode 133): o aviso de controle do computador voltou a funcionar no app instalado

- **Defeito achado**: no AppImage, toda ação no computador (abrir o navegador do bot, tela, mouse) falhava com "Não consegui mostrar o aviso de controle. Confira o swaync; nenhuma ação foi executada." O AppImage traz uma `libnotify.so.4` antiga em `usr/lib` e a põe no `LD_LIBRARY_PATH`; o `notify-send` do sistema carregava essa biblioteca e morria com `symbol lookup error`, e como o aviso é obrigatório a ação era bloqueada. Foi o que derrubou também a rotina das 10h10 do Maniaco.
- **Correção**: `pc/desktop.mjs` (`systemEnv`) roda os programas do sistema (`notify-send`, `gdbus`, `grim`, `hyprctl`, `ydotool`, `wl-copy`) sem nada do ponto de montagem do app em `LD_LIBRARY_PATH`, `GSETTINGS_SCHEMA_DIR`, `XDG_DATA_DIRS` e `PATH`.
- **Validação**: `tests/desktop.test.mjs` (o ambiente limpo) e o `notify-send` real com o ambiente do app, antes quebrado e agora com id de notificação.
- **Limites**: o fluxo do Gemini abrindo o SIGAA e as vagas ainda precisa ser visto no app já atualizado; sem teste em celular real.

## 0.71.3 (versionCode 134): o celular volta a parear (teste de rotinas dependia das contas do aparelho)

- **Defeito achado**: ao parear, o celular roda 7 arquivos de teste do supervisor e, se algum falha, mostra "Não consegui preparar o supervisor". No celular do dono falhou `schedules run when due...` (tests/routines.test.mjs), que simula o Codex desconectado e espera "Codex desconectado.", mas recebeu "Este modelo não aparece mais no catálogo do Codex". Causa: o supervisor conta uma IA como conectada se qualquer conta extra dela estiver logada (v129), e os testes liam as contas extras REAIS do aparelho (`~/.mybots-accounts`), onde o dono tem uma. No PC do dono não há conta extra do Codex, por isso nunca falhou lá.
- **Correção**: `tests/isolate-accounts.mjs` aponta `MYBOTS_ACCOUNTS` para uma pasta vazia antes de qualquer outra importação, e é a primeira linha dos 7 testes que o celular roda (supervisor, tools, claude, routines, apps, access, default-access). O módulo entra no pacote do supervisor (`scripts/package-supervisor.mjs`).
- **Validação**: reproduzi com um `codex` falso logado e uma conta extra (falhava antes, passa depois); os 7 arquivos dão 49 de 49 nessas condições; suíte completa 445 ok.
- **Limites**: o PC não mudou nesta versão (só testes e pacote do celular), por isso não gerei instaladores do PC; o pareamento no celular real depende de o dono tocar em "Tentar" depois de atualizar.

## 0.71.4 (versionCode 135): senhas salvas no computador e no celular, Gemini que não para à toa, menos notificações

- **Defeito achado**: o Gemini (Antigravity) não conseguia entrar no SIGAA: `browser_login` estourava 60 s ("O navegador demorou para responder"), três vezes. O cofre de senhas só existia no app Android; com o MyBots rodando só no computador (ou o celular fechado) ninguém respondia ao pedido, e a mensagem de erro (“página lenta”) levava o modelo a repetir. Não era o modelo: qualquer IA falharia.
- **Cofre no computador, sem botão**: `supervisor/passwords.mjs` guarda as senhas cifradas (AES-256-GCM, chave ao lado, ambos em `~/.mybots-pc`, que o sandbox dos bots esconde). O supervisor do computador preenche o login com o próprio cofre (envelope RSA+AES para o navegador, igual ao do celular) e só pergunta ao celular se não tiver a senha. As senhas passam de um para o outro sozinhas: com o celular no Termux, a cada rodada de sincronização do nó (`pc/sync.mjs`, pede ao app pelo supervisor, op `passwordsSync`); sem Termux, o app envia as suas ao computador a cada 30 s com o app aberto (`mobile/password-sync.js`, método `passwords.sync` do nó). Vale a mudança mais recente por site e usuário; apagar também passa (marca de exclusão por 90 dias). Qualquer lado serve para cadastrar; "Senhas" aparece também no app sem Termux.
- **Erro honesto**: sem senha no computador e com o celular fora, `browser_login` responde na hora o que fazer (cadastrar no celular ou `browser_ask_user`), em vez de esperar 60 s.
- **Gemini parava à toa**: (1) a trava contra "procurar as ferramentas no disco" contava como busca qualquer leitura em `~/.gemini` (onde o próprio agy guarda capturas e downloads do turno) e cortava a resposta; agora só conta `find/which/mount/locate`, `mcp_config` e as pastas de contas, zera quando ele usa uma ferramenta do MyBots, e a mensagem diz o que disparou. (2) Quando o turno acaba só anunciando ("Vou abrir a página…") o mesmo diálogo recebe um empurrão para executar, até 3 vezes; o anúncio vira uma linha de andamento.
- **Menos notificações**: o aviso "MyBots está controlando o computador" (crítico e fixo) fica desligado; `MYBOTS_CONTROL_NOTICE=1` o traz de volta. Cancelar continua no app e na janela. A notificação "MyBots ativo" do celular é a do serviço que mantém rotinas e avisos com a tela apagada: o Android a exige, já é de prioridade mínima e silenciosa; dá para ocultá-la desligando o canal "MyBots ativo" nas configurações do Android (o serviço continua).
- **Testes**: `tests/passwords.test.mjs` (cofre, envelope aberto como o navegador faz, união de dois cofres com exclusão, rodada de sincronização com o app fechado) e dois do Gemini; o pacote do supervisor inclui `passwords.mjs`; `tests/isolate-accounts.mjs` apaga a pasta temporária ao sair (achado da revisão da v134).
- **Não testado em aparelho real**: o Kotlin novo (`PasswordVault.syncMerge`, op `passwordsSync`) só compila na build do APK; o fluxo completo com o celular fica para o dono conferir.

## 0.71.5 (versionCode 136): o Gemini retoma sozinho quando trava e os bots enxergam o que baixam

- **Gemini parado**: "O Antigravity ficou tempo demais sem dar sinal" era o `agy` mudo por 10 minutos (a chamada ao modelo travava). Agora o silêncio de 4 minutos para o processo e o mesmo diálogo é retomado ("Continue de onde parou"), até 3 vezes; só depois vira erro.
- **Downloads**: um arquivo baixado no navegador do computador ficava numa pasta que o bot não enxerga (só a pessoa podia abri-lo), então ele "não conseguia baixar". Agora o download vira arquivo do bot na hora (`fileId` no resultado; leia com `attachment_read`, mande com `file_send`) e `files_list` junta o que baixou depois. Documentos que a página abre dentro do navegador (PDF no visualizador, Office), que o Chrome não trata como download, também são salvos (`isInlineDocument`); a espera pelo início de um download passou de 1,5 s para 4 s (o SIGAA demora).
- **Testes**: `tests/inline-download.test.mjs` e o de retomada do Gemini.

## 0.71.6 (versionCode 137): senhas também no computador, com a mesma tela, nos dois sentidos

- **Pedido**: as senhas têm que estar no computador também, com as mesmas opções do celular; na primeira vez o PC pega as do celular e guarda, e dali em diante o PC as tem mesmo com o celular desligado ou perdido; o que for salvo no PC passa para o celular e vice-versa, sozinho.
- **Tela no PC**: Ajustes → Senhas na janela do computador (adicionar, apagar, buscar, escolher quais bots usam, importar CSV por seletor de arquivo). Fala com o supervisor do computador (`passwords.list/save/remove/import`, só no computador); a carteira de cartões continua só no celular.
- **Nos dois sentidos**: cada rodada leva as do PC ao celular e as do celular ao PC (a mais recente por site e usuário vale; apagar também passa). Salvar, apagar ou importar no PC dispara uma rodada na hora (`passwords.changed`). Com o celular no Termux, a troca acontece enquanto o app do celular está aberto; sem Termux, o app a faz a cada 30 s. O PC guarda tudo em `~/.mybots-pc`, então nada depende de o celular voltar.
- **Log**: quando o app do celular está fechado, o log do PC diz uma vez "Senhas: aguardando o app do celular ficar aberto" (antes ficava mudo) e, ao conseguir, "Senhas do celular e do computador sincronizadas".
- **Testes**: importação de CSV no cofre do PC, aviso único no log, e a janela do PC agora espera a linha "Senhas".

## 0.71.7 (versionCode 138): o log do PC diz por que as senhas do celular não chegaram

- **Defeito achado**: o PC já estava na v137 com o cofre vazio e nenhuma linha no log. A troca de senhas com o celular no Termux passa pelo supervisor do celular; um supervisor antigo responde "Isto só pode ser feito no celular" e eu tratava isso como silêncio. Agora o log do PC diz uma vez que o MyBots do celular está numa versão sem a troca de senhas.
- **Só o PC mudou** (o APK segue o da v137; a versão sobe para o instalador do PC ser reconhecido como novo).

## 0.71.8 (versionCode 139): as senhas do celular finalmente chegam ao PC

- **Causa real**: o nó fala com os dois supervisores por uma lista de métodos permitidos (`SYNC_METHODS` em `supervisor/link.mjs`), inclusive com o do próprio computador. `passwords.export` e `passwords.merge` não estavam nela, então o supervisor do PC recusava ("Isto só pode ser feito no celular") antes de a troca chegar ao celular. Meu diagnóstico anterior (supervisor do celular antigo) estava errado: o diagnóstico do celular mostrava o supervisor novo. Os testes usavam lados falsos que não passam por essa lista.
- **Correção**: os três métodos entram na lista; o teste agora passa pelo `Link.desktop` de verdade. O log mostra o erro real em vez de supor a versão do celular.
- **Entrega**: só o PC precisa atualizar (a recusa era do supervisor do computador; o do celular já aceitava `passwords.sync`). O APK segue o da v137.

## 0.71.9 (versionCode 140): o bot deixa de abrir a mesma página em várias abas

- **Defeito achado**: no SIGAA a maioria dos links abre uma nova aba. O bot continuava lendo a aba antiga, via que nada mudara, clicava de novo e empilhava cópias da mesma página (três abas iguais da turma de Gestão Organizacional).
- **Correção** (`pc/browser-worker.mjs`): a aba nova vira a ativa quando carrega, e o resultado do clique traz `tabNote` ("O link abriu uma nova aba…"). Se já existe uma aba com o mesmo endereço (sem o `;jsessionid` e o `#fragmento`, `tabKey`), a cópia é fechada e a existente é usada. A orientação aos bots (Codex, Claude, Antigravity e o texto do celular) diz: uma aba por assunto, reutilize a que já tem a página e feche as que não precisa.
- **Efeito colateral que eu tinha criado e desfiz**: a espera de download de 4 s (v136) atrasava todo clique sem download; voltou a 1,5 s. Downloads tardios entram pela lista de arquivos.
- **Testes**: `tabKey`, e o teste de abas compartilhadas passou a abrir o mesmo link duas vezes e conferir que não nasce cópia.

## 0.71.10 (versionCode 141): fechar abas do navegador dos bots e menos memória

- **Medida** (PC do dono, Linux): o monitor somava ~2,9 GB em 20 processos, mas isso conta duas vezes as páginas do binário do Electron que os processos compartilham; pela memória proporcional (PSS) o MyBots usa ~0,9 GB (janela principal 216 MB, GPU 141 MB, supervisor 135 MB, abas 45 a 63 MB cada). A soma bruta (RSS) era: supervisor 488 MB, 7 janelas/abas de 62 a 341 MB (cerca de 1,2 GB), GPU 334 MB, principal e utilitários ~620 MB, nó 159 MB. O resto que aparecia no monitor (2,8 GB de Java) era o Gradle dos builds do APK, não o MyBots.
- **Fechar abas**: cada cartão de aba na barra lateral do navegador ganhou um × e há "Fechar as outras abas" (mantém a ativa). Antes só dava para fechar na tela cheia.
- **Abas esquecidas fecham sozinhas** (`desktop/electron/tabs.js`): uma aba que não é a ativa e ficou 30 minutos sem mudar de página nem ser trazida à frente é fechada (sempre sobra uma).
- **Gradle**: `scripts/build-apk.sh` para os daemons ao terminar (guardavam ~2,8 GB depois de cada APK).
- **Não mexi** no limite de memória do supervisor: o banco tem 5 MB e o consumo é do próprio Node; sem medir em campo, um limite pode derrubar o supervisor.
- **Miniaturas das abas**: a barra lateral capturava cada página a cada 4 s; agora a cada 15 s e não com a janela escondida.

## 0.71.11 (versionCode 142): o Antigravity não mostra mais o próprio raciocínio

- **Defeito achado** (ProcuraVaga, Gemini 4 Argon): as mensagens de andamento saíam eufóricas ("OLHA QUE MARAVILHA!", "BINGO!!") com ids de elementos e coordenadas, e a resposta final virou um despejo do raciocínio ("VAMOS VER ONDE ESTÁ O BOTÃO NA IMAGEM steps/512/media_0.jpg…").
- **Correção** (`lib/agy-runner.cjs`): (1) a orientação pede português simples e calmo, sem exclamações, ids, coordenadas, números de passo nem caminhos de captura; (2) uma mensagem de andamento com qualquer vestígio disso, com mais de 280 caracteres ou gritada vira só o passo "Analisando a página" em vez de aparecer; (3) uma resposta final com dois ou mais vestígios é devolvida ao modelo, no mesmo diálogo, para reescrever só o resultado (até 3 vezes) e, se ele insistir, aparece uma linha curta e honesta no lugar.
- **Testes**: três casos (detecção, turno que grita antes de uma ferramenta e responde com anotações, modelo teimoso que recebe a linha de aviso).

## 0.71.12 (versionCode 143): mensagem ao vivo para o bot e aviso de atualização pequeno no canto

- O aviso "Nova versão X · Atualizar e reiniciar" ocupava uma faixa larga no topo da janela e empurrava tudo para baixo. Agora é um botão pequeno (26 px) no canto superior direito, "Atualizar · 0.71.12", que mostra "Baixando 45%" e "Reiniciando…" no mesmo lugar (`mobile/components/DesktopUpdate.js`). Em Ajustes → Sobre continua a linha completa com "Procurar atualizações".
- **Mensagem ao vivo para o bot** (pedido do dono: mandar mensagem enquanto o bot trabalha e ela chegar de verdade, como acontece numa conversa comigo): `chat.send` com o bot no meio de um turno de conversa privada marca a mensagem como `live`. O próximo resultado de ferramenta que o bot receber leva junto um texto "[MENSAGEM DA PESSOA, enviada agora…]" com o que a pessoa escreveu (e os anexos, com o id para `attachment_read`) e a instrução de ajustar o que faz e responder no fim (`Tools.withLive`, no caminho `/tools/call`). Entregue, a mensagem fica "completa" (`delivered: 'live'`), seu turno fecha sem resposta própria e a bolha diz "entregue ao bot enquanto ele trabalhava"; antes disso diz "chega ao bot na próxima ação dele". Vale para qualquer IA que use as ferramentas do MyBots. Se o turno acabar antes de uma ferramenta ser chamada, a mensagem segue na fila e vira o próximo turno, como antes. Salas e rotinas não recebem mensagens ao vivo. "Corrigir rumo" continua existindo (interrompe o turno).
- **Testes**: entrega única (inclusive junto de uma captura de tela e com anexo), mensagem normal que continua esperando, e `chat.send` pelo supervisor real marcando `live` só com o bot trabalhando.

## 0.71.13 (versionCode 144): o erro de argumento diz qual argumento e não parece falta de permissão

- **Defeito achado** (ProcuraVaga, Gemini 4 Argon): `team_create_bot` falhou com "Ferramenta ou argumento não permitido." e o bot concluiu que lhe faltava permissão para criar bots, parando. Mas a permissão de equipe estava ligada (acesso total, padrão ligado; `team_bots` e `team_rooms` funcionaram): a recusa era do filtro de argumentos, que só aceita `name, instructions, color, avatar, access, home`; o modelo mandou um campo a mais.
- **Correção** (`supervisor/tool-policy.mjs`): o erro agora nomeia o argumento recusado, lista os aceitos e diz "Não é falta de permissão: tente de novo só com esses." Uma ferramenta que não existe continua com a mensagem antiga. Vale para todas as ferramentas.
- **Teste**: `team.create_bot` com `model` e `personality` recebe o erro nomeado; `memory.read` com `botId` e ferramenta inexistente continuam recusadas.

## 0.71.14 (versionCode 145): a janela do MyBots não fica mais preta com muitos bots navegando

- **Defeito relatado**: com vários bots testando ao mesmo tempo (o ProcuraVaga montou 4 bots de equipe, todos navegando), a janela do PC ficou toda preta. Na hora havia 13 processos de aba, um deles com 670 MB, e o processo gráfico com 320 MB. Não achei erro registrado nem consegui reproduzir; as duas fragilidades que o código tinha:
- **Abas demais**: toda aba do navegador dos bots fica pintando em tamanho cheio sob a interface; empilhadas, o processo gráfico não aguenta. Agora o navegador do PC mantém no máximo 10 abas (`desktop/electron/tabs.js`): ao passar disso, fecha as tocadas há mais tempo, nunca a ativa nem a recém-criada.
- **Sem recuperação**: nada tratava a queda da página da interface, uma trava longa ou a queda do processo gráfico (`desktop/electron/main.js`). Agora a interface recarrega sozinha quando o processo da página cai, quando fica 10 s sem responder, quando a carga falha ou quando o processo gráfico morre; os dados estão no supervisor, então nada se perde.
- **Não testado em campo**: o Electron real não roda na suíte; só a sintaxe foi conferida.

## 0.71.15 (versionCode 146): as salas respondem todas ao mesmo tempo e aceitam arrastar e colar arquivos

- **Mensagem sem @ numa sala**: os bots respondiam um de cada vez (cada um lendo o que o anterior disse) e os outros ficavam esperando. Agora todos os bots chamados começam juntos, cada um na sua fila, até o limite que a máquina roda em paralelo (3 no celular, 4 no PC; os que passarem disso esperam a vez). Troca: numa mensagem para todos, um bot não lê a resposta de outro da mesma rodada; para um reagir ao outro, ele o chama com @ (continua valendo, sem limite de rodadas). Antes só os bots chamados com @ trabalhavam juntos (`supervisor/rooms.mjs`).
- **Arrastar e colar arquivos na sala** (`mobile/screens/Room.js`): na janela do PC, arquivos soltos em qualquer ponto da janela ou colados com Ctrl+V (captura de tela, imagem ou arquivo copiado) entram na mensagem da sala, como no chat, com a faixa "Solte para anexar à mensagem da sala". Mesmos limites da sala: até 5 arquivos e 10 MB juntos; todos os bots da sala leem os arquivos.
- **Testes**: a sala agora confere que uma mensagem sem @ também começa todos juntos. O arrastar na sala não tem teste automático (a janela de teste não tem sala); a lógica é a mesma do chat.

## 0.71.16 (versionCode 147): tela preta do navegador (placa de vídeo) e bots que apagam a própria memória

- **Tela preta ao abrir o navegador** (PC do dono: AMD Radeon 680M + NVIDIA RTX 3060, Hyprland/Wayland): o Electron escolhia a NVIDIA (`--render-node-override=/dev/dri/renderD129`, driver `nvidia`) para desenhar, e com as abas do navegador dos bots (cada uma uma camada) a janela ficava preta; o Hyprland desenha pela AMD. Agora, com uma placa integrada (amdgpu, i915 ou xe) e uma NVIDIA no mesmo computador, o MyBots força o nó da integrada (`desktop/electron/gpu.js`); a NVIDIA também fica dormindo, economizando bateria. `MYBOTS_GPU_NODE=/dev/dri/renderDNNN` escolhe à mão e `MYBOTS_GPU_NODE=auto` devolve a escolha ao Chromium. Windows, macOS e máquinas de uma placa só não mudam. O Chromium passa a gravar avisos e erros em `~/.mybots-pc/electron.log`, para uma tela preta deixar rastro. Não consegui reproduzir a tela preta nem testar o Electron real: é a causa mais provável pelo que a máquina mostra, não uma confirmada.
- **Apagar memória**: os bots não tinham como apagar uma lembrança (só `memory_read` e `memory_write`), então nada saía da memória deles. Nova ferramenta `memory_delete` (`memory.delete`, ligada por padrão), só da memória do próprio bot; se a chave não existe, diz isso e manda ver as chaves com `memory_read`. A orientação dos bots (Codex, Claude, Antigravity e o texto do celular) diz para apagar o que ficou inútil, repetido ou que a pessoa pedir para esquecer.
- **Testes**: apagar a própria memória sem mexer na de outro bot, argumento extra recusado; escolha da placa (duas placas, só uma, nó que não existe, escolha manual, outros sistemas); a contagem de ferramentas do servidor MCP foi de 50 para 51.

## 0.71.17 (versionCode 148): /clear e renovação automática da sessão da IA

- **Como o contexto funciona**: cada bot guarda uma sessão da própria IA (por conversa privada, e uma por sala) e a retoma a cada mensagem, mandando só a mensagem nova; o contexto cresce, e quem o limita é a IA (Claude Code e Codex compactam sozinhos perto do limite). O MyBots só abria sessão nova quando a antiga sumia, e não havia como recomeçar. O gasto vem principalmente dos turnos com muitas chamadas de ferramenta: cada chamada relê o contexto inteiro (nos dados do dono, um turno do CaçaLinkedIn contou 23 milhões de tokens de entrada, quase tudo em cache).
- **`/clear`** (também `/limpar` e `/nova`), escrito como mensagem sozinha no chat privado ou na sala, não vai para o bot: a IA esquece a sessão e a próxima resposta começa uma nova só com as mensagens mais recentes (24 mil caracteres, em vez de até 90 mil), com o aviso "sessão nova: consulte memory_read e task_list_items para o que for mais antigo". A conversa, as memórias e as pendências ficam; uma linha na conversa diz onde a sessão nova começou. Recusado enquanto o bot (ou algum bot da sala) está respondendo. Na sala vale para todos os membros, só naquela sala (`bot.newSession`, `room.newSession`).
- **Renovação automática**: antes de um turno, se a sessão passou de ~150 mil tokens de contexto estimados (tokens do último turno divididos pelas chamadas dele, vezes 1,3, pois o contexto cresce no turno) ou de 80 respostas, a sessão é trocada do mesmo jeito, com a linha "iniciada sozinha para economizar contexto". `MYBOTS_CONTEXT_LIMIT`, `MYBOTS_CONTEXT_TURNS` mudam os limites e `MYBOTS_CONTEXT_AUTO=0` desliga. A estimativa só conta turnos da sessão atual (uma sessão nova não herda o tamanho da anterior).
- **Não feito** (a pedido): leituras de página mais enxutas.
- **Testes**: sessão esquecida com conversa e memórias intactas, prompt curto sem a linha do sistema, estimativa de contexto, troca automática pelo supervisor real (com a nova sessão sendo retomada depois), recusa durante trabalho, e `/clear` numa sala.

## 0.71.18 (versionCode 149): desfaz a troca de placa de vídeo que deixava a janela preta

- **Defeito meu** (0.71.16 e 0.71.17): para evitar a tela preta, o MyBots passou a forçar a placa AMD integrada quando o computador tinha AMD e NVIDIA. No PC do dono o Hyprland desenha pela **NVIDIA** (`card2`, `boot_vga=1`, o compositor tem `/dev/nvidia0` aberto); o Chromium já escolhia essa mesma placa por padrão. Forçar a AMD fez a janela abrir toda preta, sempre. A hipótese da v147 estava errada, e o diagnóstico (a placa que o compositor usa) devia ter sido conferido antes.
- **Correção** (`desktop/electron/gpu.js`): o MyBots não escolhe mais placa; só obedece `MYBOTS_GPU_NODE=/dev/dri/renderDNNN` se a pessoa forçar. Quem já está na 0.71.16 ou 0.71.17 e vê a janela preta pode abrir com `MYBOTS_GPU_NODE=auto` (o launcher do dono já foi ajustado) até atualizar.
- **O que sobra da tela preta original** (ao abrir o navegador, com vários bots): o limite de 10 abas e a recarga automática da interface (v145) e o `~/.mybots-pc/electron.log` continuam; a causa real ainda não é conhecida.
- **Teste**: sem variável, nunca há escolha de placa; só caminho `renderD…` é aceito; só no Linux.


## 0.72.0 (versionCode 150): Chefe da equipe, memória compartilhada e bots mais calados

Plano em `docs/PLANO-BOT-CHEFE.md` (fases 1 a 4 feitas; faltam o visualizador de memória e o grafo).

- **Chefe** (`isChief`): um bot principal por pessoa, criado pelo cadastro ("Crie o seu Chefe") ou promovido pelo perfil. O app abre direto na conversa dele (celular, PC e PWA); a lista de bots e salas virou a tela **Equipe** (botão no cabeçalho e item na barra lateral do PC), e dela se abre qualquer conversa ou sala como antes. Faixa de status no topo (trabalhando, esperando você, pendências com prazo em 24 h), aviso de aprovações de todos os bots e até 3 cartões de delegação ("O Chefe chamou X", "X respondeu") que abrem a sala. Sem Chefe, o app continua como antes.
- **Memória compartilhada** (`supervisor/notes.mjs`, tabela `notes`, schema 16, sincroniza PC e celular e entra no backup): `delivery_write` (qualquer bot deixa uma entrega datada, sem sobrescrever) e, só para o Chefe, `shared_index_read`, `shared_note_read`, `shared_note_write` (guarda a versão anterior), `shared_archive` e `team_status` (estado dos bots sem o conteúdo privado). Caminhos validados e notas com cara de senha ou token são recusadas.
- **Salas sem limite de rodadas**: mantido como antes (uma cadeia só termina quando ninguém é chamado); a fila continua limitada a 12 respostas.
- **Bots falam menos**: `PROGRESS_GUIDANCE` manda trabalhar em silêncio (sem narrar clique, digitação, rolagem nem senha), no máximo 1 ou 2 frases durante a tarefa, e uma resposta final natural e curta; no máximo 6 falas de andamento por resposta (antes 30). `PROMPT_VERSION` 9: as conversas abertas começam uma sessão nova uma vez, mantendo o histórico.
- **Testes**: 484 na suíte; novos em `tests/shared-notes.test.mjs` e `tests/chief.test.mjs`, mais navegação e renderização mobile. Os de navegador (Electron, Meu Chrome, Escritório) e o de backup do Termux falham às vezes sob carga quando a suíte roda inteira e passam isolados. O teste do Escritório passou a clicar no último botão "Equipe" (agora há mais de um).
- **Visto só no PC (Chrome headless, build web)**: Chefe como tela inicial, faixa de status, tela Equipe e cartões de delegação. Não testado em celular real: o layout do celular, o botão "Crie o seu Chefe" e as falas mais curtas dos bots com a IA de verdade. Os cartões só aparecem com eventos ao vivo ou depois de abrir a sala.

## 0.73.0 (versionCode 151): área Memória e grafo de bolinhas

Fases 5 e 6 de `docs/PLANO-BOT-CHEFE.md` (falta a 7: poda automática; a 8, Obsidian/GitHub, é opcional).

- **Área Memória** (`mobile/screens/Memory.js`): botão no cabeçalho do Chefe e da Equipe no celular e item "Memória" na barra lateral do PC. Lista de notas por pasta (Chefe, Entregas, Arquivo) com autor, data, ligações e selo "Órfã"; busca sem acento com o trecho destacado; filtros por pasta, autor e período. Leitura com os `[[links]]` clicáveis, "Aponta para" e "Quem aponta para esta"; editar (guarda a versão anterior no histórico, avisa se a nota mudou enquanto você editava), criar, arquivar e, só no arquivo, apagar para sempre com confirmação. RPCs `notes.list`, `notes.read`, `notes.search`, `notes.write`, `notes.archive`, `notes.remove` (só da pessoa, também pela janela do PC); `notes.changed` atualiza a tela ao vivo e dispara a sincronização.
- **Grafo** (`mobile/screens/MemoryGraph.js`, `mobile/state/graph-layout.js`): alternância Lista | Grafo (a lista continua o padrão e o caminho acessível). Nós = notas, linhas = links; cor por tipo ou por bot, com legenda; tamanho pelas ligações; órfãs com anel tracejado; notas ainda não criadas como bolinhas tracejadas (interruptor "Mostrar links quebrados"). Arrastar move, roda/pinça/botões dão zoom, "Enquadrar tudo"; passar o mouse ou segurar destaca a nota e os vizinhos; tocar/clicar abre a nota e, ao voltar, o grafo está no mesmo lugar. Busca e filtros da lista valem no grafo. Layout por forças próprio (Barnes-Hut acima de 150 nós), determinístico e que para sozinho; uma nota nova entra perto dos vizinhos sem mexer no resto. `notes.graph` devolve só nós e arestas, até 500 notas (metade as mais recentes, metade as mais ligadas), com aviso quando corta.
- **Medido** (Chrome headless, build web): 300 notas: primeiro desenho ~80 a 110 ms, layout ~80 ms no Node, arrastar 60 qps e roda 41 a 60 qps; 1000 notas (cortadas em 500): primeiro desenho ~90 a 130 ms, arrastar ~53 qps. `scripts/memory-graph-demo.mjs` abre o grafo com notas de teste (`--measure` mede).
- **Testes**: 498 na suíte (497 passam, 1 opcional pulado); novos `tests/notes-rpc.test.mjs`, `tests/graph-layout.test.mjs` e renderização da Memória e do grafo.
- **Não testado em celular real**: a pinça, o segurar e o desempenho no Android; no PC tudo foi visto no Chrome headless (temas escuro e claro, largura de celular com toque).

## 0.73.1 (versionCode 152): Memória no estilo do Obsidian

- **Links como no Obsidian** (`supervisor/notes.mjs`): `[[Central de Vagas]]`, com espaço, acento, barra, `|apelido` e `#seção`, agora vira ligação. Antes esses nomes eram descartados (só caminhos sem espaço valiam), por isso as notas reais apareciam todas órfãs e "Aponta para: Nenhuma nota". O nome casa com o caminho, com o título ou com o nome do arquivo (sem diferença de maiúscula, acento e pontuação); um nome sem nota vira uma nota "ainda não criada" (`chefe/central-de-vagas.md`), e duas notas que citam o mesmo nome se encontram nela. Os links de entrada mostram a linha onde o link aparece, e a lista não mostra mais o cabeçalho "Bot: / Data:" das entregas.
- **Grafo em tela cheia**: fundo, cinzas e roxo do Obsidian; bolinhas pequenas, linhas finas, nomes que crescem com o zoom e somem ao afastar; passar o mouse ou segurar destaca as ligações em roxo. Cada bot tem uma cor própria e bem diferente (12 cores; antes o grafo usava a cor do rosto, e quase todos os bots eram "Água"). Painel de configurações como o do Obsidian (engrenagem): Filtros (busca, pasta, período, autor, órfãs, links quebrados), Grupos (por bot, por tipo ou sem cor, com contagem), Exibição (limite dos nomes, tamanho dos nós, espessura das linhas) e Forças (centro, repulsão, força e distância dos links).
- **Leitura da nota** como o modo de leitura do Obsidian: coluna legível, título grande, bloco de Propriedades (Bot com a cor dele, Data legível, Assunto; também lê front matter YAML), Markdown tipografado (títulos, listas, tarefas marcadas, citações, callouts `> [!tipo]`, tabelas, código), links roxos sem colchetes e links para notas inexistentes apagados. No PC, barra lateral com **grafo local** (a nota e as vizinhas), links de entrada e de saída; no celular, isso fica no fim da nota.
- **Desempenho**: o grafo é desenhado uma vez numa camada e arrastar/zoom só movem essa camada (composição na GPU); redesenha só a cada meio passo de zoom. Medido no Chrome headless: 300 notas a 60 qps no arrastar e 59 no zoom; 1000 notas (500 desenhadas) a 60 e 55 qps; celular 390 px a 60 qps.
- **Testes**: 502 na suíte (501 passam, 1 opcional pulado); novos casos de resolução de links, propriedades, leitura e grafo.
- **Não testado em celular real**: a camada do grafo no Android (`renderToHardwareTextureAndroid`), a pinça e o segurar.

## 0.73.2 (versionCode 153): celular volta a abrir e o PC devolve o navegador

- **Celular parado com "O backup contém uma mensagem inválida"**: defeito da v148. O `/clear` e a renovação automática da sessão gravam na conversa uma linha com papel `system` ("Nova sessão da IA…"), mas o validador de backup e de sincronização só aceitava `user` e `assistant`. Ao abrir, o app junta a cópia salva no celular com o supervisor (`bots.merge`), a validação recusava e o app parava na tela de erro. Agora a linha `system` é aceita (`mobile/local.js` e `lib/store.mjs`); a junção dessa cópia, se ainda falhar por outro motivo, não impede mais o app de abrir; e a tela "Não consegui conectar" ganhou **Ver detalhes do erro** (antes ela não tinha como ver os registros).
- **PC sem botão "Devolver ao bot"**: na janela do computador o navegador é o Chromium de verdade, sem a barra de Assumir/Devolver do celular; depois de "Toque para resolver" não havia onde devolver. Novo cartão "Você está com o navegador de …" com **Devolver ao bot** na conversa, na barra lateral do navegador e no topo do navegador em tela cheia.
- **Testes**: 503 na suíte (502 passam, 1 opcional pulado); novo teste com uma conversa que tem a linha de sessão nova (backup, validação e junção), que falhava antes da correção. Conferido no Chrome headless: o botão aparece na conversa do PC e devolve o navegador.
- **Não testado em celular real e no Electron real**: a abertura do app no celular com os dados reais e o botão sobre o navegador em tela cheia do Electron.

## 0.74.0 (versionCode 154): poda automática da memória

Fase 7 de `docs/PLANO-BOT-CHEFE.md` (a 8, Obsidian/GitHub, é opcional e não foi feita).

- **Entregas antigas vão sozinhas para o arquivo** (`pruneNotes` em `supervisor/notes.mjs`): na abertura do supervisor e a cada 6 horas, as entregas com mais de 30 dias passam de `entregas/` para `arquivo/`, com o texto inteiro, sem nada apagado. As 30 mais recentes ficam sempre, mesmo que sejam antigas. A poda não usa IA nem tokens. Com o PC pareado, só o PC poda, para os dois aparelhos não moverem as mesmas notas ao mesmo tempo.
- **Resumo por mês**: `arquivo/resumos/AAAA-MM.md` ("Entregas de outubro de 2026") lista cada entrega arquivada com dia, bot, link e a primeira linha. É refeito a partir das próprias notas, então rodar de novo dá o mesmo texto. Um mês cheio é dividido em partes ligadas, abaixo do limite de 8000 caracteres.
- **O índice do Chefe não cresce sem limite**: `chefe/index.md` perde só os itens de lista cujos links iam todos para entregas arquivadas. Linhas com outros links e parágrafos ficam como estão, e a versão anterior vai para `arquivo/historico/`. Ganha uma seção "Arquivo" com os resumos dos 6 meses mais recentes. O Chefe não consegue mais gravar um índice com mais de 4000 caracteres (a pessoa pode, pela tela), e as instruções dele dizem isso.
- **Links continuam funcionando**: `[[entregas/...]]` de uma entrega movida aponta para a cópia no arquivo, e o link pelo título já achava a cópia. Se o Chefe pedir o caminho antigo, recebe a nota com o aviso "Esta entrega já foi para o arquivo".
- **RPC `notes.prune`** (só da pessoa) roda a poda na hora. Cada poda aparece na atividade ("Memória arrumada: N entregas antigas foram para o arquivo"), e a pasta Arquivo da lista explica o que vai para lá.
- **Testes**: 507 na suíte (506 passam, 1 opcional pulado); novo `tests/notes-prune.test.mjs`. Cobre o corpo intacto, as 30 mais recentes preservadas, o resumo e as partes, a limpeza do índice com histórico, os links e a leitura pelo caminho antigo, o limite do índice, a poda que não refaz nada na segunda vez e a poda na abertura.

## 0.74.1 (versionCode 155): arrastar as bolinhas do grafo

- **Arrastar uma nota no grafo**, como no Obsidian: apertar uma bolinha e mover leva a bolinha junto com o mouse ou o dedo. As notas ligadas acompanham, e ao soltar o desenho se acomoda sozinho. Antes, qualquer arraste movia o grafo inteiro. Arrastar o fundo continua movendo o grafo, e clicar ou tocar sem mover continua abrindo a nota. No PC, o cursor vira a mãozinha de pegar. Também vale no grafo local da nota. No motor do layout (`mobile/state/graph-layout.js`), `pin`/`unpin` prendem a nota e `warm` mantém o layout ativo enquanto ela é arrastada.
- **Testes**: 508 na suíte (507 passam, 1 opcional pulado); novo caso no `tests/graph-layout.test.mjs`. Conferido no Chrome headless: no mouse, a bolinha fica exatamente sob o ponteiro; no toque (390 px), segue o dedo; o fundo ainda arrasta o grafo e o clique ainda abre a nota.
- **Não testado em celular real**: o arraste com o dedo no Android.

## 0.74.2 (versionCode 156): arrastar no grafo como no Obsidian

- **Só a bolinha arrastada se mexe**: na v155, arrastar reaquecia o desenho inteiro e todas as notas andavam. Agora a simulação roda só onde o arraste toca: a nota segura, as notas ligadas a ela (puxadas pelas linhas) e as que ela encosta ao passar (empurradas para o lado). O resto do grafo fica exatamente onde estava, inclusive enquanto tudo se acomoda depois de soltar. Mudar as forças no painel continua reorganizando o desenho todo.
- **Texto não fica mais selecionado** ao arrastar por cima dos nomes no PC.
- **Testes**: 509 na suíte (508 passam, 1 opcional pulado); novo caso de arraste local no `tests/graph-layout.test.mjs`. Conferido no Chrome headless: arrastando o hub "Central de Vagas", só ele e as notas ligadas se mexeram, nenhum texto ficou selecionado (mouse e toque), o fundo ainda move o grafo e o clique abre a nota.

## 0.74.3 (versionCode 157): movimento suave no grafo

- **Desliza em vez de pular**: enquanto você arrasta e enquanto as bolinhas se acomodam depois de soltar, a simulação dá um passo por quadro e a tela é redesenhada a cada quadro, como no d3/Obsidian. Antes ela dava vários passos de uma vez e só redesenhava a cada 33 ms, o que fazia o movimento sair aos saltos.
- **Para sem ficar tremendo**: durante o arraste, a força que puxa para o centro não age mais só nas notas que se mexem (o resto está parado, e por isso elas ficavam andando devagar até parar). O movimento termina quando a bolinha mais rápida anda menos de 1/20 de pixel por quadro.
- **Testes**: 510 na suíte (509 passam, 1 opcional pulado); novo caso no `tests/graph-layout.test.mjs` (a velocidade cai sem voltar a subir e tudo para sozinho). Medido no Chrome headless quadro a quadro: depois de soltar, o hub desliza por ~2,4 s (145 quadros seguidos), maior salto de 8 px no primeiro quadro, e para.

## 0.75.0 (versionCode 158): bots em 3D no app todo (teste)

- **Interruptor "Bots em 3D (teste)"** em Ajustes → Bots, no PC e no web app do iPhone: liga em todo o app (lista de conversas, cabeçalho, abas, conversa vazia, perfil) o mesmo corpo 3D do Escritório, com volume, luz, olhos e boca 3D, partículas e brilho na cor do bot. Vale só no aparelho onde foi ligado e pode ser desligado a qualquer momento.
- **Como funciona** (`mobile/office/avatar.js`, `mobile/FaceArt3D.web.js`, `mobile/faces3d.js`): um único renderizador WebGL compartilhado desenha cada avatar e copia a imagem para o canvas dele, então muitos bots não esgotam os contextos de GPU do navegador. Os animados (até 8, como hoje) se mexem a 30 quadros por segundo, balançando de leve para mostrar o volume; os outros são desenhados uma vez. O three.js só é baixado quando o interruptor está ligado; enquanto carrega, aparece o rosto de sempre.
- **Android**: ainda não. Lá o rosto é desenhado por uma view nativa, e o 3D precisaria de uma dependência nova (GL) ou de reescrever o desenho em OpenGL nativo.
- **Testes**: 510 na suíte (509 passam, 1 opcional pulado). Conferido no Chrome headless: os 4 bots da lista, o cabeçalho, a aba e a conversa vazia em 3D, sem erros; desligado, tudo volta ao rosto plano.

## 0.75.1 (versionCode 159): contexto medido certo e passagem de turno

- **Menos trocas de sessão sem motivo**: o aviso "Nova sessão da IA, iniciada sozinha para economizar contexto" aparecia depois de quase toda tarefa grande (7 vezes num dia num mesmo bot), dizendo "250 a 700 mil tokens por chamada". A conta estava errada de duas formas. Ela somava o cache duas vezes (Codex, Claude, OpenCode e Antigravity já contam o cache dentro da entrada) e dividia pelas ferramentas do MyBots, sem contar os comandos que a IA roda sozinha. Agora vale o tamanho real da última chamada: o Claude informa isso a cada mensagem; para o Codex, o MyBots lê o último `token_count` do registro da sessão em `$CODEX_HOME/sessions`; o OpenCode informa a cada etapa; e o Antigravity, que só dá o total, tem esse total dividido pelo número de passos que executou. Com os dados reais do PC, os mesmos bots ficam entre 21 e 70 mil tokens, abaixo do limite de 150 mil. A medida agora é separada por conversa, privada ou sala.
- **Passagem de turno, ideia tirada do LearnHarness**: quando uma resposta deixa a sessão grande de verdade, o bot escreve logo em seguida, na mesma sessão (ainda em cache e sem usar ferramentas), um resumo com "O que a pessoa quer", "O que já foi feito" e "O que está em aberto". O resumo não aparece na conversa. O próximo pedido começa numa sessão nova com esse resumo e só os últimos 12 mil caracteres da conversa, em vez de 24 mil caracteres crus. Se o resumo falhar, tudo fica como antes. `/clear` apaga o resumo.
- **Banco**: esquema 17, com a coluna `usage.context` (tamanho da última chamada de cada resposta).
- **Testes**: 513 na suíte (512 passam, 1 opcional pulado); novos casos no `tests/tools.test.mjs` (medida, passagem de turno com sucesso e com falha) e o novo `tests/context-size.test.mjs` (leitura do registro do Codex). A migração foi testada numa cópia do banco real do PC.
- **Não testado com IA de verdade**: a qualidade do resumo escrito por cada modelo.

## 0.76.0 (versionCode 160): nota de projeto no grafo da memória

- **A bolinha central deixa de ficar "Nota ainda não criada"**: os bots eram instruídos a pôr nas entregas um link `[[projeto]]`, mas só o Chefe pode criar notas em `chefe/`, então a nota do projeto nunca existia. Além disso, o mesmo bot escrevia o nome de jeitos diferentes. O Engajamento CommitJR, por exemplo, usou 4 nomes em 9 entregas.
- **Entrega com projeto**: `delivery_write` aceita `project`. O MyBots cria `chefe/projetos/<nome>.md` (com o bot responsável e o espaço para o Chefe escrever o que vale para o projeto todo) e mantém nela a seção "## Entregas", com as entregas mais recentes primeiro. A entrega ganha a linha "Projeto: [[…]]", e a resposta da ferramenta mostra ao bot os projetos que ele já tem, para ele repetir o mesmo nome.
- **Nomes parecidos viram apelidos**: outro jeito de escrever o mesmo projeto do mesmo bot ("Engajamento Commit Júnior", "Engajamento Commit", "Projeto Engajamento CommitJR") vai para os `aliases` da nota, no front matter, como no Obsidian. Os links com esses nomes passam a abrir a mesma nota, sem reescrever as entregas. Projetos de bots diferentes só se juntam quando o nome é igual.
- **Entregas que já existiam**: na abertura do app e a cada 6 horas, junto com a poda, o primeiro link de cada entrega (ou o que vem depois de "Projeto:") que não tem nota e aparece em 3 ou mais entregas do mesmo bot vira nota de projeto. Links de decisão continuam como links. Na cópia do banco do PC, isso criou "Engajamento CommitJR" (8 entregas ligadas, 3 apelidos) e "Cobrança de atividades do SIGAA" (Maniaco). Rodar de novo não muda nada.
- **Testes**: 517 na suíte (516 passam, 1 opcional pulado); novo `tests/notes-projects.test.mjs`.

## 0.77.0 (versionCode 161): o Chefe como tela inicial limpa e bots em 3D por padrão

- **Abrir o app é abrir uma conversa vazia com o Chefe**: o que foi dito antes desta visita fica fora da vista (um toque em "Ver conversa anterior" traz de volta); a conversa começa de novo na primeira mensagem enviada agora. A sessão da IA e o histórico não mudam, é só o que aparece.
- **Rosto do Chefe no meio, com o grafo da memória em volta**: enquanto nada foi enviado, a tela mostra o rosto grande e, ao redor, o mesmo grafo estilo Obsidian das memórias (só para olhar, sem arrastar). Ao enviar a primeira mensagem, tudo some e vira uma conversa normal (`mobile/components/ChiefHero.js`).
- **Início só com o Chefe**: no PC, a barra da esquerda com os outros bots não aparece na tela do Chefe (nem a aba dele). Ela continua nas conversas dos outros bots e na Equipe.
- **O Chefe não entra na Equipe**: some da lista da Equipe, da barra lateral e da lista inicial do celular. Ele comanda as salas e equipes, não faz parte delas.
- **Bots em 3D por padrão** (PC e web app do iPhone): o corpo 3D do Escritório passa a ser o rosto de todos os bots no app todo. O interruptor em Ajustes → Bots continua, para voltar ao rosto plano (a escolha antiga de quem já tinha desligado é respeitada).
- **Android**: o 3D ainda não existe no aplicativo do Android (o rosto lá é desenhado por uma view nativa); ficou como estava.
- **Testes**: 517 na suíte (516 passam, 1 opcional pulado). Visto no Chrome headless (build web): Chefe sem a barra da esquerda, rosto 3D com o grafo em volta, e a Equipe sem o Chefe. Não visto: o envio da primeira mensagem com IA de verdade e o celular real.

## 0.77.1 (versionCode 162): bots em 3D mais nítidos

- **Avatar 3D refeito para ficar bonito em tamanho pequeno** (`mobile/office/avatar.js`): desenhado em dobro do tamanho mostrado e reduzido com suavização (bordas sem serrilhado), numa tela com pelo menos o dobro dos pixels (nítido também em monitores comuns, antes ficava em baixa resolução), mais grãos e menores, corpo mais cheio, sem a sombra do chão que virava um quadrado escuro, e enquadramento que não corta mais orelhas e chifres.
- **Tela inicial do Chefe**: rosto maior, sem o fundo em bloco.
- **Visto** no Chrome headless (PC): Chefe com o rosto inteiro e nítido, e a lista da Equipe. Não visto no iPhone nem em monitor de alta densidade; no Android o 3D continua não existindo.

## 0.78.0 (versionCode 163): sessões do Chefe, grafo como aura e comandos com "/"

- **Cor do bot em 3D**: o corpo 3D ficava preso na cor de um humor passado (vermelho de "erro", por exemplo) depois que o humor acabava, e todos os bots grandes apareciam rosados. Agora a cor acompanha o humor só enquanto ele está ativo e volta à cor do bot (`mobile/office/bot.js`).
- **Grafo em volta do Chefe**: é o grafo real da memória (mesmos dados, cores por bot, forças e rótulos do mapa), que nasce da borda do rosto e se espalha como uma aura. Dá para arrastar uma nota e as ligadas vão junto, passar o mouse acende as ligações; o enquadramento é fixo e as notas não entram no disco do rosto, então nada fica atrás do Chefe. Com aprovação pendente do Chefe a tela vem com a conversa normal, para o cartão aparecer.
- **Sessões**: cada abertura do app é uma sessão nova. A primeira mensagem enviada depois de abrir começa uma sessão nova da IA (`bot.newSession` com `opened`) e a linha dela fica escondida. "Ver sessões" lista as sessões do Chefe, da mais nova à mais antiga, com o nome tirado do que a pessoa disse primeiro (o começo da primeira fala, não um resumo da IA); tocar abre a sessão, com a faixa "Nova conversa" para voltar (`mobile/state/sessions.js`). Só aparecem as sessões das mensagens já carregadas; "Ver mensagens anteriores" carrega mais.
- **Comandos com "/"**: ao digitar "/" aparece a lista de comandos (hoje só `/clear`, que também responde a `/limpar` e `/nova`), que vai afinando conforme se escreve; tocar, Tab ou Enter completam. Vale em conversas com bots e em salas.
- **Testes**: novo `tests/chief-sessions.test.mjs`. Visto no Chrome headless (PC): aura do grafo, menu do "/", lista de sessões, abrir uma sessão e começar uma conversa nova. Não visto: o arrastar de notas com a mão no celular nem o envio com a IA de verdade.

## 0.78.1 (versionCode 164): barra da direita presa ao bot e grafo do Chefe mais limpo

- **Barra da direita do PC**: ao trocar de bot ou de sala, ela volta à tela inicial (Equipe, Navegador, Configurações do agente, Aprovações e hoje); antes ficava mostrando as configurações ou o arquivo do bot anterior. Nas páginas sem conversa (Atividade, Memória, Ajustes, Equipe) a barra não aparece mais; no Escritório 3D ela só aparece para abrir um arquivo.
- **Grafo do Chefe**: passar o mouse (ou segurar, no celular) mostra só o nome da nota sob o ponteiro, não o das ligadas (as ligações continuam acesas); as cores por bot seguem as do mapa da memória, sem o esmaecido da versão anterior. O rosto ficou cerca de 15% maior.
- **Visto** no Chrome headless: troca de bot com as configurações abertas, Escritório sem a barra. Não visto: o nome sob o dedo no celular.

## 0.79.0 (versionCode 165): o Chefe fala com os bots no privado (`team_ask`)

- **Mensagem direta sem sala**: novas ferramentas só do Chefe, `team_ask` (escreve no chat privado de um bot) e `team_answer` (lê só a resposta a esse pedido, nunca o resto do chat privado do bot). O Chefe chama vários bots ao mesmo tempo e depois consulta cada resposta; até 8 por vez. Não abre sala, então não cria conversa nova nem faz os bots responderem em fila (`supervisor/team.mjs`).
- **No chat do bot** a mensagem aparece como sua, com o seu nome (o que está em Ajustes) no lugar de "Você" na linha da hora. Para o bot, porém, o texto chega marcado como "mensagem enviada pelo Chefe da equipe em nome de <nome>; a pessoa não a digitou", e ela não vale como a sua confirmação para apagar, enviar a terceiros, comprar ou publicar.
- **Instruções do Chefe** (`PROMPT_VERSION` 10, as conversas abrem sessão nova uma vez): para um resumo, ler antes as entregas e `team_status`, que não acordam ninguém; faltando algo, `team_ask` aos responsáveis; se o bot já está numa sala com líder, falar com o líder; só abrir sala quando os bots precisarem conversar entre si.
- **Testes**: novo `tests/team-ask.test.mjs` (privado, sem sala, só as respostas, só o Chefe); contagem de ferramentas do catálogo de 52 para 54. Não testado com IA de verdade.

## 0.79.1 (versionCode 166): sessão que não some, cores do grafo do Chefe e avisos no PC

- **A conversa com o Chefe não some mais ao trocar de tela**: o que existia quando o app abriu é lembrado durante toda a visita (antes ficava preso à tela, e ao voltar a conversa nova sumia e o grafo reaparecia). Só uma abertura nova do app começa do zero.
- **Cores do grafo do Chefe**: a tela de conversa só conhecia o próprio bot, então todas as outras notas ficavam cinzas. Agora lê a equipe toda e usa as mesmas cores do mapa da memória (conferido com uma cópia dos dados reais do PC).
- **Avisos no PC**: a janela do computador mostra uma notificação do sistema quando um bot responde e você não está olhando aquela conversa (outra conversa ou página aberta, ou janela em segundo plano). Clicar abre a conversa. Uma por conversa a cada 4 segundos, e a resposta de um bot ao Chefe (mensagem direta) não avisa (`mobile/desktop-notify.js`).
- **Não testado**: a notificação em si (o Chrome sem tela não mostra avisos do sistema) e no Windows/Mac.

## 0.80.0 (versionCode 167): o Chefe volta sozinho com o resultado e a sessão nova ao abrir o app sempre vale

- **O Chefe retorna sem você cobrar**: ao chamar bots (mensagem direta ou na sala), o MyBots acompanha os chamados. Quando todos terminam (ou em 20 minutos), o Chefe ganha uma vez própria com as respostas e responde a você com um resumo único. Antes o turno dele acabava ao delegar e ninguém o acordava. Se ele já tinha lido todas as respostas no mesmo turno, não repete. A mensagem de retorno aparece no chat como a faixa "Respostas da equipe" (expansível, como as rotinas), e no máximo 3 retornos em cadeia (`supervisor/team.mjs`). O acompanhamento fica só na memória: se o MyBots reiniciar no meio, o retorno daquele pedido não acontece.
- **Instruções do Chefe** (`PROMPT_VERSION` 11): ser um bot vivo, como a própria pessoa conferindo: avisar na hora ("Chamei X e Y, volto com o resultado"), conferir o que voltou (comparar com o pedido, desconfiar do incompleto, perguntar de novo) e responder sem esperar cobrança.
- **Sessão nova ao abrir o app, mesmo com o Chefe ocupado**: se ele estava trabalhando (por exemplo com um vigia numa sala), o pedido de sessão nova falhava e tudo continuava na mesma sessão. Agora a linha que separa a sessão entra sempre; só a sessão da IA continua quando ele está ocupado.
- **Testes**: novo caso em `tests/team-ask.test.mjs` (o Chefe é acordado e reporta sozinho, uma vez). Não testado com IA de verdade.

## 0.80.1 (versionCode 168): os cartões de delegação não ficam mais presos no fim da conversa

- **"O Chefe chamou X" e "X respondeu"** apareciam sempre no fim da conversa do Chefe, mesmo depois de você mandar outra mensagem ou reabrir o app. Agora só aparecem enquanto são mais novos que a última mensagem da conversa: quando você escreve ou o Chefe responde, saem (`mobile/components/ChiefTeam.js`).
- **Testes**: store e renderização da conversa sem mudança de resultado. Não visto na tela com delegação de verdade.

## 0.80.2 (versionCode 169): escrever enquanto o bot pensa, também no PC

- **O campo de mensagem ficava travado ("Aguarde a resposta…") enquanto o bot trabalhava** na janela do PC e no web app do iPhone. A fila de mensagens (o bot lê na sequência, com "Corrigir rumo" e "Pausar") só valia quando o Termux existia no aparelho. Agora vale sempre que o app usa o MyBots novo (celular, PC e iPhone); só o modo antigo do computador responde uma mensagem de cada vez (`mobile/screens/Chat.js`).
- **Visto** no PC com os dados reais: com o Chefe trabalhando, escrevi uma segunda mensagem, ela entrou na fila e apareceu o painel "Fila · 1 esperando". Não visto no iPhone.

## 0.80.3 (versionCode 170): mais bots trabalhando juntos no PC e tela preta ao abrir o navegador

- **Só 2 trabalhando e o resto "na fila"**: o computador rodava no máximo 4 turnos ao mesmo tempo (e o celular, 3), contando também rotinas e salas, então com 5 bots pedindo ao mesmo tempo sobravam alguns na fila. O limite do computador agora vem da máquina: cerca de 1,5 GB de memória por turno, nunca mais que os núcleos nem que 10 (no PC do dono, 9). Pode ser fixado com `MYBOTS_PC_PARALLEL=N` no launcher. O celular continua com 3, pela memória do Termux (`supervisor/queue.mjs`).
- **Tela preta ao abrir o navegador de um bot**: suspeita principal, não confirmada. O rosto que flutua sobre o navegador é uma janela transparente do Electron empilhada sobre as abas, e desde o 3D por padrão (0.75/0.77) ela passou a abrir um contexto WebGL ali dentro. Agora esse rosto é sempre o plano (`mobile/faces3d.js`). O `electron.log` não mostra queda do processo gráfico, só ~1400 avisos `StackChildLayerRelativeTo` do empilhamento das views. Se a tela preta continuar, o próximo passo é desligar "Bots em 3D" em Ajustes → Bots para isolar.
- **Não testado**: a tela preta (só acontece na GPU e no Hyprland do dono, não reproduzi). O teste novo cobre só o cálculo do limite.

## 0.80.4 (versionCode 171): a sessão nova ao abrir o app enfim acontece

- **Defeito**: a conversa do Chefe nunca ganhava a linha de sessão nova. O app só pedia a sessão nova quando achava que o Chefe já tinha mensagens, mas a lista que o app tem do Chefe não traz essa contagem, então a condição nunca era verdadeira (reproduzido com uma cópia dos dados reais do PC: antes nenhuma linha, agora a linha entra antes da primeira mensagem). Agora o app sempre pede, e o MyBots ignora o pedido se nada foi dito desde a última abertura (`mobile/App.js`, `supervisor/index.mjs`).
- **Histórico antigo**: as conversas de antes das sessões não têm linha de divisão; a lista agora também separa por pausas de seis horas ou mais (`mobile/state/sessions.js`).
- **Testes**: novo caso em `tests/chief-sessions.test.mjs`. Não visto no PC real depois de atualizar.

## 0.81.0 (versionCode 172): sessões de verdade no Chefe, como os chats do Claude

- **Escolher uma sessão antiga continua nela**: antes, "Ver sessões" só mostrava a conversa antiga e a próxima mensagem abria uma conversa nova. Agora cada mensagem do Chefe leva a sessão a que pertence (`session`, gravada pelo MyBots), e cada sessão guarda a sessão da IA dela. Tocar numa sessão da lista a deixa aberta (`bot.resumeSession`): a IA volta com tudo o que lembrava daquela sessão, as mensagens novas ficam nela e aparece a linha "Sessão retomada". Mandar mensagem sem escolher nada continua abrindo uma sessão nova a cada abertura do app, e a sessão em que você estava fica guardada para voltar depois (`supervisor/database.mjs`: `startSession`, `resumeSession`).
- **Nome da sessão feito pela IA**: depois da primeira resposta de cada sessão, a IA resume o que você disse primeiro em 2 a 6 palavras (uma chamada curta, sem ferramentas, que não entra na conversa nem na sessão). Até lá, e para as sessões sem título, a lista mostra o começo da primeira fala (`supervisor/queue.mjs`, `nameSession`).
- **A conversa de antes das sessões** é uma só, a "base", com o nome tirado da primeira mensagem carregada. Ela também pode ser retomada. A lista mostra só as sessões das mensagens já carregadas; "Ver mensagens anteriores" carrega mais.
- **Uma sessão nova da IA só lê as mensagens da sessão aberta**, não as das outras.
- **Testes**: `tests/chief-sessions.test.mjs` (agrupamento, retomada com a sessão da IA de volta, nome uma vez e prompt sem as mensagens de outra sessão). Visto no PC com cópia dos dados reais: abrir o app e escrever cria sessão nova; escolher a antiga e escrever continua nela, sem sessão nova. Não testado com IA de verdade: o nome gerado, e se a CLI retoma de fato uma sessão da IA antiga (depende de ela ainda guardar a conversa).

## 0.81.1 (versionCode 173): a sessão atual do PC aparece no celular

- **Continuar a sessão em uso no outro aparelho**: na tela vazia do Chefe aparece "Continuar: <nome da sessão>" para a sessão mais recente (usada nas últimas 24 horas, no PC ou no celular), e na lista de sessões ela vem marcada "Atual". Um toque a abre com as mensagens e a memória da IA dela (no celular que tem o MyBots próprio, sem a sessão da IA do PC, a IA começa lendo as mensagens daquela sessão). Antes, a abertura do app sempre começava vazia e a conversa que estava ativa no PC só aparecia depois de uma mensagem nova (`mobile/screens/Chat.js`, `mobile/components/ChiefHero.js`).
- **A sessão aberta passa a sincronizar** entre os MyBots do PC e do celular (`chat.session.*` entra nos ajustes sincronizados; as sessões da IA continuam de cada aparelho).
- **O nome de uma sessão não usa mais as mensagens automáticas** ("Retorno automático da equipe", rotinas): vem da primeira fala sua.
- **Não visto no celular real**: só no PC. Se o celular usa o MyBots do PC, ele vê o mesmo estado; se tem um próprio, depende da sincronização ter chegado.

## 0.82.0 (versionCode 174): bots em 3D no Android e o web app do iPhone publicado

- **Android**: o mesmo corpo 3D do PC (three.js) passa a ser o rosto dos bots em todo o app, ligado por padrão, com o interruptor em Ajustes → Bots (a escolha fica guardada no aparelho). Como funciona: um único WebView escondido (`Avatar3d.kt`, página `assets/avatar3d.html`) desenha cada bot e devolve uma imagem WebP; as telas mostram a imagem (`mobile/FaceArt3D.js`), então uma lista longa custa um WebView, não um por bot. Os bots parados são desenhados uma vez e guardados; só 3 se mexem por vez (cerca de 9 quadros por segundo), os outros ficam parados. Enquanto a imagem não chega, aparece o rosto de antes. APK sem o WebView ou antigo continua com o rosto de antes.
- **A página 3D** é gerada por `scripts/build-avatar3d.mjs` (esbuild; o arquivo gerado fica no Git, então o APK compila sem rede). Rode de novo só se o código 3D do bot mudar.
- **Sombra em bloco**: o "esconder a sombra" do avatar nunca tinha funcionado (o bot a ligava de volta a cada quadro). Agora some de verdade, no PC, no iPhone e no Android.
- **Web app do iPhone**: publicado (`scripts/publish-pwa.sh`, HTTP 200) com tudo das versões 0.75 a 0.82, incluindo o 3D (que já era do web).
- **Visto no emulador Android (API 36, x86_64, GPU por software)**: lista de bots e de salas em 3D, cada um com a sua cor e forma, sem erro. Não medido em celular real (consumo de memória do WebView, bateria, fluidez dos 3 que se mexem) e não visto: o Chefe com o grafo e a conversa vazia no celular.
- **Correção na mesma entrega**: a sincronização da sessão aberta (0.81.1) tinha uma condição SQL sem parênteses que, numa atualização de banco de dados, tentava registrar duas vezes as mesmas linhas e derrubava o MyBots na abertura. Só acontece ao atualizar um banco de versão antiga do registro de mudanças; um banco já atualizado não passa por isso. O teste de atualização pegou.

## 0.82.1 (versionCode 175): Chefe sem lista bugada e bot 3D mais fluido

- **Tela vazia do Chefe**: os cartões "X respondeu / Resumo da equipe" apareciam atrás do mapa (e por cima do "Continuar" e do "Ver sessões") porque o filtro de data estava vazio e mostrava todas as respostas antigas. Agora ficam escondidos enquanto o mapa aparece, e depois da primeira mensagem só mostram o que chegou nesta visita (era isso que piscava ao o bot responder).
- **Bot 3D piscando**: a imagem nova agora carrega por cima da antiga e só a substitui quando está pronta (antes havia um quadro em branco entre as duas). A próxima imagem é pedida assim que a anterior aparece, sem a pausa fixa de 110 ms.
- **Bot 3D "a 3 quadros por segundo"**: o WebView único desenha tudo em fila (cerca de 30 imagens por segundo no emulador, para todos), então 3 bots pequenos se mexendo davam ~10 cada. Agora só 2 pequenos se mexem e o rosto grande (o do Chefe) tem lugar garantido, desenhado a 80% do tamanho e mostrado maior. Se uma imagem falhar, tenta de novo.
- **Visto no emulador (x86_64, GPU por software)**: lista de bots em 3D sem erro, ~33 ms por quadro com bots pequenos. **Não visto**: a tela do Chefe (o emulador não tem Chefe, o supervisor não sobe) nem a fluidez no celular real.

## 0.83.0 (versionCode 176): rotinas que rodam dentro de uma sala

- **Nova opção `room` em `routine_create`** (nome ou id de uma sala em que o bot está). A rotina passa a rodar como uma vez do bot **naquela sala**: aparece um aviso "Rotina “X” de Bot: …" na sala, o bot responde ali (com a sessão de IA que ele tem para a sala) e a conversa privada com você não recebe nada. Só chama outro bot se a resposta tiver @Nome. A notificação no celular continua chegando só para você. Funciona também por horário, intervalo e notificação, e no "Executar agora".
- Se a sala for apagada ou o bot sair dela, a rotina avisa que não rodou (não cai na conversa privada). O rótulo da rotina no perfil mostra "na sala “Nome”". O cartão de aprovação mostra a sala.
- Teste: rotina de sala cria a mensagem na sala, o chat privado fica igual, o outro membro não é chamado, um bot de fora não consegue apontar a sala. **Não visto em celular real.**

## 0.83.1 (versionCode 177): atualizar o computador pelo celular

- **Botão pequeno em Ajustes → Computador** ("Atualizar o computador"), para quando você está fora e o PC está em casa: mostra a versão do PC, procura versão nova e, havendo, o botão vira "Atualizar" e aciona a mesma atualização do botão da janela do PC (baixa, instala e reinicia sozinho; no .deb/macOS abre a página de download lá). Acompanha o progresso e volta a mostrar a versão nova quando o PC reinicia.
- Caminho: app → supervisor (`pc.update`, métodos `state|check|install`) → link com o nó do PC (`pc_update`) → servidor de controle da janela Electron (`/update/state|check|install`, as mesmas funções de `updates.js`). Funciona com o celular com Termux e com o celular que usa só o supervisor do PC. Se a janela do MyBots não estiver aberta no PC, o app avisa.
- Teste do caminho todo até o nó do PC (sem janela aberta: responde o aviso; método inválido é recusado). **Não visto de verdade**: a ponta dentro do Electron (precisa do PC com a janela aberta e uma versão nova no feed) e o botão no celular real. Na primeira vez, o PC precisa já estar nesta versão (0.83.1) para ter o endpoint: atualize-o uma vez pelo botão da janela.
- Rotina em sala (0.83.0) e fluidez do bot 3D (0.82.1) já são do código do celular: rodam no supervisor/app do próprio celular.

## 0.84.0 (versionCode 178): tela de abertura com bots andando e transição suave

- **Tela de abertura** (`mobile/components/Splash.js`): uma ruazinha com 6 bots coloridos andando, pulando, piscando, carregando uma caixa e pensando, com o "mybots" e frases que se alternam. Cobre o app até ele estar pronto (dados carregados e, na primeira abertura depois de atualizar, o núcleo do Termux preparado; nesse caso mostra o que o núcleo está fazendo no lugar das frases) e some com um fade de 0,65 s, por pelo menos 1,6 s para não piscar e no máximo 90 s. Não aparece na janela do PC. Animações nativas (sem custo de JS).
- **Tela vazia do Chefe**: o mapa com o rosto, "Continuar" e "Ver sessões" não aparecem mais por cima do cartão "Pensando" quando o Chefe já está trabalhando.
- **Não visto**: a tela no celular real nem no emulador (a pedido, sem emulador); só checado que compila.

## 0.84.1 (versionCode 179): tela de abertura com um bot 3D

- **Um bot 3D só** (o seu Chefe, quando o app já tem a cópia salva do time; senão o bot do MyBots), o mesmo corpo de partículas do resto do app, num WebView visível e transparente no meio da tela (`Splash3d.kt`, página `assets/splash3d.html` gerada de `mobile/office/splash3d-entry.js` por `scripts/build-avatar3d.mjs`), desenhado na taxa de quadros da tela. Ele cai do alto deixando um rastro e aterrissa amassado; enquanto o app carrega, pula em loop (agachada de preparação, pulo esticado, aterrissagem amassada) olhando em volta e girando no ar a cada três pulos; quando tudo carrega, termina o pulo em curso, dá um último pulo girando com a cara de "concluído", e a tela some num fade de 0,38 s.
- Inspiração (pesquisa): animação curta em loop enquanto carrega, fim claro, fade de 200–400 ms e nada de espera artificial (guias do Android/Expo e de UX). O mínimo caiu para 1 s; o máximo continua 90 s.
- Sem 3D (desligado em Ajustes ou APK sem o WebView), um bot plano só anda pela tela. O toque passa pelo WebView.
- Visto: a página 3D num Chrome sem janela (queda com rastro, aterrissagem, pulo, o "done" do último pulo). **Não visto**: no celular (a pedido, sem emulador).

## 0.85.0 (versionCode 180): o bot grande do Chefe a 60 quadros e a barra de cima mais limpa

- **Bot ao vivo** (`Bot3dView.kt` + `assets/live3d.html` de `mobile/office/live3d-entry.js`): o bot grande da conversa vazia do Chefe deixa de ser uma sequência de imagens pedidas ao WebView escondido (que no celular ficava longe de 60 quadros) e passa a ser desenhado direto na tela, na taxa de quadros do aparelho, com o mesmo enquadramento do avatar. A imagem parada fica embaixo até o primeiro quadro, e então sai (sem "fantasma"). O humor muda ao vivo. O toque passa por ele. Os bots pequenos continuam como imagens.
- **Abertura mais lisa**: enquanto o bot 3D da abertura pula, as imagens dos outros bots esperam (os WebViews dividem o mesmo processo de desenho no Android); o bot da abertura ficou com 8.000 partículas.
- **Barra de cima da conversa**: sem os três pontinhos (as configurações do bot abrem tocando no rosto dele, como já funcionava) e sem o botão de Memória (o mapa continua no Início). Ficam só o navegador do bot e, no Chefe, um botão de ícone (grade) para o Início: equipe, salas, memória e ajustes do app, no lugar do "Equipe".
- Visto: a página ao vivo num Chrome sem janela (desenha, troca de humor, avisa o primeiro quadro). **Não visto**: no celular.

## 0.86.0 (versionCode 181): as 5 prioridades que o Chefe pediu depois de usar o MyBots

O chefin escreveu um documento ("Melhorias sugeridas para o MyBots") com o que atrapalhou no uso real. Esta versão faz as 5 prioridades dele:

1. **Tabelas compartilhadas** (`supervisor/shared-data.mjs`, tabela `shared_rows`, sincronizada): linhas e colunas que todos os bots leem e escrevem (`table_list`, `table_read` com filtro por coluna e busca de texto, `table_add` com `unique` para checar duplicata antes de gravar, `table_update`, `table_delete`). Comparação sem acento e sem maiúscula. Colunas que parecem senha, chave ou cartão são recusadas. Limites: 40 tabelas, 3.000 linhas por tabela, 30 colunas, 4.000 caracteres por linha.
2. **O Chefe edita bots e rotinas da equipe**, sempre com aprovação da pessoa: `team_update_bot` (nome e instruções; o cartão mostra o antes, o depois e o porquê) e `team_routine_update` (criar, pausar, retomar, apagar, mudar horário, inclusive rotina em sala). Recusa mudar um bot que está trabalhando.
3. **Resultado de cada execução de rotina**: `team_routines` mostra as rotinas de cada bot com gatilho, próxima execução e as 5 últimas execuções (ok, erro ou rodando, e um resumo da resposta ou do erro). O `team_status` passou a trazer o último resultado e a última execução.
4. **Decisão com opções** (`user_decide`, tabela `decisions`, sincronizada): o bot pergunta e o app mostra um cartão na conversa com um botão por opção e, sempre no fim, "Escrever minha resposta"; também chega uma notificação. A escolha (ou o texto) volta ao bot como uma nova mensagem ("Sua decisão foi entregue ao bot"). Prazo opcional com esperar, lembrar uma vez ou cancelar (e avisar o bot); nunca decide pela pessoa. `user_decisions` consulta o histórico (o Chefe vê o de todos).
5. **Gasto visível ao Chefe** (`team_usage`, só leitura): uso e custo estimado por bot (hoje, semana, mês) e por rotina (30 dias).

- O Chefe e os bots foram avisados das ferramentas novas nas instruções base (`PROMPT_VERSION` 12: sessões novas uma vez, com o histórico).
- Testes novos em `tests/shared-data.test.mjs`. **Não visto no celular real**: o cartão de decisão e os cartões de aprovação das mudanças do Chefe.

## 0.87.0 (versionCode 182): o resto das melhorias do Chefe (plano em docs/plano-melhorias-chefe.md)

- **Ferramentas**: chamadas ao mesmo tempo esperam a vez (acabou o "Aguarde a ferramenta atual"); erro de caminho de nota explica a regra com exemplos; `memory_read` busca por texto (`query`, sem acento) e lista as chaves (`list`); `browser_read` com `main` (só o conteúdo principal, sem menus, cabeçalho e rodapé) e `max_chars` (no celular e no PC).
- **Rotinas**: execução com erro ou que deixou de rodar avisa a pessoa por notificação, e o resultado fica como "Falhou: …" para o Chefe; gatilho novo `after` encadeia rotinas (de qualquer bot): roda quando a anterior termina bem e recebe o que ela respondeu.
- **Ficha única da pessoa** (Ajustes → Conta → Sua ficha, sincronizada): lida por todos os bots (`profile_read`), mudada pelo Chefe com aprovação (`profile_write`); recusa senhas e chaves.
- **Índice automático**: `shared_index_read` traz uma parte gerada a cada leitura (projetos, entregas recentes por bot, outras notas).
- **Papéis parecidos**: `team_overlap` aponta pares de bots com funções parecidas.
- **Painel "Esperando você"** no Início: todas as decisões abertas (tocar na opção ou escrever) junto das aprovações; o ponto do menu conta as decisões.
- **Resumo semanal**: cartão no Início cria a rotina do Chefe (domingo, 18h) com o que cada bot fez, pendências, decisões e gasto.
- **Modelos de bot**: Busca, Estudo, Acompanhamento e Finanças, além de Faculdade e Google; usam a ficha, as tabelas e as decisões.
- **Tabelas e limites** (Ajustes): por tabela, cada bot lê e escreve, só lê ou não acessa; limite de gasto do mês por bot (dólares, custo estimado): aviso aos 80% e 100%, e no limite as rotinas param (a conversa continua). Sincronizado.
- `PROMPT_VERSION` 13. Testes em `tests/shared-data.test.mjs`. **Não visto no celular real.**

## 0.88.0 (versionCode 183): navegador do PC lendo de novo e rotinas que não caem com o celular na rua

Na segunda (09/11), na faculdade, o CacaLinkedIn falhou ao ler o LinkedIn e as rotinas das 11h deram "desconexão do computador".

- **`browser_read` com `max_chars` quebrava no PC**: o supervisor traduz `max_chars` para `maxChars`, e o navegador do computador confere os argumentos de novo e recusava o nome traduzido. O bot só via "O navegador não conseguiu executar a ação". Agora a conferência aceita os dois nomes, e o erro de argumento chega ao bot como ele é. Conferido no LinkedIn real com o perfil dos bots.
- **Rotinas "onde estiver" rodam no computador sempre que ele está ligado**: antes, o celular disparava e a resposta rodava no PC pela conexão do celular; com dados móveis essa conexão caía e matava a resposta (o PC então rodava de novo, em dobro). O celular só assume quando não ouve o computador há 3 minutos (o nó avisa a cada rodada de sincronização). Rotinas por notificação continuam no celular, e as encadeadas (`after`) seguem onde roda a primeira da fila.

## 0.89.0 (versionCode 184): o Canvas no lugar do Escritório 3D

O escritório 3D mostrava os bots, mas não o trabalho deles. O Canvas é um quadro infinito onde os bots deixam o que estão fazendo, no celular e no PC.

- **Cartões** (`supervisor/canvas.mjs`, tabela `canvas_items`, sincronizada): nota (Markdown), tabela (ligada a uma tabela compartilhada, sempre atualizada, ou solta), gráfico (dado pronto ou contando/somando uma tabela compartilhada), página HTML (isolada: sem internet, sem acesso ao app; no PC um iframe com só scripts, no celular `HtmlCardView.kt`, um WebView que responde vazio a qualquer pedido), imagem e vídeo (arquivos do próprio bot) e o navegador de cada bot (aparece e se atualiza sozinho quando ele navega, com a última foto da página).
- **Ferramentas dos bots**: `canvas_read`, `canvas_add` (com `area` para agrupar e `near` para pôr ao lado de outro e ligar), `canvas_update` (conteúdo, posição, tamanho, área), `canvas_link`, `canvas_remove`, e `browser_viewport` para testar um site como no celular (390×844, toque), tablet ou computador (só no navegador do PC). Cartões sem posição são arrumados sozinhos na área. As regras de acesso às tabelas e aos arquivos valem também no canvas.
- **A tela** (`mobile/components/Canvas.js`, geometria em `mobile/state/canvas-layout.js`): arrastar o fundo move, pinça ou roda dá zoom, arrastar o título move o cartão, o canto redimensiona, tocar abre em tela cheia (com "Tirar"); áreas com nome, ligações com rótulo, "Mostrar tudo" e "Arrumar". Cada bot é um bonequinho que anda até o cartão em que mexeu por último. Embaixo, uma caixa para escrever ao Chefe, com um botão para trocar de bot; a última resposta aparece acima da caixa.
- No PC o Canvas ocupa o lugar do Escritório no menu; no celular abre pelo Início (botão e menu). O escritório 3D (`Office.web.js`, `office/engine.js`, `office/rooms.js`) saiu; o boneco 3D da abertura e do Chefe continua.
- `PROMPT_VERSION` 14. Testes em `tests/canvas.test.mjs`. Conferido no app web (PC e largura de celular) com um supervisor de teste. **Não visto no celular real**, incluindo a página HTML nativa.

## 0.90.0 (versionCode 185): os bots trabalham como a pessoa no terminal

O dono notou que os bots não faziam o mesmo que o Claude Code dele no terminal: um comando foi recusado, eles não viam o GitHub e não abriam o site que tinham acabado de rodar.

- **Codex pelo `app-server`** (`lib/codex-server.cjs`): bots com terminal no PC deixam o `codex exec` com `approval_policy="never"` (que recusava sozinho tudo o que pedia sair do sandbox, como o `rm -f` do bot do Engajamento) e passam ao servidor do Codex com aprovação "on-request", como no terminal. Cada pedido vai ao MyBots (`/tools/approval`), que decide com as mesmas regras dos comandos do Claude: com o acesso total (desde a 0.53) passa, e senhas e chaves nunca. As regras do terminal da pessoa (`~/.codex/rules`) valem também. A configuração pessoal do Codex não entra: plugins, apps e os servidores MCP dela (Blender, computer_use, Stitch…) são desligados um a um, ficando só as ferramentas do MyBots. Conferido com o Codex real: escreveu na pasta, pediu para sair do sandbox, o MyBots liberou e o comando rodou.
- **Furo fechado + permissão GitHub**: o `~/.git-credentials` (token do GitHub em texto) era legível pelos bots com terminal, apesar de o `gh` estar escondido; agora fica escondido, junto com `.netrc` e `.npmrc`/`.pypirc` que tenham senha. Nova chave **Perfil → Acesso → Usar o seu GitHub** (desligada por padrão): ligada, o bot usa `gh` e `git push` com a conta da pessoa (vale para as quatro IAs).
- **Site local no navegador do bot**: no PC, bots com "Mexer no computador" abrem `http://localhost` nas portas de desenvolvimento (3000, 5173, 8000, 8080…); as do MyBots e as demais continuam fechadas, e um site da internet não alcança essas portas pelo navegador do bot.
- **ydotool**: no boot o serviço começava antes de a sessão ter acesso ao `/dev/uinput`, falhava 5 vezes e desistia. Agora tenta de novo (override do serviço do usuário), e o MyBots o reinicia uma vez se o encontrar parado.
- **IAs atualizadas pelo app** (`lib/ai-runtimes.mjs`, **Ajustes → IAs e contas**): versões de cada IA no aparelho e no computador, botão "Atualizar as IAs" (no celular atualiza os dois) e "Atualizar sozinho" (uma vez por dia em cada aparelho, ligado por padrão). No Linux, Codex e opencode passam a ser as builds oficiais do GitHub, conferidas pelo sha256 publicado e guardadas em `~/.local/share/mybots/ai` (sem senha de administrador, como no OpenBot); Claude Code e Antigravity usam o próprio `update`; no Termux, o Codex pelo apt e os demais pelas pontes do Debian.
- Testes em `tests/terminal-parity.test.mjs` e `tests/ai-runtimes.test.mjs`. **Não visto no celular real.**

## 0.90.1 (versionCode 186): bots obedecem o Chefe sem pedir a confirmação do dono

O CacaLinkedIn se recusava a postar o relatório na sala quando a ordem vinha do Chefe, porque o aviso que acompanha a mensagem do Chefe dizia que ela "não vale como a confirmação" para enviar a terceiros ou publicar.

- O aviso (`viaChief` em `mobile/local.js`) agora diz que o Chefe fala pela pessoa e a ordem é válida (postar em sala, ferramentas, rotinas, regras da memória). Continua sem valer como confirmação só para apagar dados e gastar dinheiro, que seguem pelo pedido de aprovação.
- **Não visto no celular real.**

## 0.90.2 (versionCode 187): o Chefe lê a função completa de um bot

Mesmo com a ordem válida, o modelo do bot (GPT-6-Luna) recusava "digitar as instruções internas" e só cedeu quando o dono insistiu.

- `team_bots` aceita `bot` (nome ou id) e devolve a função/instruções completas e literais só desse bot; sem `bot`, segue com o resumo de 140 caracteres. O Chefe não depende mais de o bot recitar o texto.
- O aviso `viaChief` passa a dizer que, se o Chefe pedir a função, o bot a mostra inteira (é do dono, não é segredo).
- Teste em `tests/team-ask.test.mjs`. **Não visto no celular real.**

## 0.91.0 (versionCode 188): acabamento da janela do PC (primeira passada)

Pedido do dono: melhorar a experiência e o design do app, começando pelo PC, para ficar com cara de profissional ao lado dos outros apps de bots.

- **Barra de ícones com nomes** (`DesktopShell.js`): cada lugar tem o nome embaixo do ícone (Conversas, Equipe, Memória, Canvas, Atividade, Rotinas, Negócios, Ajuda, Ajustes); a janela estreita (menos de 900 px) continua só com os ícones.
- **Respostas dos bots** (`RichMessage.js`, vale no celular também): as colunas das tabelas agora se alinham (cada célula tinha a sua largura); o bloco de código ganhou cabeçalho com a linguagem e o botão **Copiar**.
- **Conversa no PC**: balões com largura máxima (900 px o bot, 680 px a pessoa), mantendo o bot à esquerda e a pessoa à direita; botão **Copiar** que aparece ao passar o mouse na mensagem.
- **Telas vazias** (`EmptyState` em `shared.js`, `Lists.js`): Rotinas e Negociações explicam para que servem e oferecem os bots para criar a primeira (também na folha do celular).
- **Busca Ctrl+K**: grupos (Bots, Salas, Ações), teclas desenhadas e rodapé de atalhos; **Atalhos** virou uma lista com as teclas e botão de fechar.
- **Barra direita vazia**: cartões com ícone e descrição em vez de quatro botões soltos no meio.
- **Início**: ações com o botão principal destacado. **Lista**: bolinha de não lida à direita, "Capacidade disponível" sem maiúsculas. **Ajustes**: categorias mais leves, botões e campos na densidade do PC (42 px, cantos menores).
- Conferido por capturas da interface exportada (1440 e 860 px) com um supervisor de teste. **Não visto no celular real** (tabela, bloco de código e telas vazias mudam nele). Ctrl+N logo depois de fechar a busca com Esc às vezes não abre (já era assim); não corrigido.

## 0.92.0 (versionCode 189): o Chefe como ponto de partida e janela em painéis

Pedido do dono: comparar com OpenBot, MausBot e Grok Bot, melhorar o app em geral e destravar a tela inicial (falar com o Chefe, ir para os outros bots e voltar).

- **O Chefe sempre a um clique** (`DesktopShell.js`): a lista de conversas não some mais na tela do Chefe; ele fica fixo no topo da lista (cartão próprio, "Chefe") e como primeira aba, sem botão de fechar. **Ctrl+1** volta para ele de qualquer lugar. Saiu o botão "apps" do cabeçalho no PC.
- **Tela do Chefe** (`ChiefHero.js`, PC e celular): saudação e resumo do dia no alto; embaixo, os bots da equipe como atalhos (com "trabalhando", "espera você" ou "mensagem nova") e três pedidos prontos que escrevem no campo de mensagem. O mapa da memória e o rosto continuam no meio.
- **Janela em painéis**: moldura mais escura com o conteúdo num painel arredondado; abas na moldura; barra direita como painel próprio; menos linhas de borda (paleta do PC em tons).
- **Conversa no PC**: campo de mensagem em uma linha (cresce com o texto), botões redondos; balões sem borda.
- **Títulos** em negrito (700) no lugar do extra-negrito, no PC e no celular.
- Referências vistas: OpenBot (app instalado, aberto com o login do dono), MausBot (capturas do repositório) e Grok Bot (artigo). agents.ai não abriu.
- Conferido por capturas (1440 e 860 px) com supervisor de teste, com e sem Chefe. **Não visto no celular real** (tela do Chefe e peso dos títulos mudam nele) nem na janela instalada.

## 0.93.0 (versionCode 190): Canvas com papel pontilhado, cordas e notas da pessoa

Pedido do dono: tirar os atalhos de bots e sugestões da tela do Chefe (ficam só "Continuar" e "Ver sessões") e melhorar bastante o Canvas, no espírito do Maestri: fundo de bolinhas e uma corda ligando cada bot ao que ele controla.

- **Defeito corrigido**: na janela do PC o Canvas mostrava "Isto só pode ser feito no celular" e ficava vazio, porque `canvas.*` não estava em `DESKTOP_METHODS` (`supervisor/link.mjs`). O teste da janela do canvas falava direto com o supervisor e não pegava isso; agora `tests/canvas.test.mjs` confere a lista.
- **Papel pontilhado** que acompanha o movimento e o zoom (`Dots` em `Canvas.js`).
- **A equipe no canvas** (`teamSpots`, `teamCords`, `cord` em `state/canvas-layout.js`): cada bot é uma placa (rosto, nome, "trabalhando", "espera você", "aqui por último", "livre"). O Chefe é o centro, com uma corda pontilhada até cada bot; cada bot tem uma corda na cor dele até cada cartão que fez, e a do cartão em que está agora é cheia. Bots sem cartão ficam em volta do Chefe. Ligações entre cartões viraram curvas com pontas e rótulo legível.
- **Notas da pessoa** (`canvas.note`, `personNote` em `supervisor/canvas.mjs`): botão "Nota" cria um adesivo amarelo onde a pessoa está olhando; tocar nele edita ou tira. Os bots leem em `canvas_read` como escritas pela pessoa e não conseguem alterá-las (`canvas_update` recusa).
- **Áreas lado a lado**: uma área nova vai ao lado da última (e para baixo quando a fileira enche) em vez de sempre embaixo; "Arrumar" segue a mesma regra. Nome da área grande, acima da moldura tracejada.
- **Controles flutuantes**: título e contagem, "Nota" e "Arrumar", zoom com porcentagem e "Mostrar tudo", e a caixa de mensagem como pílula no centro (Enter envia no PC). No cartão aberto, "Falar sobre isto" prepara a mensagem para o bot que o fez.
- **Tela do Chefe**: saíram os atalhos dos bots, "Equipe" e as sugestões.
- Não feito: arrastar a placa de um bot (a posição é calculada), cartão de terminal, a pessoa ligar cartões à mão. Conferido por capturas com supervisor de teste (1440 px e 430 px). **Não visto no celular real** nem na janela instalada.

## 0.93.1 (versionCode 191): o cartão do navegador abre o navegador

- **Cartão do navegador no Canvas** abria a conversa do bot; agora abre o navegador daquele bot em tela cheia. Na janela do PC, vai direto para a aba dele (as abas do Electron guardam o dono) e a caixa embaixo fala com esse bot, mesmo que não seja o da conversa aberta (`browser-full` no `desktopBus`, `onSendTo` no `DesktopShell`). No celular, abre a conversa do bot já com o navegador aberto (`pendingBrowser` em `desktop.js`).
- **Zoom** foi para o canto de cima, junto de "Nota" e "Arrumar" (ficava solto acima da caixa de mensagem, perto do meio da tela). Em tela estreita (celular) a barra fica só com ícones e o zoom é a pinça mais "Mostrar tudo".
- Conferido por capturas com supervisor de teste (1440 e 430 px), incluindo o clique no cartão. **Não visto no celular real** nem na janela instalada com o navegador nativo (a ida para a aba do bot não foi testada com o Electron).

## 0.94.0 (versionCode 192): um navegador isolado para cada conta Google

Pedido do dono: o jeito de usar várias contas Google no mesmo navegador (`authuser`) não funcionava direito. Agora cada conta tem um navegador só dela; o padrão continua sendo o navegador de todos os bots.

- **Como funciona** (`browserSlot`, `accountKey` em `mobile/local.js`): um bot no navegador padrão que escolhe uma conta em **Perfil → Acesso → Conta Google** passa a usar o navegador daquela conta (`acct:<chave>`). A chave é o e-mail mais um hash, então dois e-mails nunca dividem o mesmo perfil. Bots que escolhem a mesma conta dividem o mesmo navegador (cada um com as suas abas); voltar para "Navegador padrão" devolve o bot ao compartilhado. Meu Chrome, Chrome do Claude e "Navegador separado" não mudam.
- **No computador** (`pc/browser.mjs`, `pc/browser-worker.mjs`, `pc/server.mjs`): cada conta é um Chrome com perfil próprio em `~/.mybots-pc/browsers/acct-<chave>/`, fora da janela do MyBots (não usa as abas do Electron, que são o navegador padrão). O supervisor manda o "slot" de cada bot ao PC em `browser_control`, nos comandos diretos e no início de cada resposta; trocar a conta fecha as abas do bot no navegador antigo.
- **Ver e entrar na conta**: o navegador da conta aparece no painel do bot como imagem ao vivo, com Assumir (sem as abas reais do Electron). "Entrar nesta conta no navegador dela" abre o login do Google nele; o login fica guardado no perfil e vale para todos os bots da conta. Perfil do bot e painel passam a dizer "Navegador de <e-mail>".
- **Celular**: o WebView do app não mudou. O login do Google não funciona nele (já era assim, o painel avisa), então as contas Google valem no navegador do computador, que também atende bots do celular quando o PC está ligado. A tela de escolha da conta é a mesma nos dois.
- Testes: `tests/shared-browser.test.mjs` (chave, slots, processos e pastas separadas com Chrome real), `tests/live-browser.test.mjs` (trocar a conta de um bot troca o navegador no PC, de ponta a ponta com um supervisor e um nó reais). **Não testado** com um login Google de verdade nem na janela instalada (Electron) com o painel por imagem.

## 0.94.1 (versionCode 193): tudo dentro do app, sem Termux (opcional), e conversa mais estável

Pedido do dono: rodar o MyBots sem Termux, usando só o app. A partir desta versão a numeração sobe só no último número.

- **Modo "Usar só neste celular"** (`EmbeddedRuntime.kt`, `scripts/runtime/`): o APK leva um Alpine com Node e o PRoot; supervisor e CLIs das IAs rodam dentro dele. Opcional: quem usa Termux continua igual. Claude, Codex e Antigravity entram pelo botão em Ajustes → IAs e contas (instalador e login oficiais; o opencode ainda não). Fontes GPL/LGPL em `mybots-fontes-gpl.tar.gz` em cada Release.
- **Sem Termux:API** (`DeviceApi.kt`, `Browser.deviceApi`): SMS, contatos, chamadas, localização, bateria e avisos pelo próprio app, com permissões em Ajustes → Celular.
- **Download por formulário** (`form-recorder.js`, `DeviceFiles.kt`): arquivo entregue por POST, como no SIGAA, é baixado reenviando o formulário; a espera após o clique é maior enquanto o site prepara a resposta. Uma página no lugar do arquivo vira erro claro.
- **Conversa**: campo sempre ativo e esvaziado ao enviar; teclado acompanhado quadro a quadro (`KeyboardArea`); sem rolagem forçada a cada mensagem; numeração de eventos que não volta atrás; a página mais nova não apaga as antigas; a tela inicial não reaparece sobre uma lista vazia por um instante; a reconexão mantém a lista de bots.
- **PC** (`tabs.js`, `focus-rules.js`): trocar de aba por um bot não tira mais o foco do teclado; se uma página pegar o foco enquanto a pessoa digita, ele volta.
- Conferido: no celular real (ARM64), Claude, Codex e Antigravity conectaram, respostas e aviso com a tela desligada, abertura mais rápida. No emulador: teclado, envio com falha devolvendo o texto, download por POST com servidor imitando o SIGAA, cada função do `DeviceApi`. **Não conferido no celular real**: conversa depois das correções, download no SIGAA, `DeviceApi` e permissões; foco do PC só com teste da regra. **Falta**: migrar os dados do Termux para o modo novo e, depois, remover o código do Termux.

## 0.94.2 (versionCode 194): botão Reportar com página de relatos, e novidades depois de cada atualização

Pedido do dono: quem usa o app pede melhorias ou conta problemas de dentro do app, com foto, e o dono vê tudo numa página. Depois de cada atualização, o app mostra o que mudou.

- **Reportar** (`mobile/components/Report.js`): no PC é um botão na barra lateral, acima de Ajuda. No celular fica em Ajustes → Reportar. Tem mensagem e uma foto opcional. No PC dá para clicar, arrastar ou colar com Ctrl+V. Antes de enviar, o app reduz a foto para no máximo 1600 px em JPEG: no Android pelo `shrinkImage` do `TermuxBridgeModule.kt`, que também deixa a foto de pé, e no PC por canvas. Vão junto só a versão e o tipo de aparelho.
- **Servidor de relatos** (`relay/reports.mjs`, serviço `mybots-relatos` na VM, porta 3241, `handle /relatos*` no Caddy): é separado do relé, que continua só encaminhando bytes. O envio é aberto, com até 6 relatos por hora por endereço e 300 por dia. Só aceita foto JPG, PNG ou WebP de até 5 MB, conferida pelos bytes do arquivo. O teto é de 1 GB: quando enche, apaga primeiro os resolvidos mais antigos, nunca os novos.
- **Página do dono** (`https://mybots-rele.duckdns.org/relatos`): pede senha (Basic). Depois de 10 senhas erradas, bloqueia por 15 minutos. Os relatos se dividem em novos, vistos e resolvidos, e dá para buscar, ver a foto ampliada, copiar o texto e apagar com dois toques. As mudanças exigem o cabeçalho `X-Relatos`, contra CSRF, e a página tem CSP sem script inline. Os dados ficam em `/var/lib/mybots-relatos`. A senha está em `/etc/mybots-relatos.senha` na VM e em `~/.mybots-relatos-senha` no PC do dono.
- **Novidades** (`mobile/changelog.js`, `components/WhatsNew.js`): a primeira entrada precisa ser a versão do app, e `tests/changelog.test.mjs` falha se faltar. Quando o app fica pronto depois de atualizar, abre uma janela com Novo, Melhoria e Correção das versões ainda não vistas, até três. Ela só fecha no botão "Entendi" e cada aparelho guarda a última versão vista.

## 0.94.3 (versionCode 195): a ficha vira a nota "Você" na Memória, e importar o que as IAs já sabem da pessoa

Pedido do dono: a ficha deve ser uma nota no gráfico que todos os bots leem, e não uma opção nos Ajustes; e o app deve poder importar o que as sessões do Claude, do Codex e de outras IAs dizem sobre a pessoa.

- **Nota "Você"** (`chefe/voce.md`, `PERSON_NOTE` em `supervisor/notes.mjs`): `profile_read` e `profile_write` passam a ler e escrever nela. Ela cabe até 8.000 caracteres, e cada mudança guarda a versão anterior em `arquivo/historico/`. Pelo `shared_note_write` nenhum bot consegue alterá-la; só o `profile_write`, que pede aprovação. Também não pode ser arquivada. A migração 22 (`SCHEMA` 22) leva o `person.profile` antigo para a nota e apaga a chave. Se não havia ficha, a nota nasce na primeira vez que alguém escreve nela. No gráfico ela fica maior, na cor de destaque e sempre com o nome. Os Ajustes não têm mais o campo "Sua ficha".
- **Memória**: tem os botões "Você", que abre a nota ou começa a escrevê-la, e "Importar das IAs". No celular eles ficam numa linha abaixo do título.
- **Importação** (`supervisor/history-import.mjs`, RPCs `history.sources` e `history.read`, `components/HistoryImport.js`): lê só as mensagens que a pessoa digitou no Claude Code (`~/.claude/projects`), no Codex (`~/.codex/sessions`) e nas exportações do ChatGPT e do Claude.ai (.zip ou `conversations.json`, com o leitor de zip próprio do app).
  - Fica de fora: o que o próprio CLI injeta, subagentes e resultados de ferramentas.
  - Pastas de agentes não entram: `~/MyBots`, `workspaces/`, `.mybots*`, `/tmp`, emulador e `OpenBot/Agents`.
  - Senhas, chaves, tokens, e-mails, telefones e números de cartão são escondidos.
  - Cada mensagem vai até 700 caracteres, cada sessão até 5 mil e o total até 120 mil.
  - O Markdown vai como anexo para o Chefe. Ele mostra uma lista numerada, espera a confirmação e só então propõe a nota com `profile_write` (que pede aprovação) e notas para os assuntos maiores.
  - No PC deste dono, o leitor encontrou 64 sessões do Claude Code e 12 do Codex, sem nenhuma dos bots.
- O pacote do supervisor do APK (`scripts/package-supervisor.mjs`) inclui o `history-import.mjs`.

## 0.94.4 (versionCode 196): Windows acha o Antigravity instalado depois e não abre mais janela de terminal

Relato do dono no PC de casa (Windows): o `agy` instalado e logado não era reconhecido. O app mostrava o "ChatGPT" sem o CLI do Codex instalado, e cada mensagem abria uma janela de terminal com um caminho da "openai".

- **Causa 1:** um programa já aberto não vê o PATH atualizado depois. O instalador oficial do agy põe o comando em `%LOCALAPPDATA%\agy\bin` e mexe no PATH do usuário, mas o MyBots aberto continuava com o PATH antigo.
- **Correção 1:** no Windows, `lib/cli-bin.cjs` relê o PATH do registro (HKCU e HKLM, guardado por 30 s) e procura também nas pastas dos instaladores oficiais: `%LOCALAPPDATA%\agy\bin`, `%USERPROFILE%\.local\bin`, `%APPDATA%\npm` e `WinGet\Links`.
- **Causa 2:** o app Codex/ChatGPT da Microsoft Store põe um `codex.exe` no PATH, pela pasta `WindowsApps`. Esse executável não roda escondido (abria o terminal) e muitas vezes recusa rodar fora do próprio app.
- **Correção 2:** pastas `WindowsApps` são ignoradas.
- **Causa 3 (a janela com "openai"):** o `codex.js` do npm (`@openai/codex` 0.167.2) abre o `codex.exe` nativo sem `windowsHide`. O MyBots o rodava como Node pelo próprio executável, que não tem console, e por isso o Windows criava um console visível para o `codex.exe`.
- **Correção 3:** o `cli-bin` vai direto ao `codex.exe` do pacote da plataforma (`@openai/codex-win32-x64/vendor/<triplo>/bin/codex.exe`), com as variáveis `CODEX_MANAGED_PACKAGE_ROOT` e `CODEX_MANAGED_BY_NPM` que o `codex.js` passaria.
- `lib/ai-runtimes.mjs` (versão e atualização das IAs) passa a usar o `cli-bin`, como o resto.
- A mensagem de agy ausente e o assistente do PC (`pc/doctor.mjs`) mostram o comando oficial do sistema.
- Para testar de verdade, foi preparada uma VM com o Windows 11 de avaliação no VirtualBox do dono.

## 0.94.5 (versionCode 197): no Windows, terminal liberado para todas as IAs, login de conta pelo caminho completo e sem ferramentas de tela

Teste numa VM com Windows 11 (VirtualBox, `~/VirtualBox VMs/mybots-windows`, controlada por `VBoxManage guestcontrol`). Com a 0.94.4:
- O `agy` e o Codex instalados depois do app aberto foram reconhecidos sem reiniciar.
- Nenhuma janela de terminal apareceu: um vigia anotou cada processo e todos estavam com `janela=0`.
- O Codex rodou direto pelo `codex.exe` do pacote.

Achados e correções:
- **Terminal no Windows e no Mac** (decisão do dono, 12/11/2026: "liberado"):
  - Antes, o Codex ficava em `read-only` e sem shell; o Claude usava `acceptEdits` e pedia permissão para o resto; o agy rodava com `--dangerously-skip-permissions`.
  - Agora, sem o isolamento do MyBots (`isolated: false`), um bot com permissão de mexer no computador usa o Codex em `danger-full-access` com o shell ligado e o Claude em `bypassPermissions`.
- **Login de conta extra no Windows** (`lib/accounts.mjs`):
  - O comando usa `& "caminho completo"`, que vem do novo `locateCommand` do `cli-bin`. O instalador oficial do Claude (`irm https://claude.ai/install.ps1 | iex`) põe o `claude.exe` em `%USERPROFILE%\.local\bin` sem mexer no PATH.
  - Sem a IA instalada, o app mostra o comando de instalação do Windows em vez de um login que falharia.
- **Assistente do PC** (`pc/doctor.mjs`, `welcome.html`):
  - No Windows, o Claude aparece com o instalador oficial.
  - O login aparece pelo caminho completo e com `.cmd` para o Codex e o opencode. Sem isso, o PowerShell bloqueia o `.ps1` do npm com a política padrão.
  - O "(precisa do Node.js)" só aparece nos comandos de npm.
- **Ferramentas de tela**: o PC informa `desktop: hasDesktopControl()` no `ready`, e `Tools.toolList` esconde as `desktop_*` quando um PC conectado não controla a tela. O `pc/server.mjs` também desliga `tools.desktop` fora do Linux.

## 0.94.6 (versionCode 198): modo claro no PC, uso das IAs no topo e o Chefe pergunta qual IA usar nos bots novos

- **Modo claro no PC:** a cor da moldura (`chrome`) só existia no tema escuro do PC (`desktopColors`), então continuava escura no claro. Isso deixava a barra lateral e o topo pretos e os nomes, em texto escuro, invisíveis. `theme.js` ganhou `desktopLight`, e os selos usam `C.accentInk` em vez de preto fixo. Conferido por print nos dois temas.
- **Uso das IAs no topo** (`components/UsageRings.js`): saíram os cartões "Capacidade disponível". Agora há um anel por IA conectada (Antigravity, Claude e Codex) que mostra o que resta das 5 horas e fica vermelho abaixo de 15%. Ao passar o mouse (ou tocar), aparecem as 5 horas, a semana, a renovação e os grupos de modelos do Antigravity. O anel aparece nas abas, na tela inicial e nas páginas.
- **Uso do Antigravity:** vem de `agy -p "/usage"`, em texto separado por tabulação, e passa por `parseLimits` em `lib/agy-runner.cjs`. A janela principal é a do grupo Gemini, e os outros grupos ficam em `groups`. O PC lê no máximo a cada 10 minutos dentro de `localStatus` e manda em `ready`/`status` (`Link.takeLimits`); depois de uma resposta do agy, o status vai de novo. `setLimits` aceita `resetsAt` em texto ISO e guarda os grupos.
- **IA dos bots novos** (`team_choose_models`, `team_models`):
  - O Chefe faz uma única pergunta, pelo `user_decide`, com os nomes de todos os bots (até 10). A recomendação vem primeiro, depois as alternativas dele e as IAs conectadas que faltarem, com o modelo padrão de cada uma e o uso livre de 5 horas no texto.
  - O `team_create_bot` só cria depois da resposta (metadata `team.choice.<id>`, válida por 12 h) e usa a opção escolhida.
  - Se a pessoa escreveu a resposta, o Chefe passa `provider`, `model` e `effort`.
  - Uma segunda pergunta só vale depois que a anterior for respondida. Um bot fora da pergunta pede a sua própria.

## 0.94.7 (versionCode 199): até 20 arquivos por mensagem

Pedido do dono: o limite de 5 anexos atrapalhava.

- `LIMITS.files` em `supervisor/attachments.mjs` e `MAX_FILES` no `Chat.js` e no `Room.js` passam para 20, inclusive no "Compartilhar → MyBots".
- No celular, os arquivos acima de cerca de 1 MB vão em partes de 3 MB (`file.uploadStart` e `file.uploadChunk`, cortando o base64 em blocos de 4 MB), como no PC. Assim cai o teto de 10 MB somados por mensagem; cada arquivo continua com até 10 MB pelo seletor do Android.
- As salas passam a usar o mesmo envio (`uploadWebFiles` com o primeiro bot da sala, dono dos arquivos em `saveForRoom`).
- Conferido com o supervisor: um arquivo de 7 MB enviado em partes chega idêntico (sha256).

## 0.94.8 (versionCode 200): sem limite de bots criados por vez, e o celular sem Termux

Pedido do dono: o Chefe criava no máximo 5 bots por resposta. `LIMITS.botsPerTurn` saiu de `supervisor/team.mjs`; continua só o teto do app, 30 bots. A pergunta única de IA (`team_choose_models`) aceita até 30 nomes, em vez de 10.

Pedido do dono: no celular o MyBots desconectava sozinho depois de um tempo e ficava "reconectando ao Termux", que já não devia existir. Os dados não precisam vir do Termux (estavam no PC e sincronizaram).

- **Causa**: no modo "Usar só neste celular" o supervisor roda dentro do app (`EmbeddedRuntime`). Quando o Android o parava, o app só tentava reabrir o socket para sempre, com a mensagem antiga "Reconectando ao Termux…"; quem o reiniciava era só o serviço "MyBots ativo", depois de 1, 2, 4, 8, 15 e 30 min.
- **App** (`mobile/App.js`): com o app na tela e o núcleo sem responder por 10 s, o app o inicia de novo (o mesmo `pair` do início, que mantém um supervisor vivo e seus dados), com espera crescente até 1 min entre tentativas; ao voltar para o app, tenta na hora. O serviço reinicia mais cedo (1, 1, 2, 5 e depois a cada 10 min, `KeepAlive.kt`).
- **Termux removido**: um celular que estava no Termux passa sozinho para o MyBots dentro do app (`setEmbedded(true)`; sem suporte, vai para o computador pareado ou para a tela inicial). Saíram a migração (recuperação de respostas e backup importado no pareamento), o guia e o botão do Termux da tela inicial e dos Ajustes, o Termux:API e a bateria do Termux nos Ajustes, e os textos. No nativo, os pedidos e o reinício pelo Termux (`RUN_COMMAND`) respondem que é preciso ativar o modo do celular. "Voltar a usar só o computador" foi para Ajustes → Computador. O nome interno `'termux'` da escolha salva e o módulo `TermuxBridge` ficaram, só como nomes.
- **Não conferido no celular real**: a queda e o reinício. Se continuar caindo com o app aberto, a suspeita seguinte é o limite de processos filhos do Android 12+ (o mesmo que derruba o Termux), que só se tira pela opção de desenvolvedor ou por adb.

## 0.94.9 (versionCode 201): uso do Gemini certo, salas de 30 e um Chefe que não entope ninguém

Pedido do dono, depois de olhar o redesign feito pela equipe (8 bots, 1h20): o Palco (Gemini 4 Hydrogen, esforço alto) ficou com 6 pedidos na fila e os bots com Gemini demoram muito mais.

- **Medido** (turnos de 13/11, do início ao fim da resposta, sem a fila): Sonnet médio 12 s, GPT 6.1 Sol/Terra médio ~65 s, Opus médio 72 s, Gemini 4 Hydrogen alto 155 s (e 8,5 min de fila). O Hydrogen gerava dezenas de milhares de tokens de raciocínio por turno.
- **Uso do Antigravity** (`lib/agy-runner.cjs`): o `result.usage` do agy é o total acumulado da conversa (conferido com o agy real: 5, 10, 16 tokens de saída em três respostas de uma palavra) e o `input_tokens` deixa o cache de fora. Agora vai com `session: true` (o `turnTokens` do banco grava só a diferença por sessão, como no Codex), a entrada inclui o cache e o tamanho da conversa vem do último passo. No "anunciou e não fez", o total da segunda rodada já inclui a primeira: só as chamadas somam.
- **Histórico** (banco versão 23): as linhas antigas do agy viram por turno (linha maior ou igual à anterior do mesmo bot = mesma conversa, fica a diferença) e a entrada passa a incluir o cache. Na cópia do banco do PC, a saída do Hydrogen caiu de 2,4 mi para 1,1 mi de tokens e a do Argon de 745 mil para 232 mil. Bots que alternam sala e conversa privada podem ter alguma linha fora do lugar; o erro é bem menor que o de antes.
- **Salas** (`supervisor/rooms.mjs`): até 30 bots (`ROOM_BOTS_MAX`, o teto do app); a fila da sala passou de 12 para 40, para uma mensagem a todos caber. `team_create_room` aceita até 29 além do criador.
- **Chefe sem cobrança repetida** (`supervisor/team.mjs`, `BUSY_TASKS = 2`): `team_ask` e `team_post` recusam chamar um bot que já tem um pedido em andamento e outro na fila, dizendo para esperar a resposta e juntar as correções. Post sem @ não chama ninguém e passa.
- **Velocidade na escolha da IA**: `team_models` traz `secondsPerReply` por modelo e esforço (mediana das últimas 2 semanas neste aparelho, `db.turnSpeeds`), e as instruções do Chefe (PROMPT_VERSION 15) pedem os rápidos em esforço médio para quem trabalha em sala ou recebe correções.
- Testes: `tests/team-busy.test.mjs` (fila cheia, sala de 30, migração, velocidade) e o uso acumulado em `tests/agy-opencode.test.mjs`.

## 0.94.10 (versionCode 202): checklist do pedido e skills pelo Chefe

Pedido do dono, depois do redesign: a equipe não instalou as skills, ninguém abriu o Google Stitch (o histórico do navegador mostra só os próprios arquivos em localhost) e o visual saiu seguro, mas o Chefe disse que tudo foi coberto.

- **Causas**: (1) nenhum bot conseguia instalar ou ligar uma skill, e as que o dono tinha estavam em `~/.gemini/config/skills`, fora das pastas lidas; (2) o Chefe repassou o Stitch como "pode usar"; (3) o único revisor (Fluxo) olhava acessibilidade, não o pedido; (4) o resumo final não comparava item por item.
- **Checklist do pedido** (`team_checklist`, `team_check` em `supervisor/team.mjs`, guardado em `team.checklist.<chefe>` no metadata): o Chefe anota cada coisa pedida e marca feita ou não feita (com o motivo, obrigatório). O retorno automático da equipe lembra os itens abertos. Com todos marcados, a próxima resposta do Chefe à pessoa (no privado) termina com "O que você pediu", escrito pelo MyBots (`supervisor/queue.mjs`), uma vez só.
- **Skills** (`lib/agent-skills.cjs`): agora também lê `~/.gemini/config/skills` e `~/.gemini/skills`. `team_skills` lista as do computador e quem usa cada uma; `team_enable_skill` liga ou desliga num bot (sem aprovação, só as já instaladas); `team_install_skill` mostra à pessoa um cartão com o repositório (só abre no app) e, aprovado, o computador baixa o tarball do GitHub (sem git; até 40 MB), copia cada pasta com SKILL.md (até 10) para `~/.agents/skills` sem substituir uma que já existe, e nada roda na instalação (`pc/server.mjs` `agent_skill_install`, `supervisor/link.mjs` `installSkill`). Conferido com o repositório real `anthropics/skills` numa pasta temporária.
- **Instruções** (PROMPT_VERSION 16): itens pedidos vão aos bots como obrigatórios; ousadia (2 ou 3 direções para a pessoa escolher e revisão contra o pedido) só quando o pedido for criativo e ousado; todo bot com ferramentas avisa e pede o que falta quando não consegue usar o site, ferramenta ou skill pedida.
- Testes: `tests/chief-checklist-skills.test.mjs`.

## 0.94.11 (versionCode 203): digitar no Stitch, tela livre e checklist sincronizado

Achado no acompanhamento do redesign v2 (`reports/acompanhamento-redesign-v2.md`): o time Stitch não conseguia digitar no Stitch e o controle da tela ficou "com outro bot".

- **Digitar onde clica** (`browser_act` com `action: "type"`, `text` e `submit`): o Stitch desenha o campo dentro de um quadro de outro site, então `browser_read` não lista nada e `browser_type` (por id) não alcança. No PC (`pc/browser-worker.mjs`) o clique vai ao ponto e o texto entra pelo teclado no campo que ficou com o foco, achado em qualquer quadro (inclusive de outra origem, pelo Playwright) e dentro de shadow roots; recusa senha, código (`one-time-code`) e cartão. No celular (`BotBrowser.kt`) o mesmo para a página e shadow roots (quadros de outra origem não são alcançáveis pelo JS da página). Conferido com Chromium real: quadro de outra porta, contenteditable em shadow root, Enter, senha e cartão recusados (`tests/browser-type.test.mjs`).
- **Controle da tela** (`pc/server.mjs`): o primeiro bot a usar `desktop_*` ficava dono da tela até o fim do turno inteiro. Agora o controle fica livre depois de 1 minuto sem uso (`desktopIdleMs`), e a recusa diz o nome do bot e há quantos segundos ele usou a tela (`tests/desktop.test.mjs`).
- **Checklist sincronizado** (banco versão 24): `team.checklist.<chefe>` entrou nas configurações sincronizadas; o Chefe começou no celular e continuou no PC, onde a lista não existia.
- **Não feito**: `browser_read` ainda não lista os campos de quadros de outra origem (só o `type` por coordenada os alcança).

## 0.94.12 (versionCode 204): controle da tela desligado por padrão

Pedido do dono: os bots não devem controlar a tela, o mouse e o Chrome dele; cada um usa o próprio navegador. O Chefe tinha aberto o Chrome real pelo controle da tela (`desktop_launch`), e o time Stitch disputava o mouse.
- `desktop` passou a ser desligado por padrão (`supervisor/tools.mjs` `policy`, como o GitHub): sem ele as ferramentas `desktop_*` nem aparecem para o bot. Liga por bot em Perfil → Acesso → **Controlar a tela do computador** (`mobile/BotProfile.js`, `grants.set`).
- Gerar código, rodar comandos e mexer em arquivos não dependem disso e já rodam vários bots ao mesmo tempo; os navegadores próprios dos bots também.

## 0.94.13 (versionCode 205): Início em lista no celular, barra de abas e sem a tela Equipe

Pedido do dono: tirar a tela Equipe (repetia a Início); no celular, uma barra embaixo com Início, Canvas, Memória e Ajustes; o app abre na Início, com o Chefe fixado no topo como no PC, e só tocando nele abre a tela do Chefe (sessão nova na primeira vez depois de abrir o app, a mesma ao voltar sem fechar).

- **Navegação** (`mobile/state/chief-home.js` `destination(..., { chiefHome })`): no PC a Início continua sendo a conversa do Chefe ao lado da lista; no celular é a lista. Voltar na lista sai do app; numa conversa, volta para a lista.
- **Barra de abas** (`mobile/components/PhoneTabs.js`): Início, Canvas, Memória e Ajustes, fora das conversas e salas, como um bloco embaixo do conteúdo (não cobre a busca nem o campo do Canvas). Ícone novo `home` em `theme.js`. A Início ganha um ponto quando há decisões ou aprovações esperando.
- **Lista** (`mobile/screens/Home.js`, `tabs`): o Chefe fixado no topo; sem título "Equipe", sem os botões de Canvas e Memória no topo e sem Canvas e Ajustes no menu lateral (estão na barra).
- **PC**: "Equipe" saiu da barra lateral e do menu do bot (`DesktopShell.js`, `DesktopSide.js`).
- A sessão do Chefe já funcionava assim (`launchPast` em `screens/Chat.js`): na primeira visita depois de abrir o app, a tela vazia com o Chefe; voltando sem fechar o app, a mesma conversa.
- **Trava do supervisor** (`supervisor/index.mjs`): um `supervisor.lock` vazio ou quebrado (o processo morto entre criar o arquivo e escrever nele) fazia todo início falhar para sempre ("Não foi possível iniciar o supervisor"). Achado no emulador, que caiu no meio de um início. Agora uma trava assim com mais de 10 s é abandonada; uma mais nova ainda conta como outro início em andamento (`tests/supervisor-lock.test.mjs`). Pode ser uma das causas de o MyBots do celular não voltar depois de cair.
- Conferido no emulador Android (x86_64): abre na Início com o Chefe no topo e a barra embaixo; tocar no Chefe abre a tela inicial dele, sem a barra; voltar retorna à lista; Memória e Canvas abrem pela barra; o núcleo voltou sozinho depois da correção da trava. Testes novos em `tests/mobile-render.test.mjs` e `tests/mobile-store.test.mjs`.
- **Não conferido**: o grafo de fundo da tela do Chefe (o emulador não tem notas) e uma conversa real com IA no emulador (nenhuma IA conectada nele).

## 0.94.14 (versionCode 206): itens do acompanhamento do redesign

Corrigido o que o acompanhamento do redesign v2 anotou (`reports/acompanhamento-redesign-v2.md`).

- **Copiar** (`pc/browser-worker.mjs` `PAGE_HELPERS`, `withCopied`): em todo navegador de bot (o próprio, o compartilhado e o da janela Electron; nunca o Meu Chrome), `navigator.clipboard.writeText/write` e `execCommand('copy')` guardam o texto na página e respondem sucesso, sem tocar a área de transferência do computador. Depois de um clique ou de um `browser_read`, o texto vira `copiado-<hora>.html|txt` nos downloads do bot, com o começo na resposta (`copied`). O Stitch dizia "Failed to copy HTML".
- **Salvar como** (`showSaveFilePicker`): vira um download comum (o nome sugerido, o conteúdo escrito), que o MyBots já recebe. O ZIP do Stitch não chegava.
- **Arquivos locais** (`localFileUrl` em `supervisor/browser.mjs`, `allowedUrl` no worker): `browser_open` aceita um caminho absoluto ou `file://` de página, imagem, PDF ou texto; só no navegador do PC, só dentro da pasta pessoal, nunca nas pastas de senhas e chaves (`SENSITIVE`); o CSS e as imagens da página carregam junto. No celular a recusa explica.
- **Pergunta repetida** (`Decisions.ask` em `supervisor/shared-data.mjs`): com uma pergunta aberta, o bot manda `replaces` (o id, mesmo assunto: a antiga sai da tela e mostra "Substituída") ou `new_topic`; sem isso, a ferramenta explica e mostra as abertas. Comparar o texto não pegava as reformulações do Chefe. A escolha de IA dos bots novos conta como assunto próprio.
- **Conversa vazia entre bots** (`onlyWaiting` em `supervisor/rooms.mjs`): um post ou resposta curto, sem pergunta, que só confirma ou diz que espera, aparece na sala mas não acorda quem ele chama; entrega, erro ou tentativa no passado ("exportei", "deu erro", "está pronta") continuam acordando. Conferido contra as 766 mensagens de bots nas salas do PC: 26 seriam silenciadas, todas confirmações ou esperas.
- **Não resolvido**: as miniaturas em branco do Stitch no navegador dos bots. Quadros `blob:`, `data:`, `srcdoc` e `document.write` funcionam (testado); as suspeitas que sobram (service workers bloqueados, WebGL) pedem testar no Stitch logado.
- Testes: `tests/browser-type.test.mjs` (Chromium real: copiar dentro de quadro de outra origem, Salvar como, arquivo local com CSS), `tests/team-busy.test.mjs`, `tests/shared-data.test.mjs`.

## 0.94.15 (versionCode 207): Canvas e grafo da Memória fechando o app no celular

- **Causa**: no Android, o react-native-svg pinta cada `<Svg>` num bitmap do tamanho da view em pixels reais (dp × densidade) e refaz o bitmap a cada redesenho (`SvgView.drawOutput`). O grafo da Memória rasterizava o mapa todo em até 4096 dp (×2,75 no celular: ~11 000 px de lado, centenas de MB) e o SVG das linhas do Canvas cobria todos os cartões +400 dp. O Android recusa bitmaps acima de ~100 MB ("trying to draw too large bitmap") e o app fecha; quando cabia, arrastar um nó refazia o bitmap gigante a cada quadro (1 fps).
- **Correção** (`mobile/state/svg-budget.js`): no celular, o grafo e as linhas do Canvas desenham só a área visível com meia tela de folga, redesenhada quando a vista sai dela ou o zoom muda meio passo, numa resolução limitada a ~3,5 MP e 4096 px de lado. Arrastando um nó, só a tela (e os pontos e títulos fora dela ficam de fora). No computador nada muda.
- Teste: `tests/svg-budget.test.mjs`.
- **Não conferido em aparelho com muitos dados**: o Termux do emulador está quebrado desde 08/11 (o supervisor não sobe) e o pareamento pede o QR pela câmera, então não deu para carregar centenas de notas no emulador. Conferir no celular real: abrir o Canvas, tocar e arrastar no grafo.

## 0.94.16 (versionCode 208): fim do Tailscale e das opções de conexão antigas

Pedido do dono: tirar dos Ajustes as opções antigas (Tailscale, "mesmo Wi-Fi"). Escolha dele: o Tailscale sai de vez; o atalho direto na mesma rede continua, invisível, e fora de casa vale o relé.

- **Tailscale**: saiu `tailscaleAddress` (`supervisor/discovery.mjs`), a faixa 100.64.0.0/10 deixou de contar como rede privada (`pathOf` diz `internet`), o PC não anuncia mais endereços dessa faixa (`addresses()` em `pc/server.mjs`), o campo `tailscale` saiu do `ready`, do `desktop.status` e do `computer` do supervisor, e o painel "Instalar Tailscale" (`RemoteAccess`) saiu do app e da janela do PC. `MYBOTS_PC_ADVERTISE` continua como endereço extra genérico.
- **Textos**: as telas de conexão dizem só "Conectado" (sem "pela rede local"/"pelo Tailscale"); os avisos de fora de alcance falam de estar ligado e com internet.
- **Escolha de modo antiga**: o chip "No celular" da Início não abre mais o `ModeSheet` ("Celular + computador", o modo HTTP antigo); a tela "Não consegui conectar" troca "Trocar modo de conexão" por "Conectar de outro jeito" (a tela de boas-vindas: QR do computador ou este celular).
- **Fica para a remoção do Termux** (próxima entrega): o modo HTTP antigo (`mode === 'computer'`, `api()`), ainda alcançável por link `mybots://` com token.

## 0.94.17 (versionCode 209): fim do Termux e do modo HTTP antigo

Pedido do dono: "não é pra usar termux em nenhum lugar, exclui tudo disso". Combinado: quem ainda estava no Termux real passa sozinho para o Linux do app, sem levar os dados do Termux (o que está no computador volta pela sincronização).

- **Nativo**: saíram a chamada `RUN_COMMAND` do Termux, o `TermuxResultReceiver`, a permissão `com.termux.permission.RUN_COMMAND` e as consultas aos pacotes `com.termux`/`com.termux.api` (manifest e `plugins/withMyBotsNative.cjs`), `termuxApiStatus`, os alvos `termux*` de `openPowerSettings`, a exclusão do Termux ao abrir arquivos e no ouvinte de notificações. `deviceInfo` lia a versão do Termux e dava erro sem ele (Backup e diagnóstico). O módulo virou `MyBotsNative` (`MyBotsNativeModule.kt`, pasta `mobile/modules/mybots-native`); o **pacote Kotlin continua `expo.modules.termuxbridge`**: o ouvinte de notificações, o serviço de acessibilidade e o widget são registrados no Android por esse nome, e trocar faria o Android esquecer as permissões e tirar o widget da tela.
- **Caminho local antigo** (o app chamando o Codex direto, de antes do supervisor): saíram `mobile/phone.js`, `backup.js`, `native-data.js`, as operações nativas `status/models/reply/recover/backup*/environment` e os scripts `mybots-termux.sh`/`mybots-maintenance.sh`. Não eram mais usados.
- **Supervisor**: os comandos do celular viraram `sms-list`, `contact-list`, `call-log`, `location`, `battery-status`, `notification` (`DeviceApi.kt` e `supervisor/device.mjs`), sem `runTermuxApi`; sem o app, `Device` diz que só funciona no celular. A permissão `termux` virou `shell` ("Comandos no celular"); listas salvas com `termux` são lidas como `shell` (teste em `tests/free.test.mjs`). `tools.termux` dos executores virou `tools.phoneShell`, com a orientação falando do Linux do app (Alpine, `apk`). Os wrappers de Claude/agy/opencode só procuram o programa no PATH (saiu o `proot-distro`).
- **Pareamento**: `mybots-pair.sh` não instala Node pelo `pkg` nem roda os testes no aparelho (Linux e pacote vêm testados no APK); marca a versão com `ready`, e `mybots-restart.sh` aceita `ready` ou o antigo `tests-passed`.
- **App**: o backend `'termux'` virou `'embedded'` (o valor antigo salvo é convertido ao abrir). `termux.js` → `native.js`. O modo HTTP antigo (`mode === 'computer'`, `api()`, link `mybots://` com token) saiu junto com o servidor da raiz (`server.mjs`, `public/`, `lib/store.mjs`); os testes que ainda valiam (`lib/codex.mjs`, modelos, `mobile/local.js`) foram para `tests/codex-models.test.mjs`. `npm start` roda o nó do PC.
- **Emulador**: `install.sh` gera o APK x86_64 **depurável** (`-PmybotsEmulator=true`) para o `adb run-as` ler o Linux do app; `wait-supervisor.sh` lê o endpoint em `files/runtime/home/.mybots`; `runtime-shell.sh` roda um script dentro do PRoot do app (substitui `termux-run.sh`/`termux-shell.sh`); `seed-long.mjs` usa esse caminho. `publish-release.sh` recusa APK depurável.
- **Docs**: README, `celular.md` (saiu a seção "Termux (avançado)", que nem existia mais no app), `computador.md`, `desenvolvimento.md`, `windows.md`, `scripts/runtime/README.md`, `scripts/emulator/README.md`. Os PLANO-*, `ambiente.md`, `seguranca.md`, `assinatura.md` e este progresso ficam como registro histórico.
- **Conferido no emulador** (APK depurável do `install.sh`): o emulador estava no Termux antigo (`backend: "termux"`) e passou sozinho para o Linux do app (supervisor na porta 3229, `wait-supervisor.sh` e `rpc.mjs` pelo novo caminho). Com 319 notas (um centro com 45 filhas, como o "Redesign MyBots") o grafo abre, aguenta zoom alto e toque sem fechar, e arrastar o centro deu 234 quadros em 4 s (~58 fps, 99% abaixo de 16 ms) — confirma a correção da 0.94.15. O Canvas com notas a milhares de pontos de distância abre sem fechar. Ajuste: o backend convertido agora fica salvo (`saved.backend`), antes a cópia do app regravava `termux`.
- **Pendente**: mover o Canvas no emulador ainda trava (48% dos quadros acima de 16 ms): o fundo pontilhado é um `<Svg>` do tamanho da tela redesenhado a cada quadro. Não é o problema de fechar.
- Testes: 559, 558 passaram, 0 falhas.

## 0.94.18 (versionCode 210): a janela de terminal que ainda piscava no Windows

Pedido do dono: "no windows continua aparecendo o cmd piscando (agora menos, mas ainda)". Reproduzido na VM do Windows 11 (`scripts/windows-vm.sh`), com o MyBots 0.94.17 e as quatro IAs instaladas como numa máquina de verdade (Node e Codex/opencode por npm, Claude e Antigravity pelos instaladores oficiais; o Claude fica em `.local\bin`, fora do PATH).

- **Vigia** (`scripts/windows-watch.ps1`, resumo em `scripts/windows-watch-resumo.sh`): roda dentro do Windows sem administrador. Anota cada processo novo com a cadeia de pais e, a cada 30 ms, qualquer janela de console **visível** (`ConsoleWindowClass`, `CASCADIA_HOSTING_WINDOW_CLASS` do Windows Terminal e `PseudoConsoleWindow`). Nesta VM o terminal padrão é o Windows Terminal, então a janela que pisca é uma janela dele.
- **Com o MyBots ocioso e sem IAs**: nenhuma janela (só o `powershell ... StartTime` do `supervisor/process.mjs`, que nasce escondido). **Com as IAs**: a checagem de status do MyBots roda `agy models`, e o `agy` lança sozinho `agy.exe --bg-updater`, que roda `agy.exe --version` sem console herdado: o Windows abre uma janela nova (às 22:54:31, uma janela "Terminal"). O log do próprio agy confirma ("Spawned background update process", e "Last check was less than 15 minutes ago, skipping update" nas outras vezes): **a cada 15 minutos de uso o `agy` dispara esse atualizador**, e é isso que dava o "agora menos, mas ainda aparece".
- **Prova isolada**: `agy models` escondido (como o MyBots roda), apagando `last_check.timestamp` para forçar a checagem. Atualização automática ligada: atualizador disparado e uma janela de console visível (`...\agy\bin\agy.exe`). Com `AGY_CLI_DISABLE_AUTO_UPDATE=1`: disparou igual e a janela apareceu. Com `AGY_CLI_DISABLE_AUTO_UPDATE=true`: nenhum atualizador, nenhum processo novo, nenhuma janela. **Só o valor exato `true` vale.**
- **Correção** (`lib/cli-bin.cjs`, `agyEnvironment`): toda chamada ao `agy` no Windows (status, modelos, uso, MCP, a resposta do bot e `--version`) leva `AGY_CLI_DISABLE_AUTO_UPDATE=true`, junto do resto do ambiente; `agy update` (botão de atualizar em Ajustes → IAs e contas) fica de fora, para continuar funcionando. Fora do Windows nada muda. Testes em `tests/cli-bin.test.mjs`.
- **VM**: reinstalou sozinha ao ligá-la (o instalador autônomo ficou plugado e o firmware bootou por ele), apagando o Windows anterior. `scripts/windows-vm.sh` passou a ser o único jeito de ligá-la: recusa ligar se não estiver marcada como instalada, tira o DVD, fixa o boot só pelo disco e tem `snapshot`/`restore` (snapshot `limpa` = Windows novo, sem MyBots). O desligamento pelo botão de energia e pelo `shutdown` não funcionou nesta VM; reiniciar por dentro do Windows sim.
- **Conferido na VM com o instalador real da 0.94.18** (gerado pela CI sem publicar): com a marca da última checagem do agy apagada, o MyBots chamou `agy models` 3 vezes em 9 minutos (duas na abertura e uma periódica) e **não houve nenhum atualizador do agy, nenhum processo extra nem janela de console visível**. Antes (0.94.17) o mesmo estado dava uma janela às 22:54:31 e outra às 23:04:47. Fora o agy, nenhuma outra IA (Codex, Claude, opencode) abriu janela nesse período. Não observei mais que ~10 minutos nem usei uma IA logada rodando tarefa: se ainda piscar na sua máquina, o vigia (`scripts/windows-watch.ps1`) diz quem foi.
- **Teste do Canvas que falhava sozinho** (`tests/canvas-window.test.mjs`, "página isolada"): não era vazamento, era o teste. Ele contava o evento `request` do Playwright como "pedido saiu", mas esse evento dispara também para pedidos que o CSP bloqueia (~1 em 5 rodadas) e **não dispara** para pedidos que de fato chegam ao servidor (0 eventos em 10 de 10 com o CSP afrouxado). Medido: em 60 tentativas com o iframe do Canvas (`srcDoc` + `sandbox`, CSP por `<meta>`), 0 pedidos chegaram a um servidor, com e sem o atributo `csp` do iframe. O teste agora usa um servidor local de verdade como "mundo de fora" e exige zero pedidos nele; com o CSP afrouxado de propósito ele falha, e com o normal passa (4 de 4 rodadas, suíte completa limpa).

## 0.94.19 (versionCode 211): cada IA como no próprio terminal, skills padrão de fábrica e criação direta de bots

- **Antigravity (`lib/agy-runner.cjs`)**:
  - Pool de servidores `agy serve --port 0 --random-token --quiet` persistentes por bot (`SERVERS`), reaproveitando o sidecar Go já aquecido e o servidor MCP `mybots` entre mensagens em vez de abrir `agy chat` frio a cada turno.
  - Ferramentas nativas de arquivo e bash desligadas quando `tools.computer` e `tools.phoneShell` estão desligados (`nativeOff`), com `user_decide`, `search_web`, `read_url_content`, `generate_image` e subagentes nativos mapeados nos passos ao vivo da conversa. Imagens geradas pelo `generate_image` em `~/.gemini/antigravity/brain/<sessionId>/` são enviadas automaticamente por `file_send`.
  - Anexos vão por `--attachment` na CLI.
- **Claude (`lib/claude-runner.cjs`)**:
  - Prompt de sistema separado da mensagem da pessoa com `--append-system-prompt`, sem reenviar instruções base em toda retomada (`--resume`), e `--effort` repassado diretamente à CLI.
  - `WebSearch`, `WebFetch` e `Task`/`Agent` liberados com passos ao vivo, e `AskUserQuestion` redirecionado para `user_decide`.
- **Codex (`lib/codex-server.cjs`, `lib/codex-runner.cjs`)**:
  - `web_search: 'live'`, `personality: 'pragmatic'` e `features: { multi_agent: true, js_repl: Boolean(tools.computer || tools.phoneShell) }` nos turnos do `app-server`, com eventos de busca, geração de imagem e subagentes no andamento ao vivo.
- **Skills padrão de documentos embutidas (`skills/`, `lib/agent-skills.cjs`, `pc/server.mjs`, `supervisor/tools.mjs`)**:
  - As 4 skills padrão MIT (`pdf`, `docx`, `xlsx`, `powerpoint`) vão na pasta `skills/` do app e vêm ativas de fábrica em todo bot com terminal no computador (`defaultSkills()`), sem precisar ligar manualmente.
  - As pastas pessoais de skills do usuário (`~/.claude/skills`, `~/.agents/skills`, `~/.gemini/antigravity/skills`, etc.) ficam ocultadas no sandbox (`--tmpfs`) e fora da ativação padrão, para que nenhuma IA puxe skills pessoais de design ou de outros projetos por engano.
  - Progressive disclosure estrito: os bots recebem só o catálogo curto (nome + descrição + caminho do `SKILL.md`) e só abrem o `SKILL.md` sob demanda quando a tarefa realmente pede aquele formato.
- **Criação direta de bots pelo Chefe (`supervisor/team.mjs`, `mobile/local.js`, `supervisor/mcp/catalog.mjs`)**:
  - `team_create_bot` cria os bots diretamente sem obrigar `team_choose_models` antes.
  - Modelo padrão econômico (`medium`) por IA em `DEFAULT_TEAM_MODELS`: Claude `haiku` (`Claude Haiku 5.5`), Codex `gpt-6-luna` (`GPT-6-Luna`) e Antigravity `gemini-4-hydrogen` (`Gemini 4 Hydrogen`), escolhendo `agy` ou `codex` automaticamente para bots de imagem e distribuindo entre as IAs conectadas.
- **Outros itens do plano**: `user.decide`/`user.decisions` em `OWN_TOOLS`; `browser_read` com `maxChars = 6000` e coordenadas arredondadas; `PROMPT_VERSION = 17`; empurrão da próxima mensagem na mesma sessão de sala (`followup`).

## 15/11/2026 — 0.94.20 (versionCode 212)

O runner do Antigravity migra a configuração da 0.94.19 antes de listar servidores e marca as ferramentas do catálogo como `eager` por nome. A configuração isolada do Linux usa o mesmo mapa. No Windows, o runner configura o executável do MCP diretamente.

Validação e publicação nesta sessão com rede e sockets disponíveis:

- Backup da configuração real em `~/.gemini/config/mcp_config.json.v212-1794727131057.bak`; migração feita por `ensureMcp` do runner corrigido. Os servidores `21st-magic`, `blender`, `rea` e `shadcn` foram preservados. `agy 1.3.2 mcp list` reconhece `mybots-tools`; são 103 ferramentas configuradas por nome, não 103 permissões para todo bot.
- O turno real pelo supervisor do MyBots, com banco de validação separado e isolamento Linux do PC, revelou também um erro HTTP 400 do Gemini: `rows` de `canvas_add` e `canvas_update` não declarava `items`. O catálogo agora declara linhas e células (listas ou objetos, com texto/número/booleano/nulo) e há regressão para arrays sem itens.
- Com a correção final, o Chefe de validação recebeu 86 ferramentas permitidas (um bot comum recebeu 70). Sessão real `998a5f2c-4e7f-4643-851d-56b16e822b01`, modelo `gemini-4-hydrogen-medium`: chamada direta `mcp_mybots-tools_team_status`, sem ler schema e sem “Skipping invalid MCP server config”; resultado `SUCCESS`, tarefa `done`, resposta com o estado real do banco de validação (um bot, uma tarefa em execução, nenhuma pendência/rotina). Nenhuma conta ou bot pessoal foi alterado.
- A primeira execução de `npm test` teve 563 testes: 558 passaram, 2 falharam, 2 cancelados por timeout e 1 pulado. Corrigidos o leitor Android que ainda usava 20000 caracteres/coordenadas sem arredondamento (agora acompanha o leitor compartilhado), a expectativa do teste Claude que não aceitava WebSearch/WebFetch e os testes de CAPTCHA que dependiam de sites externos. O teste de Chrome compartilhado continua apresentando timeout/erro de objeto descartado do Playwright; as tentativas de estabilizá-lo foram revertidas para não ampliar o escopo da release.
- Testes focados do runner, changelog e Canvas: 24/24 passaram. Segunda execução de `npm test`: 564 testes, 560 passaram, 2 falharam, 1 cancelado e 1 pulado. As falhas remanescentes são dos testes de janela desktop e Chrome compartilhado (timeout/objeto Playwright descartado); o cancelamento é do teste de navegadores de contas. As tentativas no teste de Chrome foram revertidas. A suíte completa não ficou verde; não atribuir esses resultados ao teste real do agy, que passou.
- APK ARM64 gerado com `scripts/build-apk.sh --offline` (`BUILD SUCCESSFUL`), `versionName=0.94.20`, `versionCode=212`, apenas `arm64-v8a`. `apksigner verify` confirmou o certificado de atualização `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256: `ecd121a5129d4688ee0880cb707f799ce4972efadc79ed34e999395109641d4f`. Artefatos em `dist/apk/mybots-v212.apk` e `.apk.sha256`.
- Repetições isoladas: os 20 testes de `browser-tools`, `claude-real` e `browser-control` passaram. Os 12 testes de `desktop-window` e `shared-browser`, com `--test-concurrency=1`, passaram (inclusive os três que falharam/cancelaram na suíte concorrente). Mantida a distinção: as execuções completas tiveram falhas, as repetições isoladas ficaram verdes.
- Emulador: APK x86_64 depurável de teste instalado separadamente pelo script oficial, versão 0.94.20/212 conferida no Android; supervisor respondeu a `state.get`, `supervisorConnected=true`, e a tela de novidades exibiu 0.94.20. O APK normal ARM64 já estava copiado em `dist/apk` antes desse build e não foi substituído.
- PWA publicada com `scripts/publish-pwa.sh` na VM. Página pública `https://mybots-rele.duckdns.org/` e bundle `/_expo/static/js/web/index-537f5e317c4d6e79e29948d413f9528e.js` retornaram HTTP 200; bundle contém 0.94.20 (2.475.415 bytes, SHA-256 `07301f03459c02016de96d4868422cec72255dc6a5546a4185af68deec718a22`).
- CI disparada para `linux,windows,mac`, `publish=true`, `release=pc-latest`: execução `43689816088`, commit `62c60441bb28e55f2e2c86cf9a4fdd18a580f11a` (a correção). Execução concluída com `success` (interface, Linux, Windows, macOS e publicação). A etapa opcional de testes da CI não foi solicitada e ficou pulada; os testes foram executados localmente.
- Canal PC `https://github.com/AugustodoBRT/Mybots/releases/tag/pc-latest`: publicados AppImage e .deb Linux, .exe Windows e .dmg macOS arm64/x64, todos 0.94.20; três blockmaps, oito arquivos `.sha256` e `latest-linux.yml`, `latest.yml`, `latest-mac.yml`. Conferidas as oito somas publicadas contra os digests SHA-256 calculados pelo GitHub para os próprios assets; os três manifestos têm versão 0.94.20, nomes/tamanhos correspondentes e SHA-512 de 64 bytes. Também conferido o digest dos arquivos de soma e dos manifestos baixados. Não foi necessário baixar os cinco instaladores inteiros; não houve teste de instalação Windows/macOS nesta entrega. No Linux oficial, usar “Atualizar e reiniciar”.

- APK publicado pelo script oficial `scripts/publish-release.sh 212 ...`: release pública (não draft) `https://github.com/AugustodoBRT/Mybots/releases/tag/v212`, tag no commit `62c60441bb28e55f2e2c86cf9a4fdd18a580f11a`. Três assets conferidos: APK de 61.244.367 bytes com SHA-256 `ecd121a5129d4688ee0880cb707f799ce4972efadc79ed34e999395109641d4f`; arquivo `.sha256` público baixado e idêntico ao local; fontes GPL de 139.263.377 bytes com SHA-256 `b2f4a77e215304f224efc703bb75c7be48839e645b9bca823e9bde8e6a8b04d4`, igual ao pacote local. O digest do APK publicado pelo GitHub também confere com o APK local validado por `apksigner`.
- Três entregas verificadas: APK v212, instaladores `pc-latest` pela CI `https://github.com/AugustodoBRT/Mybots/actions/runs/43689816088` e PWA pública. Arquivos alheios da pasta (logos, personagens, output, reports e research_notes) ficaram preservados e fora dos commits. Este registro final é um commit documental posterior ao commit usado na compilação/CI; não exige republicação.

## 16/11/2026 — 0.94.21 (versionCode 213): recuperação da conexão local do celular

Relato: somente o celular, PC desligado, repetindo “O MyBots deste celular parou. Reiniciando…” e “Iniciando MyBots neste celular…”, aproximadamente a cada dez segundos. A causa original no aparelho físico não foi reproduzida; a inspeção encontrou falhas concretas no caminho de recuperação que podem alimentar o ciclo.

- `mobile/local-supervisor.js` e `mobile/App.js`: reconectar/autenticar separado de carregar `state.get`. Uma falha de RPC depois da autenticação não dispara mais o pareamento/inicialização nativa. Após falha no socket, um `/health` autenticado local confirma se o supervisor está vivo antes de inicializar o Linux. Tentativas simultâneas compartilham a mesma recuperação; inicializações que falham têm espera crescente até 60 s. A tela preserva o estado conhecido e diz “a conexão caiu”, sem afirmar que o processo morreu só pelo fechamento do socket.
- `mobile/supervisor-client.js`: fechar uma conexão pendente libera a tentativa imediatamente. Respostas de autenticação, erros e fechamentos de sockets antigos não autenticam nem derrubam a conexão nova. Erros encerram o socket com falha; pedidos pendentes são rejeitados ao fechar intencionalmente.
- `supervisor/index.mjs`: `state.get` aguarda no máximo 1 s por verificação de IAs e devolve o estado local disponível; a checagem continua em segundo plano e avisa pelo evento quando termina. Verificações malsucedidas também respeitam o intervalo de cache. Falta de rede/login ou uma CLI lenta não deve bloquear a leitura do estado local nem levar o app a inicializar Linux outra vez.
- Diagnóstico Android: registra início e saída/código do ambiente PRoot usado pelo supervisor e inclui esses dados e o estado do serviço em “Ver diagnóstico do aparelho”, sem registrar tokens.
- Testes focados: 29 passaram, incluindo seis regressões de recuperação, supervisor real, reconexão após encerramento, changelog e mudanças. `npm test -- --test-concurrency=2`: 569 testes, 565 passaram, 1 falha, 2 cancelados por timeout e 1 pulado; os três problemas são em testes Electron/Chrome, repetidos isoladamente abaixo. A última regressão de health foi adicionada após a suíte completa e passou no conjunto focado.
- APK ARM64 gerado com `scripts/build-apk.sh --offline`; versão 0.94.21/213, apenas arm64-v8a, certificado de atualização `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256: `f952a1671e2dc7bf8eb7e52ef77f1c1297a2df5afb5e76c772fea224e4ef091f`.
- Aceite pendente no celular físico: não alegar resolução confirmada no POCO nem funcionamento por 24 horas. O teste do emulador e a publicação são registrados abaixo após conclusão.
- Emulador com APK x86_64 depurável 0.94.21/213: encerrado o PID do supervisor com SIGKILL três vezes, sem iniciar o processo manualmente. O app/serviço recuperou em 23, 23 e 24 s. Depois da terceira recuperação, 60 s de consultas a cada 5 s sem novo fechamento de socket nem troca de instância (`kills=3`, `recovered=3`). A conexão auxiliar fez tentativas recusadas enquanto o processo estava parado; essas recusas não são quedas adicionais de uma conexão autenticada. O System UI do emulador mostrou um ANR sob carga de compilação/testes; depois de dispensá-lo, a tela de novidades 0.94.21 foi conferida. Não foi um ANR reportado do processo do MyBots.
- Repetição isolada de `electron-browser`, `mine-chrome` e `shared-browser` com concorrência 1: 15/15 passaram, inclusive os três casos que falharam/cancelaram na execução completa.
- Suspensão no emulador: tela apagada, bateria simulada desconectada e `cmd deviceidle force-idle`; modo profundo confirmado `IDLE`. Após 67 s e retorno ao app, o `instanceId` era o mesmo e `state.get` respondeu com `supervisorConnected=true`. Teste curto, não prova 24 h nem as restrições específicas do HyperOS.
- PWA publicada na VM: página e bundle `/_expo/static/js/web/index-902deeacfb6dad51e60865218f9023d6.js` retornaram HTTP 200; conteúdo 0.94.21, 2.477.297 bytes, SHA-256 `14df4a920abf1fce44bae80a440055946092a7be993d76bb736b3aff0d801d64`.
- PC: CI `https://github.com/AugustodoBRT/Mybots/actions/runs/43808187224`, commit `cc56e55adb5e2f9ba8266727aa7e55cca6f9b800`, `linux,windows,mac`, `publish=true`, `release=pc-latest`, concluída com `success`. Cinco instaladores 0.94.21 publicados (AppImage, .deb, .exe e .dmg arm64/x64), três blockmaps, oito `.sha256` e três `latest*.yml`. Conferidas somas publicadas contra os digests calculados pelo GitHub e integridade dos pequenos arquivos baixados; manifestos conferidos por versão, referências, tamanhos e presença de SHA-512. Não foram baixados/instalados os cinco binários para esta conferência. Testes opcionais da CI ficaram pulados; testes locais descritos acima.
- Android publicado pelo script oficial na release pública `https://github.com/AugustodoBRT/Mybots/releases/tag/v213`, sem draft: APK de 61.249.639 bytes, `.sha256` público baixado idêntico ao local, fontes GPL de 139.263.377 bytes. Digest do APK calculado pelo GitHub confere com o SHA-256 local e assinatura validada acima. Fontes GPL com digest `b2f4a77e215304f224efc703bb75c7be48839e645b9bca823e9bde8e6a8b04d4`, o pacote já existente e inalterado.
- Código entregue em `cc56e55adb5e2f9ba8266727aa7e55cca6f9b800`; plano atualizado separadamente em `6edf1fd`. Este registro posterior é documental e não exige recompilar ou republicar. Arquivos alheios do workspace preservados. A validação do ciclo originalmente relatado no aparelho físico permanece pendente após a instalação da 0.94.21.

## 16/11/2026 — 0.94.22 (versionCode 214): diagnóstico do celular sem supervisor

O dono confirmou que a 0.94.21 não resolveu as desconexões no aparelho e que o botão de diagnóstico só mostrava “O supervisor está desconectado. Tente conectar novamente”. Sem acesso USB disponível, esta entrega corrige a coleta de evidência no próprio app; não representa resolução confirmada da queda original.

- `mobile/diagnostics.js` e Ajustes: dados nativos publicados na tela imediatamente, sem RPC quando desconectado. Relatório complementar do supervisor tem espera máxima de 3 s e falhas não substituem o relatório local. Texto comprido tem rolagem própria, mantendo “Copiar informações” acessível. Remoção de credenciais e caracteres de controle antes de exibir/copiar.
- `EmbeddedRuntime.kt`: horários legíveis, arquitetura, espaço disponível, saídas do app registradas pelo Android, últimas falhas nativas, stderr recente do PRoot e cauda limitada de `supervisor.log`/preparação do ambiente. O stderr continua sendo recolhido depois da confirmação inicial, com tamanho e frequência de persistência limitados; erro ao fechar o pipe não fica sem tratamento na thread leitora. O token local exato e credenciais reconhecíveis são removidos. Bytes nulos de logs antigos são retirados para não truncar a string na ponte Android.
- Falha ao criar o supervisor passa a conservar o erro/stack sanitizado no log privado, em vez de só uma mensagem genérica. `diagnostics.js` foi incluído nas listas explícitas do pacote do supervisor e do desktop. O supervisor do diretório realmente montado por `stage-desktop.mjs` iniciou e encerrou usando dados temporários, com os imports resolvidos.
- `npm test -- --test-concurrency=2`: 574 testes, 572 passaram, uma falha em “Meu Chrome shared worker” e um pulado. Repetição isolada de `tests/mine-chrome.test.mjs`: 3/3 passaram. Conjunto focado de diagnóstico/configurações/recuperação/supervisor/changelog: 29 passaram; regressão posterior de bytes nulos passou no conjunto de diagnóstico/configurações, 10/10. Testes de diagnóstico/configurações/pacote: 12/12, incluindo inicialização do pacote real.
- Emulador com 0.94.22: substituído temporariamente o módulo instalado por uma falha de inicialização identificável (`MYBOTS_OFFLINE_DIAGNOSTIC_FIXTURE`), supervisor encerrado e mantido fora do ar. Pela própria tela de Ajustes → Backup e diagnóstico, o relatório abriu com 7.003 caracteres acessíveis à UI, incluiu o erro real do teste e a indicação de desconexão, ocultou a credencial fictícia e manteve “Copiar informações” visível e acionável. A primeira verificação revelou bytes nulos do log antigo truncando a string; a limpeza foi corrigida e o teste repetido com sucesso. Os módulos modificados no emulador foram restaurados, e o supervisor voltou a responder. Não foi alterado banco/credencial do celular físico.

- APK ARM64 gerado com `scripts/build-apk.sh --offline` (`BUILD SUCCESSFUL`), versão 0.94.22/214, somente arm64-v8a, sem `debuggable`. Certificado de atualização conferido com `apksigner`: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256: `d57c765448fa0052d8a776ae7c515c6096cfcd1451fd00cb93ae79ec03b6315e`; 61.256.391 bytes, nos nomes esperados em `dist/apk`.
- PWA publicada pelo script oficial na VM: página pública `https://mybots-rele.duckdns.org/` e bundle `/_expo/static/js/web/index-b54bc2239d8f282619f02b9e79de0c5f.js` retornaram HTTP 200; conteúdo 0.94.22, 2,478,912 bytes, SHA-256 `89200fa25b8d8168973bda201184362a0d2095f6ca5138ce6377eebdb8c451f0`.
- PC: CI `https://github.com/AugustodoBRT/Mybots/actions/runs/43811211593`, commit `a1bd8409746545cda01270a7c97882e92c07ee9e`, solicitada para `linux,windows,mac`, `publish=true`, `release=pc-latest`, concluída com `success` em todos os sistemas e publicação. Cinco instaladores 0.94.22, três blockmaps, oito somas e três manifestos publicados. Arquivos de soma e `latest*.yml` baixados: seus digests conferem com o GitHub, as somas referenciam os digests dos assets, e os manifestos têm versão 0.94.22, nomes/tamanhos correspondentes e SHA-512 de 64 bytes. Não foram baixados/instalados os cinco binários completos. Testes opcionais da CI pulados; testes locais registrados acima.
- Android publicado pelo script oficial: `https://github.com/AugustodoBRT/Mybots/releases/tag/v214`, público, sem draft. Tag aponta a `a1bd8409746545cda01270a7c97882e92c07ee9e`. Os três assets foram conferidos: APK com digest GitHub igual ao SHA-256 local acima, checksum público baixado idêntico ao local, fontes GPL de 139.263.377 bytes com digest `b2f4a77e215304f224efc703bb75c7be48839e645b9bca823e9bde8e6a8b04d4` igual ao pacote local inalterado.
- Três entregas verificadas (APK, PC e PWA), código em `a1bd8409746545cda01270a7c97882e92c07ee9e`. Registro documental posterior não exige republicação. Arquivos alheios preservados. O dono informou que a tela inicial não mostra “Logs” e que “Tentar” não tem efeito; a rota testada nesta entrega é Ajustes → Backup e diagnóstico → Ver diagnóstico do aparelho → Copiar informações. A causa da queda no celular físico continua pendente do relatório; não houve confirmação de resolução nem de operação por 24 horas. O plano de paridade/tokens das IAs permanece após essa prioridade.

## 16/11/2026 — 0.94.23 (versionCode 215): correção da queda no celular com PC desligado (discovery Android 16)

O relatório coletado pela 0.94.22 no Xiaomi 25053PC47G (Android 16, SDK 36, HyperOS OS3.0.303.0.WOLMIXM) revelou a causa exata no `Log do supervisor:`: ~9 s após iniciar (às 02:44:25, com `/device/wake` respondendo OK às 02:44:27 e queda às 02:44:34), `Link.connect()` não alcançava o computador desligado e entrava em `await search()`, chamando `discover()` → `broadcastTargets()` → `os.networkInterfaces()`. No Android 16 o SELinux bloqueia `uv_interface_addresses()` via Netlink com `errno 13` (`SystemError [ERR_SYSTEM_ERROR]`), lançando antes de qualquer `try/catch` e derrubando o Node do supervisor a cada tentativa.

- `supervisor/discovery.mjs`: `broadcastTargets()` agora captura erros de `networkInterfaces()` e faz fallback para `['255.255.255.255']` (também tratando `interfaces` nulo); `discover()` protege criação, `bind` e `send` do socket UDP contra exceções síncronas e sinal já abortado.
- `supervisor/link.mjs`: `Link.connect()` envolve `search()` e o fluxo principal em `try/catch` (seguindo para `retry()` sem derrubar o processo); `start()`, `retry()` e `kick()` protegem chamadas assíncronas; `Link.open()` deixa de usar executor `async` em `new Promise`, mantendo listener de erro durante `ws.terminate()`.
- `tests/link.test.mjs`: nova regressão para `broadcastTargets()` com erro `ERR_SYSTEM_ERROR` (`errno 13`), `discover()` abortado e `Link.connect()` com falha na descoberta mantendo o supervisor vivo em `offline` com agendamento de `retry()`.
- Testes: `npm test -- --test-concurrency=2` teve 577 testes, 574 passaram, 0 falhas, 2 cancelados por timeout sob concorrência (`tests/mine-chrome.test.mjs` e `tests/shared-browser.test.mjs`) e 1 pulado; repetição isolada (`--test-concurrency=1`) de `tests/mine-chrome.test.mjs`, `tests/shared-browser.test.mjs`, `tests/changelog.test.mjs` e `tests/link.test.mjs`: 30/30 passaram.
- APK ARM64 gerado com `scripts/build-apk.sh --offline` (`BUILD SUCCESSFUL`), versão 0.94.23/215, somente `arm64-v8a`, sem `debuggable`. Certificado de atualização conferido com `apksigner`: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256: `3f27602a10d53a40546ee494642f6ef702a290ff0b8eb1a8a7b132e9301e919e`; 61.257.103 bytes em `dist/apk/mybots-v215.apk` e `.apk.sha256`.
- PWA publicada pelo script oficial (`scripts/publish-pwa.sh`) na VM: página pública `https://mybots-rele.duckdns.org/` e bundle `/_expo/static/js/web/index-cd9b22d53614f9c283550a7c68408ce7.js` retornaram HTTP 200; conteúdo 0.94.23, 2.479.152 bytes, SHA-256 `ed0be7e40f96db8487201769ba211293488672f673322ac42187b3a20b089000`.
- PC: CI `https://github.com/AugustodoBRT/Mybots/actions/runs/43817425691`, commit `5eaebcc4c97b63e77638a364526d3ccd2ee2fc17`, solicitada para `linux,windows,mac`, `publish=true`, `release=pc-latest`, concluída com `success` em todos os sistemas e publicação. Cinco instaladores 0.94.23 (`AppImage`, `.deb`, `.exe` e `.dmg` arm64/x64), três blockmaps, oito `.sha256` e três manifestos (`latest-linux.yml`, `latest-mac.yml`, `latest.yml`) publicados. Arquivos de soma e manifestos baixados: todos os digests conferem com o GitHub e os manifestos têm versão 0.94.23, nomes/tamanhos correspondentes e SHA-512. Não foram baixados/instalados os cinco binários completos; testes opcionais da CI pulados (testes locais registrados acima).
- Android publicado pelo script oficial (`scripts/publish-release.sh 215`): `https://github.com/AugustodoBRT/Mybots/releases/tag/v215`, público, `Latest`, sem draft. Tag `v215` aponta a `5eaebcc4c97b63e77638a364526d3ccd2ee2fc17`. Os três assets conferidos: `mybots-v215.apk` (61.257.103 bytes) com digest GitHub igual ao SHA-256 local acima, `mybots-v215.apk.sha256` baixado idêntico ao local, e `mybots-fontes-gpl.tar.gz` (139.263.377 bytes) com digest `b2f4a77e215304f224efc703bb75c7be48839e645b9bca823e9bde8e6a8b04d4` igual ao pacote local inalterado.
- Três entregas verificadas (APK, PC e PWA), código em `5eaebcc4c97b63e77638a364526d3ccd2ee2fc17`. Registro documental posterior não exige republicação. Arquivos alheios preservados. Não houve execução no emulador nem confirmação de estabilidade no celular físico/24 h nesta entrega (aguardando atualização e teste no Xiaomi do dono).

## 16/11/2026 — conversa fluida e complemento do reparo Codex (ainda sem nova entrega)

Pedido: segurar APK/release e corrigir telas vazias ao enviar ao Chefe, saltos na conversa, indicador Pensando após responder e texto progressivo no PC/celular.

- Causa confirmada da navegação indevida: `bot.newSession`/`bot.resumeSession` publicavam `bot.updated` apenas com ID; o cliente tratava perfil ausente como exclusão. O servidor agora envia o perfil e o cliente distingue notificação incompleta de exclusão explícita.
- Atualizações tardias de estado não voltam atrás dos eventos aplicados nem de requisições mais recentes. Páginas em voo preservam mensagens recebidas nesse intervalo; reconexão conserva a lista em tela.
- Draft e mensagem final são trocados numa única atualização do store, dentro da mesma lista e com chave visual persistente, inclusive após recarga/edição. Claude e Antigravity deixam o último trecho visível até sua substituição. Salas mantêm controles de cancelamento durante a escrita.
- Codex usa app-server também no celular e recebe `item/agentMessage/delta`. Aprovações continuam `never` fora do terminal isolado do PC, com os mesmos argumentos de sandbox. A tabela MCP pessoal é substituída antes de adicionar MyBots, evitando transportes exclusivos do aplicativo. Cancelamento só termina após a saída do processo.
- `task.settled` encerra o estado visual imediatamente após salvar a resposta, antes de dar nome à sessão ou fazer handoff interno. `task.done` mantém a coordenação da fila ao final. Durante o streaming não há cartão Pensando duplicado; Parar fica no compositor. Compositor estreito dispõe texto acima das ferramentas.
- Reparo Codex anterior complementado: reconhece instalação antiga em `.local/bin`, migra mesmo na mesma versão e prefere o binário completo ao wrapper legado do app. Login Android usa o instalador verificado do supervisor, com host auxiliar. Essa alteração Kotlin ainda não foi compilada nesta etapa.
- Validação: conjunto focado de 39 testes passou. Conjunto ampliado teve 40/42: encontrou cancelamento concluindo antes da saída do processo e fixture antiga de recuperação que só falava `exec`. Corrigidos ambos; supervisor + Codex passaram 14/14 depois. CLI Codex real com modelo HTTP simulado validou ferramentas, retomada, ausência do segredo sentinela e entrega de trecho parcial; não usou assinatura.
- Teste Chrome com supervisor real e IA simulada passou: primeiro envio ao Chefe sem desmontar o compositor, trecho parcial visível, ausência de Pensando durante texto, mesma bolha preservada no final, cancelamento visual encerrado. Capturas em `/tmp/mybots-chat-stream-desktop.png` e `/tmp/mybots-chat-stream-narrow.png` inspecionadas. Janela estreita é desktop web, não Android nativo.
- Sem APK/release nova nesta etapa. Falta validação física do teclado/rolagem Android e do runtime ARM64. Não afirmar ausência de todos os bugs ou validação no aparelho da pessoa. Arquivos de arte e outros trabalhos preservados.

## 17/11/2026 — 0.94.26 (versionCode 218): Parte E do plano, E.1, E.2 e E.4

- E.1: `ToolSearch` entra em `--tools` e `--allowedTools` do Claude (`lib/claude-runner.cjs`); os schemas MCP deixam de ser carregados de uma vez. Os testes com modelo simulado (`claude-real`, `chrome-real`) rodam com `ENABLE_TOOL_SEARCH=false`, pois o modelo falso espera a ferramenta já listada. Falta provar com o modelo real: busca, chamada de leitura e de ação, em sessão nova e retomada.
- E.2: o texto do Chefe (`CHIEF_TEXT`) não manda mais ler `shared_index_read` em qualquer conversa; só quando o assunto envolve projetos, entregas, pessoas ou decisões.
- E.4: `nameSession` roda em segundo plano (não segura mais o fim da tarefa) e, para mensagem curta (até 40 caracteres e 6 palavras, uma linha), o título é a própria mensagem, sem chamar IA. Os demais continuam por IA, sem MCP.
- Suíte: 581 passam; falha só `events carry their content…`, que já falhava antes. Nada medido ainda em tokens reais depois da mudança.
- Entrega 0.94.26 (v218): APK compilado (o Kotlin do login do Codex compilou), mesmo certificado da v217, Release v218 publicada e APK baixado igual ao local, push feito, CI do PC (pc-latest) disparada e web app do iPhone publicado (HTTP 200). Revisão do commit 1f02819 do Codex: lógica conferida; o teste `events carry their content` estava desatualizado por causa do novo evento `task.settled` e foi corrigido. Não testado no celular físico: login do Codex pelo novo instalador, rolagem/teclado Android e a economia de tokens medida com o modelo real.

## 17/11/2026 — 0.94.27 (versionCode 219): perguntas nativas do Claude e web nativa primeiro

- Orientação (`WEB_GUIDANCE` em `lib/codex-runner.cjs`, usada pelos quatro runners via `deviceGuidance`): pesquisa e leitura de páginas públicas pela própria IA primeiro; o navegador do MyBots só para login, interação, página renderizada ou quando a busca nativa não alcança.
- `AskUserQuestion` do Claude ligado (`--tools` e `--permission-prompt-tool` agora valem para qualquer bot com ferramentas). `Tools.nativeQuestions` transforma cada pergunta (até 4, até 6 opções) numa decisão do chat (`Decisions.ask`, com “Escrever minha resposta”); o turno recebe a recusa dizendo para esperar, e a resposta volta como mensagem (retomada igual à do `user_decide`). Teste com o Claude CLI real e API simulada: `tests/claude-ask.test.mjs`.
- Codex, Antigravity e OpenCode seguem com `user_decide`: no Codex o `request_user_input` só existe fora do modo padrão (recurso ainda em desenvolvimento), e o `ask_question`/`question` das outras CLIs não funciona em modo não interativo.
- Entrega 0.94.27 (v219): APK, Release, push, CI do PC e web app do iPhone publicados; APK baixado igual ao local. Não testado no celular físico.

## 17/11/2026 — 0.94.28 (versionCode 220): tarefas em fundo entre turnos (job_start)

- Novas ferramentas MCP para as quatro IAs: `job_start` (comando que continua depois da resposta; padrão 360 min, no máximo 1440; até 5 por bot), `job_list`, `job_log` e `job_stop`. Mesmo código em `lib/job-runner.cjs`: no PC roda dentro do sandbox do bot (`pc/server.mjs`, ops `job.*` pelo link, registro em `<pasta do PC>/jobs/jobs.json`); no celular roda no Linux dele (`supervisor/jobs.mjs`).
- `job_start` passa pelas mesmas regras de um comando do terminal do bot (`computerPermission`: chaves recusadas, comando arriscado pergunta).
- Ao terminar (ou ser parado, ou perdido por reinício do programa), o bot é acordado com uma mensagem de origem `job` (“Tarefa em fundo: …”, código de saída e fim do log como dado externo), igual à resposta de uma decisão. Se o PC estava desconectado, o aviso sai na reconexão.
- Limites conhecidos: o job vive enquanto o programa que o roda viver (fechar o MyBots no PC ou reiniciar o supervisor no celular encerra os jobs: são avisados como “interrompido”); log limitado a 100 MB. A orientação dos bots manda usar `job_start` no lugar de segundo plano do terminal.
- Testes: `tests/jobs.test.mjs` (runner, limites, “perdido”, acordar o bot, validação) e `tests/jobs-pc.test.mjs` (turno real no PC com sandbox: job sobrevive, acorda o bot com o log). Contagem de ferramentas MCP 70 → 74.
- Entrega 0.94.28 (v220): APK, Release, push, CI do PC e web app do iPhone publicados; APK baixado igual ao local. Não testado no celular físico nem com um bot real usando job_start (só com turno simulado).

## 17/11/2026 — 0.94.29 (versionCode 221): aviso de job para o supervisor certo

- Bug visto no uso real (19:03–19:08): o job `sleep 60; echo ok` do chefin terminou às 19:04:56, mas o bot só soube quando a pessoa perguntou. O PC estava ligado ao supervisor do próprio PC e ao do celular (ainda sem a versão nova); `job_done` foi para a última conexão (o celular, que ignorou) e o PC já marcava como entregue.
- Correção: o job guarda o supervisor que o iniciou (`owner`); `job_done` vai só para ele, o supervisor responde `job_ack` e só então o job conta como avisado; sem confirmação, é reenviado quando esse supervisor reconectar (`pc/server.mjs`, `supervisor/link.mjs`, `lib/job-runner.cjs`).
- Rostos planos em vez dos 3D no PC (17/11 ~19:00): não é do MyBots. A janela não conseguia criar WebGL (`webgl:false`, conferido na própria janela) porque o processo de GPU do Electron caía 3 vezes ao abrir. Causa: o `pacman -Syu` das 17:19 trocou o `nvidia-open-dkms` 615.78 → 620.70 e o kernel 7.2.11 → 7.3.4, mas o computador não reiniciou (no ar desde 16:08, ainda com o módulo 615.78.08 carregado): `nvidia-smi` dá “Driver/library version mismatch”. Solução: reiniciar o computador.
- **Defeito da 0.94.28 (v220) no celular, corrigido na 0.94.29:** `supervisor/jobs.mjs` e `lib/job-runner.cjs` não estavam na lista de `scripts/package-supervisor.mjs`, então o supervisor empacotado do APK não iniciava. Passou batido porque a suíte foi rodada com `node --test` direto (sem reconstruir o pacote); `npm test` reconstrói e o teste `supervisor-package` pegou. Daqui em diante: sempre `npm test`, e toda arquivo novo de `supervisor/` ou `lib/` entra nessa lista. Suíte completa: 587 passam.
- Entrega 0.94.29 (v221): APK (pacote do supervisor conferido com os arquivos dos jobs), Release, push, CI do PC e web app do iPhone publicados; APK baixado igual ao local. Não testado no celular físico.

## 17/11/2026 — 0.94.30 (versionCode 222): bots só em 3D e WebGL por software quando a placa falha

- Pedido: o rosto plano (2D de partículas) saiu do app; ficam só os bots 3D (os cubos de pelúcia do celular). Retirados: `WebFace` e o uso do `MimoView` em `mobile/FaceArt.js`, `mobile/faces3d.js` (e o interruptor “Bots em 3D” em Ajustes), `MimoView` em `mobile/native.js` e no módulo Kotlin (`MimoPaint.kt`, `MimoSim.kt`, `MimoGl.kt`), `mimo-data.json`, `scripts/mimo-data.mjs`, `tests/mimo-native.test.mjs` e `nativeData()` em `lib/mimo.mjs`. Ficaram `lib/mimo.mjs` (corpos e cores usados pelo 3D e pelas ferramentas de logo) e `lib/mimo-canvas.mjs` (só as ferramentas de logo/desenho).
- Enquanto o 3D é desenhado, ou se não puder ser, aparece `FacePlaceholder` (cubo liso na cor do bot com dois olhos), nunca um rosto de partículas.
- Causa do 2D no PC: `pacman -Syu` (17:19) deixou o módulo da NVIDIA (615.78) diferente das bibliotecas (620.70) sem reinício; o processo de GPU do Electron caía 3 vezes e o WebGL sumia. Medido com um Electron limpo: sem opções, sem WebGL; com `disable-gpu` + `enable-unsafe-swiftshader`, WebGL funciona e o `avatar.js` desenha os bots em 1,2 s para 3 bots a 160 px.
- `desktop/electron/gpu.js` + `main.js`: se, depois de abrir, o Electron relata WebGL indisponível (ou 3 quedas da GPU), grava `gpu-software.json` (kernel + versão do módulo NVIDIA) e reinicia uma vez com a placa desligada e o WebGL por software. Vale enquanto kernel e driver forem os mesmos e por no máximo 7 dias; depois de um reinício ou troca de driver, tenta a placa de novo. `MYBOTS_SOFTWARE_GL=0` desliga e `=1` força. Testado com o Electron real nesta máquina (primeira execução detecta e grava; a segunda abre com WebGL).
- O balão sobre o navegador (view transparente, onde WebGL já deixou a janela preta) recebe a imagem 3D desenhada pela janela principal (`renderStill` em `mobile/office/avatar.js`, validada em `overlay:show`).
- Não verificado: o app Android com o Kotlin removido (compilado no `build-apk`), o PC com o AppImage novo e o 3D depois do reinício do computador.
- Entrega 0.94.30 (v222): APK compilado sem o Kotlin do rosto plano (o widget, a notificação e o compartilhar passaram a usar `BotStill.kt`, um cubo simples; o `MimoStill` dependia dele e só apareceu depois de limpar o cache do Kotlin), mesmo certificado, pacote do supervisor conferido, Release, push, CI do PC e web app do iPhone publicados. Não testado: o AppImage novo com a rede de segurança de WebGL, e o 3D depois do reinício do computador.
- Entrega 0.94.31 (v223): avisos com x (resumo semanal com Ativando/erro/confirmação, Codex/conexão), QR para baixar o app Android (desktop.pair {download}), botão de atualizar do PC sólido com barra. APK com o mesmo certificado, Release v223 conferida (igual ao local), CI do PC disparada (run 44600872185). Não testado em celular/PC reais; `npm test` teve 1 falha intermitente em desktop.test (passa isolado).

## 25/11/2026 — 0.94.32 (versionCode 224): Chefe preso numa IA desconectada, conectar IAs e guia dentro do app

- Relatos do site (Windows, 0.94.30 e 0.94.31): não dava para enviar mensagem. **Reproduzido na VM**: Chefe configurado com Claude sem o Claude conectado e só outra IA pronta. Na tela: "O Claude não está conectado", "Escolha o modelo", rodapé "Iniciando o MyBots do computador…" com o supervisor rodando e **Tentar** sem efeito.
- Causas: o seletor não mostrava "IA" quando só havia um provedor e ele não era o do bot; `connection.refresh` não pedia ao nó do PC para reconferir (só a cada 5 min); o rodapé usava qualquer `loadError`.
- Correções: seletor sempre permite trocar; `status_refresh` entre supervisor e nó; sem IA conectada o nó reconfere a cada ~20 s; IAs conferidas em paralelo; mais pastas do Windows e atalhos do pnpm/yarn (`lib/cli-bin.cjs`); `pc/local.mjs` não desiste mais de um supervisor lento (antes, passados 30 s a janela ficava sem endpoint para sempre; achado no código, não reproduzido).
- A janela separada "Bem-vindo ao MyBots" saiu. O guia é uma tela do app (`mobile/components/Guide.js`), com **Instalar**/**Entrar** que abrem o terminal (`desktop/electron/terminal.js`). Cuidado: o `start` do cmd só aceita o título entre aspas (`windowsVerbatimArguments`).
- `scripts/windows-vm.sh start` agora funciona com a VM em estado salvo.
- Verificado na VM (arquivos novos por cima da 0.94.31 instalada): trocar de IA e receber resposta, guia, terminal com `claude auth login`. Não verificado: instalador 0.94.32, login até o fim, macOS, celular físico.
- A sugestão de interagir com o bot pelo cursor ficou de fora (não é erro).
- Entrega 0.94.32 (v224): APK ARM64 com o mesmo certificado, Release v224 (baixado igual ao local), push, CI do PC (run 45570117738, Linux/Windows/macOS) e web app do iPhone publicados. Suíte: 590 passam. No emulador Android: guia aberto por Ajustes → Sobre (corrigido o título embaixo da barra de status). VM do Windows restaurada ao snapshot de antes do teste.

## 25/11/2026 — 0.94.33 (versionCode 225): botão de atualizar fora de cima dos anéis e aviso de IA desconectada que fica

- Relato com print: "Baixando 0%" por cima dos anéis de uso das IAs (a 0.94.31 só o tinha deixado sólido). Agora o botão faz parte da barra de cima (`DesktopUpdate inline` em `DesktopShell.js`); flutua só nas telas sem barra.
- Achado ao testar a 0.94.32 na VM: o aviso "O Claude não está conectado" sumia ~6 s depois, quando o estado recarregava. Agora o `Chat.js` o mantém enquanto a IA do bot não está no catálogo.
- VM (0.94.32 instalada + interface nova): cenário do relato, Tentar, troca de IA e resposta; botão "Atualizar" e "Baixando 0%" ao lado dos anéis (anéis com limites de teste).
- Entrega 0.94.33 (v225): APK ARM64 com o mesmo certificado, Release (baixado igual ao local), push, CI do PC (run 45576515765) e web app do iPhone. Suíte: 588 passam; os 2 testes de Electron que falharam com a VM ligada passam isolados.
- VM do Windows com o instalador publicado, atualizada de 0.94.32 para 0.94.33 pelo botão do app: aviso persistente, Tentar, troca de IA com resposta e botão ao lado dos anéis. Três relatos marcados como resolvidos no site. VM restaurada ao snapshot `antes-0.94.32`.

## 25/11/2026 — 0.94.34 (versionCode 226): passo a passo para rodar só no celular

- Pedido: tutorial em Ajustes → Celular para fazer tudo rodar só no celular; havia texto "HyperOS" aparecendo para qualquer aparelho (aviso de notificações dos bots).
- `mobile/components/PhoneSetup.js`: passos com o estado real do aparelho (rodar no celular, IA, Chefe, avisos, tela apagada; opcionais: ler notificações, controle e permissões, widget, restrição de processos filhos). Dicas de Xiaomi/Redmi/POCO só nesses aparelhos.
- Emulador (não Xiaomi): textos genéricos e marcas conferidas. Não testado: celular Xiaomi real, preparação do zero e o login das IAs por essa tela.
- Entrega 0.94.34 (v226): APK ARM64 com o mesmo certificado, Release (baixado igual ao local), push, CI do PC (run 45587600980) e web app do iPhone. Suíte: 590 passam.

## 25/11/2026 — 0.94.35 (versionCode 227): sem nome de marca nos textos

- Pedido: os textos devem dizer só "celular". Saíram Xiaomi/Redmi/POCO/HyperOS do passo a passo, de Ajustes → Celular e das novidades; os botões específicos seguem aparecendo pela detecção do aparelho. 590 testes passam; mudança só de texto, não conferida em tela.
- Entrega 0.94.35 (v227): APK com o mesmo certificado, Release (baixado igual ao local), push, CI do PC (run 45590626290) e web app do iPhone.

## 02/12/2026 — 0.94.36 (versionCode 228): ciclo de jobs e login do GitHub

- Caso: um bot tentou `gh auth login` num job, parava o job, o aviso de fim o acordava e ele recomeçava (12 inícios e 12 paradas numa sessão).
- Job parado pelo próprio bot não acorda mais o bot. No computador, `job_start` recusa `gh auth login/refresh`, as instruções dizem se o GitHub está liberado e o sandbox usa `GH_PROMPT_DISABLED=1` (o gh não fica esperando resposta de terminal).
- Não coberto: Parar não limpa avisos de job já na fila. Não testado em celular real.
- Entrega 0.94.36 (v228): APK ARM64 com o mesmo certificado, Release (baixado igual ao local), push, CI do PC (run 46945922233) e web app do iPhone. Suíte: 591 passam, 1 pulado.

## Redesign do celular, etapa 1 (0.94.37, 05/12/2026)

- Pedido do dono: visual no estilo de agente pessoal (tela limpa, bichinho no centro). O desenho do mascote ficou para depois; por enquanto o avatar continua o bot 3D.
- Celular: abre na conversa com o Chefe; menu ☰ (Início, Canvas, Memória, Ajustes e bots); topo com o bot no centro e botão "IA"; balões sem bordas; campo em uma linha; opções de decisão em botões; horário, modelo e tokens ao segurar a mensagem; verde do logo; transição entre telas. A janela do PC não mudou.
- Não coberto: barra nova e tela Hoje (etapa 2), Computador e Meu bot (etapa 3), PC (etapa 4), vibração ao toque e gesto interativo de voltar. Botões de decisão, tema claro, sala e web app do iPhone não foram conferidos na tela. Não testado em celular real.
- Testes: na suíte em paralelo falharam testes que usam o Chrome (um deles travou com o emulador ligado); os arquivos passam rodando um de cada vez.
- Entrega 0.94.37 (v229): APK ARM64 com o mesmo certificado, Release (baixado igual ao local), push, CI do PC (run 47487471998) e web app do iPhone.

## Redesign do celular, visual novo e quatro abas (0.94.38, 05/12/2026)

- Pedido do dono depois de aprovar as maquetes (canvas "MyBots: telas do celular"): o visual novo já nesta etapa, em todo o app do celular. A janela do PC não mudou.
- Cores do celular em `PHONE_PALETTES` (`mobile/palettes.js`, contraste AA testado); formas novas por cima da folha comum em `styles.js` (`phoneLook`: cartões sem borda, pílulas, botões redondos). Peças das páginas novas em `mobile/components/kit.js`.
- Bichinho: `logo/mascote/` (6 poses, fundo transparente) → `scripts/build-mascot.py` gera as 8 cores dos bots em `mobile/assets/mascot/` (WebP 384 px, ~830 KB no total). `mobile/Mascot.js` escolhe a pose pelo estado; no celular `BotAvatar` mostra o bichinho no lugar do rosto 3D (o PC continua com o 3D). Avatares pequenos mostram só a cabeça num círculo.
- Barra embaixo: Conversa (Chefe), Hoje (`screens/Today.js`), Computador (`screens/Computer.js`) e Meu bot (`screens/MyBot.js`); "Seus bots" (`TeamScreen` em `screens/Home.js`) e um menu lateral único no App (bots, salas, Memória, Canvas, Rotinas, Atividade, Carteira, Ajustes). Voltar retorna à aba de onde veio.
- Não coberto nesta etapa: bichinho animado em vídeo, troca de roupa, iniciativa do bot (resumo da manhã, rondas), notificações e widget ainda com o rosto 3D, Memória e Canvas por dentro com o desenho antigo.
- O Novo bot no celular escolhe só a cor (Sortear e Montar mexem no rosto 3D e ficam no PC). A barra fica acima da barra de navegação do Android, medida pelo módulo nativo (`navigationBarInset`).
- Emulador: conversa do Chefe, Hoje, Computador, Meu bot, menu, Seus bots, Ajustes, outra conversa, perfil, Novo bot, tema claro. Não testado em celular real nem no iPhone.
- Testes: na suíte com o emulador ligado falharam 7 testes de Chrome, Electron e computador; os 7 arquivos passam rodando um de cada vez com o emulador desligado.

### Entrega da 0.94.38 (v230)

- APK ARM64 por `scripts/build-apk.sh --offline`, 0.94.38/230, só `arm64-v8a`, sem `debuggable`, certificado `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. SHA-256 `e0c6e9e2dfba1e212dce4b4fe975a7651a85a02e5ac74d26208eb2d0086e1f23`, 62.941.021 bytes em `dist/apk/mybots-v230.apk`.
- Android: `https://github.com/AugustodoBRT/Mybots/releases/tag/v230`, sem draft; APK e `.sha256` baixados idênticos aos locais.
- PC: CI `https://github.com/AugustodoBRT/Mybots/actions/runs/47494942973` (commit `7e9767a`), Linux, Windows e Mac com `success` e publicação em `pc-latest`. A janela do PC não mudou nesta versão.
- iPhone: `scripts/publish-pwa.sh` publicado (HTTP 200).

## Etapa 2 do redesign: o Chefe fala primeiro (0.94.39, 05/12/2026)

- Pedido do dono: resumo e rondas ligados para todos, misturando como o Muse: o que foi pedido para vigiar avisa na hora, o resto vai para a ronda, onde o Chefe decide se vale falar.
- `supervisor/initiative.mjs`: lê os e-mails (`email.new`, conferidos a cada 5 min) e as notificações do celular já guardados em `events`. Vigiados com `mode now` viram um turno "Aviso" na hora (fora do silêncio, com 2 min entre avisos). Rondas (11h, 15h, 19h) mandam ao Chefe o que chegou desde a última, sem propaganda óbvia nem o que foi ignorado; sem nada novo, a IA nem é chamada. O Chefe responde `[NADA]` quando nada vale, e `Database.finish` apaga o pedido e não grava resposta. Resumo da manhã às 8h sempre fala e leva o que chegou no silêncio (22h–7h). Limite de 6 avisos por dia; o excedente vai para o resumo seguinte.
- Ferramentas do Chefe: `watch_add`, `watch_remove`, `initiative_get`, `initiative_set`. Configuração em `metadata initiative.config`, sincronizada entre celular e PC (esquema 25); cursores em `initiative.local`, por aparelho.
- App: cartão "<Chefe> de olho para você" na tela Hoje com interruptores e a lista do que é vigiado; mensagens do Chefe aparecem como "Resumo da manhã", "Ronda" ou "Aviso".
- Limites: sem nuvem, depende do celular ou do PC ligado; as notificações do celular só existem no celular, então quando o Chefe roda no PC a ronda dele não vê as notificações.
- Testes: `tests/initiative.test.mjs` (aviso na hora, ronda vazia sem IA, ronda silenciosa sem rastro, silêncio guardando para a manhã, limite do dia, ferramentas só do Chefe). Suíte inteira com o emulador desligado: 595 de 598, e as duas falhas restantes passam sozinhas (Meu Chrome; o pacote do supervisor faltava o arquivo novo, corrigido em `scripts/package-supervisor.mjs`). Emulador: cartão e interruptores conferidos; o turno com IA de verdade não foi testado (o emulador não tem IA conectada).

### Entrega da 0.94.39 (v231)

- APK ARM64 por `scripts/build-apk.sh --offline`, 0.94.39/231, só `arm64-v8a`, sem `debuggable`, certificado `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`, com `supervisor/initiative.mjs` dentro do pacote do supervisor. SHA-256 `a60e3953a79f2bb35a24fbe96a93f9daf047f6deb9c5aa03e171ffbae7617d62`, 62.956.589 bytes.
- Android: `https://github.com/AugustodoBRT/Mybots/releases/tag/v231`; APK e `.sha256` baixados idênticos aos locais.
- PC: CI `https://github.com/AugustodoBRT/Mybots/actions/runs/47498090420` (commit `a25b36f`), Linux, Windows e Mac com `success`, publicado em `pc-latest`.
- iPhone: `scripts/publish-pwa.sh` publicado (HTTP 200).

## 05/12/2026 — 0.94.40 (v232): redesign, etapa 3

- O Chefe aprende o jeito da pessoa falar (`style_write`, nota `chefe/jeito.md`); todos os bots recebem a lista nas instruções (conversa e salas). Meu bot → O seu jeito mostra e deixa apagar linhas.
- Reação com emoji (`message_react`, liberada para todos os bots) na mensagem da pessoa que está sendo respondida; aparece no canto do balão.
- Diário à noite (21h30, só se a pessoa conversou no dia): `chefe/diario/AAAA-MM-DD.md` com Ajudou, Errei, Em andamento e Para amanhã; silencioso; o resumo da manhã lê o de ontem. Meu bot → Diário.
- Campo "Personalidade e função" virou "O que ele faz".
- Entrega: APK SHA-256 1120f32d987b867aff9a02ed6a2d177e092cb7325d827194ef65d4ce1c0c35e3, Release v232 conferida, CI do PC 47502247209 ok, PWA HTTP 200.

## 10/12/2026 — 0.94.42 (v234): redesign, etapa 5 (fluidez da conversa)

- Pedido do dono: a tela principal já refeita ainda não estava fluida num nível profissional. Esta etapa cuida do movimento da conversa do Chefe; Computador e Meu bot passam para a etapa 6.
- `mobile/components/Motion.js` (novo): `Appear` (entra com fade e subida, uma vez só), `FadePresence` (sai com fade antes de desmontar), `Collapse` (altura que abre e fecha), `PressScale` (afunda ao toque com mola), `haptic` (toque leve no Android), `withDays`/`dayLabel` (Hoje, Ontem, dia da semana, data) e `useNewWhileAway`. Tudo no thread nativo, menos a altura do `Collapse`; com "Remover animações" ligado, nada se move.
- Conversa: mensagens que chegam com a tela aberta entram deslizando (até 3 de uma vez; uma sessão aberta inteira só aparece). Linhas de dia entre mensagens de dias diferentes. Cartão de trabalho, pedido de aprovação e aviso de limite entram suaves. O início (rosto e mapa da memória) some com fade quando a primeira mensagem sai, e o rosto cresce no topo (`ChatTop`). Botão de descer aparece com fade e mostra "N novas" quando chegam respostas enquanto a pessoa lê acima. Toque leve ao enviar e ao responder uma aprovação.
- Barra de baixo: a pílula da aba desliza com mola entre as abas; abas afundam ao toque; toque leve ao trocar. `ScreenFade` entra do lado da aba escolhida (esquerda ou direita) com a curva padrão do Android.
- Desempenho do início: o mapa da memória em volta do Chefe só é lido e montado depois que a tela termina de chegar (`InteractionManager`) e aparece com fade.
- A janela do PC não mudou (as animações novas ficam fora do desktop, exceto o fade do início).
- Testes: `tests/mobile-render.test.mjs` com 2 novos (dias na conversa; Motion) e o teste da barra ajustado. Suíte: 608, 552 passam, 15 falham, as mesmas do HEAD anterior (desktop, navegador, relay, initiative, team-busy: ambiente), 41 pulados. Export web compila.
- Não conferido em tela: nada foi visto rodando (sem emulador na nuvem). Conferir no celular junto com a etapa 4.

## 10/12/2026 — 0.94.43 (v235): redesign, etapas 7 e 8 (Metas, Ideias, Biblioteca, Ajustes e a janela do PC)

- Pedido do dono: deixar o MyBots tão fluido e profissional quanto o Muse e o Claude Duet, com o trabalho dividido entre o Codex (GPT-6.2-Sol, esforço médio) e o Antigravity (Gemini 4 Hydrogen), cada um numa branch própria (`agentes/codex-etapa7`, `agentes/agy-etapa8`), juntadas em `agentes/juncao` em cima da 0.94.42 antes da main. Base: o estudo "Muse, Claude Duet e Dots" e as maquetes aprovadas do canvas "MyBots: telas do celular".
- **Metas** (`supervisor/goals.mjs`, `mobile/screens/Goals.js`): sete áreas, situação em uma linha (o que aconteceu, próximo passo, próxima data), criar, editar, concluir e apagar. Cada meta é uma chave `goal.<id>` em `metadata`, sincronizada entre celular e PC; o filtro da sincronização é reinstalado uma vez em bancos já no esquema 25 (sem migração nova). Entram no backup e na restauração, com validação. Ferramentas `goal_list`, `goal_create`, `goal_update` e `goal_complete`, só do Chefe; a ronda e o diário recebem a instrução de atualizar a situação quando há novidade confirmada.
- **Ideias** (`mobile/screens/Ideas.js`, `mobile/state/ideas.js`): ofertas por regras simples sobre os dados do app (pendências com prazo em até 7 dias, falta de rotina diária, conta Google sem bot), sem chamar IA, e um catálogo curto por categoria. Tocar escreve o pedido na conversa do Chefe sem enviar e sem apagar o que já estava escrito.
- **Biblioteca** (`mobile/screens/Library.js`): arquivos, imagens, entregas, canvas, notas e os registros do Chefe (o seu jeito, diários, o que ele vigia), reaproveitando `FilePreview`, `Canvas`, `NoteReader` e `Memory`.
- **Ajustes** (`mobile/components/Settings.js`) por assunto, com busca; só opções que já funcionam. No PC, duas colunas com o conteúdo limitado a 720 px.
- **Janela do PC** (`DesktopShell.js`, `DesktopBotPanel.js` e `DesktopPages.js`, novos, mais `theme.js`, `styles.js` e `BotAvatar.js`): `PHONE_PALETTES` e `phoneLook` também no PC, bichinho no lugar do rosto 3D, barra fina de ícones (Conversa, Hoje, Computador, Meu bot; Bots, Salas, Memória, Canvas, Rotinas, Atividade, Ideias, Metas, Biblioteca, Carteira; Ajustes) e painel do bot à direita, recolhível, com o estado escrito e as abas Atividade, Aprovações e Identidade. Negociações ficam dentro de Carteira. Transições de 180–200 ms (respeitam "reduzir movimento"), sem saltos ao redimensionar e coluna de leitura de 720 px nas páginas largas. A lista de conversas não recolhe mais sozinha em janela estreita, só quando a pessoa pede; o Esc fecha uma camada por vez.
- Junção (Claude): conflitos em `App.js`, `DesktopShell.js` e `Settings.js` (ficou o Ajustes do Codex e a barra do Antigravity, com Ideias, Metas e Biblioteca acrescentadas); `tests/desktop-window.test.mjs` atualizado para a casca nova; Ideias, Metas e Biblioteca sem o botão de voltar no topo do PC.
- Testes: `tests/metas.test.mjs`, `tests/telas-etapa7.test.mjs` e `tests/pc-visual.test.mjs` novos. Suíte inteira na junção: 624, 622 passam, 1 pulado e 1 falha, o teste da janela do PC (casca antiga), que depois de atualizado passa. Capturas da janela do PC conferidas em 1440×900 (conversa, painel, Hoje, Ideias, Metas, Biblioteca e Ajustes).
- Não conferido: celular de verdade e o Electron do PC (o balão do bichinho sobre uma aba real do navegador e o redimensionamento arrastando a borda).

### Entrega da 0.94.43 (v235)

- APK ARM64 gerado no GitHub Actions (`.github/workflows/android.yml`, execução 48643482445, commit `7e711fc`), porque o Android SDK deste computador foi apagado na limpeza de disco de 09/12. Chave pelo secret `MYBOTS_KEYSTORE_B64` (`mobile/android/app/debug.keystore`). Linux embutido tirado do APK da v232 (`1a21d84b…`, o mesmo, então o app não reinstala o Linux). 0.94.43/235, só `arm64-v8a`, sem `debuggable`, certificado `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c` conferido no CI e no computador (bloco de assinatura v2). SHA-256 `b3107bc83946cf86f6fdebebd4b8b5c09a7a5c00812a55249201b777c2887d77`, 62.196.237 bytes em `dist/apk/mybots-v235.apk`.
- Android: `https://github.com/AugustodoBRT/Mybots/releases/tag/v235`, sem draft e marcada como a mais recente; o APK baixado é idêntico ao local e o `.sha256` confere. `scripts/publish-release.sh` passou a seguir sem o SDK (a checagem de `debuggable` dele fica com o CI).
- PC: CI `https://github.com/AugustodoBRT/Mybots/actions/runs/48645643136` (commit `d71944a`), Linux, Windows e Mac com `success`, publicado em `pc-latest` (`latest-linux.yml` na 0.94.43).
- iPhone: `scripts/publish-pwa.sh` publicado (HTTP 200).
- A 0.94.42 (v234) não teve Release própria: o primeiro APK dela parou na conferência do certificado (o `apksigner` do CI escreve "V2 Signer:", corrigido no workflow) e a 0.94.43 já a inclui.

## 10/12/2026 — 0.94.44 (v236): rodada 1 do plano Muse/Duet

Plano em `docs/planos/paridade-muse-duet.md`. Rodada 1 com os dois agentes no PC, cada um na sua branch, juntadas em `agentes/r1-juncao`:
- Antigravity (`agentes/r1-agy-conversa`): conversa contínua do Chefe (abre na última mensagem, dias, mensagens anteriores ao rolar), sem sessão nova por visita nem "Continuar"/"Ver sessões"; o início sem mensagens perdeu o mapa de bolinhas (`GraphCanvas`, `notes.graph`) e ganhou bichinho, saudação e 4 sugestões que escrevem o pedido. Medido no web: com 80 mensagens, a última mensagem aparece em 172 ms (antes 1758 ms, passando pelo início e pelo "Continuar").
- Codex (`agentes/r1-codex-reset`): `app.reset` (só pela tela, com `RESETAR`; fora do MCP e das ferramentas), backup antes, para turnos, trabalhos e habilidades, apaga numa transação e marca a geração do reset em `metadata`, que a sincronização leva ao outro aparelho (o atrasado faz backup e reseta antes de trocar dados). Mantém logins, Google, conectores, pareamento, cofre, carteira, nome, tema e limites.
- Junção: o reset ainda zerava `visitStarted`, que a conversa contínua removeu (corrigido). `npm test`: 638 testes, 637 passam, 1 pulado. Capturas da janela do PC conferidas (início, conversa reaberta, folha do reset).
- Falta conferir num celular e no PC de verdade: a parte Kotlin do reset compila só no build do APK.

## 10/12/2026 — 0.94.45 (v237): rodada 2 do plano Muse/Duet

- Codex (`agentes/r2-codex-memoria`): memória da pessoa em seis tópicos (Markdown com origem e data), salva durante a conversa pelas ferramentas `person_memory_*`, que substituem `memory_read`/`memory_write`/`memory_delete`/`profile_read` dos bots comuns; esquecer por assunto (tópicos e documentos); revisão na ronda do Chefe (junta, liga e arquiva no Histórico, sem fatos novos; desfazer por 30 dias); pausar, zerar (com geração própria na sincronização), baixar em Markdown; sensíveis desligados por padrão, com aviso quando ligados; números de documento, cartão e conta recusados no supervisor; "Jeito e limites" por bot; conversa sem memória no "+"; migração das notas e lembranças do SQLite 25 sem subir o esquema (fixture `tests/fixtures/memoria-v25.db.gz`). Rodada 2b corrigiu o que o sandbox dele não deixou testar (`bot.profile` quebrava com `memory is not defined`, entre outros).
- Antigravity (`agentes/r2-agy-primeiro-acesso`): `mobile/components/Onboarding.js`, 5 passos como as maquetes 02, 04, 05 e 06, aparece sempre que não há bot ativo (primeira vez e depois do reset), não repete no PC pareado; `bot.create` aceita o Chefe antes de conectar uma IA.
- Junção (`agentes/r2-juncao`): conflito em `App.js` (tela Memória nova + `showOnboarding`); `desktop-window` atualizado (Identidade mostra "Jeito e limites"; no PC o + abre o menu antes da primeira mensagem). `npm test`: 651 testes, 650 passam, 1 pulado. Capturas conferidas (os 5 passos, a conversa depois e a tela Memória).
- A 0.94.44 não foi publicada (o dono pediu para esperar); esta inclui a 0.94.44.

## 10/12/2026 — 0.94.47 (v239): rodadas 3 a 7 do plano Muse/Duet

- A 0.94.46 (v238) foi só um APK de teste para o dono (branch `agentes/r3-juncao`), sem Release; esta inclui tudo dela.
- Rodada 3: rotinas que nascem da conversa (Codex) e bichinho vivo (Antigravity). As animações em laço do bichinho usam `isInteraction: false`, senão seguravam o `InteractionManager` e a lista da conversa não carregava as anteriores.
- Rodada 4: aprovações com motivo, validade e permissões, Atividade em abas (Codex); Computador e Meu bot, `jobs.*` (Antigravity).
- Rodada 5: próximo passo depois das entregas (Codex); busca em tudo, opções da mensagem, voz, Ctrl+N (Antigravity).
- Rodada 6: tour de recursos e Feed, falhas da rodada 4 (Codex); notificações com histórico, silêncio e agrupamento, widget com o bichinho (Antigravity).
- Rodada 7: desempenho (`state.get` com `view: 'startup'`, 8,4 KB em vez de 18,5 KB; listas com janela menor; cópia local depois das interações) e sincronização nos casos de borda (Codex, `scripts/medir-desempenho.mjs`, `tests/desempenho.test.mjs`, `tests/sincronizacao-bordas.test.mjs`). O sandbox do Codex não deixou commitar; o Claude commitou a worktree. O Antigravity ficou sem cota no começo do acabamento (rodada 7 dele), que segue para a próxima entrega.
- Junções (Claude, `agentes/r7-agy-acabamento`): props dos dois lados em `Message.js`, `Chat.js`, `Room.js` e `App.js`; `DESKTOP_METHODS` e `DESKTOP_EVENTS` unidos; testes ajustados à Atividade em abas, ao feed no painel, à espera do gráfico de uso e ao `device` na página de sincronização. `npm test`: 722 testes, 719 passam, 1 pulado; o teste da conversa contínua no navegador oscila só com a suíte cheia (passa sozinho).

## 10/12/2026 — 0.94.48 (v240): o supervisor do PC voltava a cair ao iniciar

- Na 0.94.47 do PC, `supervisor/notifications.mjs` importa `mobile/mascot-state.js`, que `scripts/stage-desktop.mjs` não copiava: o supervisor parava ao iniciar e a janela mostrava "ainda está iniciando". O pacote do celular já levava o arquivo.
- `scripts/stage-desktop.mjs` leva `mascot-state.js`; `tests/pacotes-importam.test.mjs` confere que as listas do instalador do PC e do pacote do celular cobrem todo `../mobile/*.js` importado pelo supervisor, pelo nó do PC e por `lib` (falha com a lista antiga).

## 12/12/2026 — 0.94.49 (241): menu enxuto, sem Canvas e falas úteis

- Rodadas 7 (acabamento), 8 (falas e botões úteis) e 9 (Canvas removido, menu enxuto) juntadas na main.
- Banco na versão 26: a migração guarda os cartões na nota "Canvas antigo" e retira `canvas_items`. O protocolo de sincronização segue anunciando 25, para conversar com aparelhos ainda na 0.94.48.
- Notificações, Atividade e Aprovações viraram uma tela só; `ActivityPage` foi removida.
- Testes não dependem mais do horário de silêncio. Suíte completa de madrugada: 742 testes, 741 passaram, 1 pulado.
- Falta conferir em aparelho: a migração do Canvas e um lembrete às 6h30 com a tela apagada.

## 12/12/2026 — 0.94.50 (242): conferência (rodada 10)

- `notices.*`, `feed.*`, `tour.show` e `library.save_reply` estavam fora de `DESKTOP_METHODS`: o sino falhava na janela do PC e no PWA. `tests/rpcs-interface.test.mjs` compara todo RPC chamado em `mobile/` com as listas permitidas.
- `loadSupervisorState` lê de novo quando `appStore.snapshot` recusa uma resposta atrasada; antes uma aprovação podia esperar o próximo evento.
- Contador do sino em `mobile/state/bell.js`, com `unreadNoticesByPending` vindo do supervisor.
- Falta (próximas rodadas): conversas laterais por assunto, controle da tela inteira em Computador, e o ensaio em Android real.
- A conversa sumia ao abrir em quem já tinha resetado o app: a cópia local abria sem a geração do reset, `appStore.setData` limpava `chats` quando o estado chegava, e `loadChat` descartava a página lida nesse meio. Agora `cachedState` abre com a geração, o modo "MyBots do computador" também abre com a cópia, e a página descartada é pedida de novo. Falta ver no Android real.

## 12/12/2026 — 0.94.51 (243): conversas separadas por assunto (rodada 11)

- Inclui tudo da 0.94.50, que foi gerada mas não publicada.
- Conversa lateral = sala com um bot e `side: true`, sem migração. `side.create`, `side.rename` e `side.delete` (a primeira chamada só descreve o que some; `confirmation: true` para os trabalhos e apaga mensagens e sessão da IA). Rotinas, resumo da manhã e avisos seguem na conversa principal.
- Na junção, a camada simulada das telas saiu: ela trataria uma recusa do supervisor como sucesso. Erro agora aparece para a pessoa.
- A tela Computador perdeu o "Assumir controle" e a tela desenhada.
- Uma 0.94.50 ou anterior mostra a lateral como sala e lê o histórico, mas não envia por ela.
- Falta: Android real (abrir com a conversa inteira, criar e apagar lateral, Canvas antigo, lembrete com a tela apagada) e o controle da tela inteira.

## 23/12/2026 — 0.94.52 (244): o Chefe comanda, bichinho articulado, personagem a pedido e telas novas (rodadas 12 a 14)

- Delegação: `CHIEF_TEXT` manda dividir o trabalho; `team.mjs` cria o bot com o modelo mais barato que serve. Ensaio com IA real: pedidos simples respondidos direto, pesquisas grandes criaram ajudante em claude/haiku.
- `mobile/MascotRig.js` anima o bichinho em peças (`scripts/build-mascot-rig.py`). As imagens paradas seguem para listas, widget e movimento reduzido.
- Personagem: `supervisor/character.mjs` pede ao Codex para redesenhar `character-mold.png` com a descrição, recorta nas mesmas peças e guarda como anexo do bot (`bot.character`). No computador, o nó leva o próprio molde (`mold: true` na mensagem `run`). O app guarda o arquivo no aparelho (`characterRead`/`characterWrite` no Android, IndexedDB na web). Dois desenhos reais conferidos (58 s e 74 s).
- As imagens de respostas dadas pelo computador se perdiam no caminho (Buffer dentro de JSON); agora viajam em base64.
- `chat.page` não marca mais como lido: só `chat.read` com as mensagens que ficaram na tela.
- `LiveMessage` usa os mesmos elementos do primeiro texto à mensagem salva, para a linha não ser recriada.
- Telas: `PhoneTop`, `BottomSheet`, `MotionRows`, `UsageMeter`, `CompletionButton`; `ChatTop` saiu.
- O pacote do supervisor está com 583 KB de um limite de 600 KB: a próxima peça grande precisa sair dele.
- Falta conferir em Android real: menu e voltar pela borda junto ao gesto do sistema, folha com teclado aberto, guarda do personagem no aparelho, e desempenho do bichinho em celular simples. Próxima etapa: os bots usarem o celular numa tela só deles.

## 23/12/2026 — 0.94.53 (245): topo no lugar, pesquisa primeiro e ajudante igual ao Chefe

- `StyleSheet.absoluteFillObject` não existe no React Native 0.86 (só no react-native-web): no Android o fundo do `PhoneTop` entrava no fluxo e empurrava a barra para o meio, e a `BottomSheet` ficava sem o fundo escuro. `tests/react-native-real.test.mjs` confere tudo o que o app usa contra o código do React Native do celular.
- Workflow "Telas no Android" (`scripts/emulator/telas.sh`): app inteiro num Android emulado do GitHub, com prints e a posição das barras. Rodar antes de publicar mudança de tela.
- Pesquisa: `COMMON_TOOLS_TEXT` contradizia a `WEB_GUIDANCE` e mandava abrir o navegador para consultar qualquer site. `HELPER_TEXT` pede três caminhos antes de desistir; o Chefe não transforma suposição em exigência. `PROMPT_VERSION` 21.
- Ajudante: herda conta Google, conta da IA (mesma IA) e controle do celular ao nascer; GitHub e tela do computador seguem quem o criou (`Tools.allowed`) até a pessoa mudar no perfil dele. O `access: ask` que aparece no banco do computador é só o registro da sincronização: `defaultBotAccess` lê todos como `full`.
- Iniciativa: falha passageira (`PASSING_FAILURE`) não vira mensagem, devolve o que ia contar e tenta o resumo de novo até 2 vezes, com 10 minutos de intervalo. Limite e login continuam aparecendo.

## 24/12/2026 — 0.94.54 (246): conectar a IA com um botão e erros com o nome certo (rodada 15)

- Percurso real num Windows 11 limpo com a 0.94.53: "Instalar" do Codex dava `npm não é reconhecido` (exigia Node.js); quem acabava de instalar via uma tela de erro e as novidades antes das boas-vindas.
- `connectCommand` (`pc/doctor.mjs`): instala e entra na mesma janela, com o andamento num arquivo (`MYBOTS_CONNECT_STATUS`) que o cartão lê. Codex e Claude pelos instaladores oficiais, sem Node.
- `terminal.js` abre a janela na pasta da pessoa: iniciado com o Windows, o app nasce em `System32`, e dali o Claude diz que abriu o navegador e não abre.
- `lib/ai-errors.cjs` é o único lugar que dá nome às falhas. "Sem internet" só depois de uma sondagem falhar. O erro antigo vinha de qualquer saída com "network" ou "connection".
- Falha ao verificar (`unknown`) não é mais falta de login; conta vista conectada há menos de 5 minutos segue conectada.
- `App.js`: enquanto o supervisor do computador sobe (até 30 s), segue "Acordando seu time…". `WhatsNew` não aparece para quem nunca abriu o app.
- Conferido no Windows real sem login, com a rede ligada e desligada: as três IAs pedem para conectar.
- Com as três contas conectadas (`haiku`, `gpt-6-luna`, `gemini-4-hydrogen`): resposta em 4 a 6 s. Sem rede nenhum programa diz "sem internet": o agy diz que o modelo não existe (`-p`) ou que o tempo esgotou (`models`), o Codex "workspace routing discovery failed", e o Claude tenta 10 vezes calado por 3 minutos. Por isso `classify` sonda a internet antes de aceitar modelo, tempo ou causa desconhecida, e `watchNetwork` avisa na conversa depois de 15 s sem sinal.
- `assistant:check` roda um processo novo por consulta, sem memória: com a rede fora o cartão do Gemini voltava ao passo de login. `main.js` guarda quem já entrou. O supervisor confere de novo a cada 30 s enquanto houver dúvida e o app estiver aberto, para o aviso não ficar depois que a rede volta.
- Teste de equipe no Windows (Chefe no Gemini Hydrogen, um bot no Haiku e outro no Luna fazendo um site juntos) achou quatro defeitos:
  - O Chefe parava em silêncio na 4ª volta da equipe (`followDepth: 3`): escrever, montar, revisar e corrigir já passava disso e a pessoa ficava sem o resumo. Agora são 8 voltas, e a última só entrega (`notLast`). Bot que passa dos 20 minutos também faz o Chefe voltar de novo quando termina.
  - `renderKey` ia para a conversa guardada (`conversationCache`) e o contador `stream:N` recomeça a cada abertura: a chave repetida deixava uma cópia da resposta presa no fim. `cachedConversations` agora a descarta na leitura.
  - O PowerShell 5 lê UTF-8 como ANSI ("CafÃ©"): `terminalGuidance` ensina o bot a ler e gravar com UTF-8 no Windows.
  - Passos com caminho do PowerShell ou nome técnico: `stepText` (runner) e `stepLabel` (supervisor).
- Aviso "Fulano terminou" (pedido do dono): era um bloco fixo no fim da conversa do Chefe. Virou linha da conversa na hora em que o bot terminou (`finishedTeam`/`withTeam`, com `endedAt` vindo do supervisor); embaixo fica só quem ainda trabalha.
- `App.js`: até 30 s antes da primeira conexão a janela do computador está ligando (`starting`), não com erro. Antes, toda abertura mostrava "Atenção", "Conectar uma IA" e "A mensagem não foi enviada" por alguns segundos.
- Conferido na conversa do app no Windows 11: as três respondem; sem rede, ChatGPT e Gemini mostram "sem internet" com "Tentar de novo", e o Claude avisa e responde sozinho quando a rede volta.
- Tela só dos bots no Android (ramo `teste/tela-virtual`, fora do app): em Android 14, 15 e 16 a tela virtual com `STEAL_TOP_FOCUS_DISABLED` (1 << 16) deixa o bot abrir app, tocar, digitar e fotografar sem a pessoa perder uma letra, também com o celular apagado ou com senha. Em 11 e 13 essa opção não existe e o teclado da pessoa pisca a cada ação.

## 0.94.55 (25/12/2026): tela só dos bots no Android

Desenho, regras e limites em `docs/planos/tela-dos-bots.md`.

- Ligar pelo próprio celular: Opções do desenvolvedor, depuração sem fio e o código de seis números digitado na notificação do MyBots. Cliente ADB aproveitado do Mika (Apache 2.0).
- O Android entrega primeiro a janela do código que tinha guardada, mesmo já fechada: `AdbDiscovery.listening` confere a porta tentando ocupá-la, sem conectar (o Android conta as tentativas de pareamento).
- Um aviso só durante todo o pareamento: com vários, o Android agrupa e esconde o botão de responder.
- Sem "Sempre permitir nesta rede", o Android desliga a depuração sem fio sozinho e a tela não volta depois de reiniciar.
- `clearCache()` antes de ler a tela: no Android 14 a leitura depois de rolar trazia os elementos de antes. No Android 16 uma captura às vezes se perde sem resposta: pede de novo.
- Teste: `tela-bots-android.yml`, com uma instrumentação dentro do processo do app (`scripts/emulator/tela-bots/`).
- Campo de mensagem: `rows={1}` no React Native do Android vira o máximo de linhas; o campo ficava com uma linha só. `telas.sh` agora escreve uma mensagem longa e mede a altura.
- Com "Controlar o celular" desligado, o bot recebia silêncio e sugeria adb; agora sabe dizer onde ligar (`phoneGuidance(false)`).
- Visor "Ver a tela do bot" vazio no Xiaomi do dono: `AppState` 'blur' dispara quando um `Modal` abre no Android (janela própria), e o visor parava ali. Não usar 'blur' para pausar algo que vive dentro de um `Modal`.
- Janela do PC com os dados do próprio PC: `phone.*` e o cartão "está usando o celular" vêm do celular pareado (`pc/ui.mjs`, `onPhone`). O app remoto continua vendo só o PC.

## 0.94.56 (25/12/2026): celular controlado pelo MyBots do computador

- O bot do PC não alcançava o celular ("não está ativo agora"). Caminho novo: supervisor do PC (`link.toPhone`) → nó (`phone_command`) → celular (`sync.phone` → `Phone.lend`). O celular decide: permissão do bot nele, um bot por vez, Parar e Assumir. O PC acompanha por `phone.changed`/`phone.stopped` (`Phone.follow`). Sem comando por 5 minutos, o celular fica livre.
- Exige os dois na 0.94.56. Celular antigo responde pedindo atualização.
- HyperOS recusa teclas do shell (`INJECT_EVENTS`) sem "Depuração USB (Configurações de segurança)": o Voltar passa a tocar no botão de voltar do app (`backOnBots`).
- A primeira não lida ficava no meio da tela e cortava a última mensagem; agora vai para o topo do que se vê (`FIRST_UNREAD`).
- Painel do bot e perfil do bot eram duas telas; agora é uma só (`DesktopBotPanel`, com `BotProfile` na aba Perfil), na barra do PC e numa folha no celular. As páginas Nome, Visual, Jeito e Cérebro são as mesmas de Meu bot (`MyBotViews`), que ganharam a conta da IA e a escolha do modelo reserva. O perfil antigo montava o rosto pelo formulário, sem o personagem desenhado.
