# MyBots no Windows (beta, sem assinatura)

Escrito em 03/11/2026 e revisado em 11/11/2026 (0.94.1). O instalador do Windows é um **beta**: o código foi portado e testado só com funções de sistema simuladas em Linux; a primeira execução num Windows de verdade é este roteiro. Plano geral em [PLANO-DISTRIBUICAO.md](PLANO-DISTRIBUICAO.md).

## Instalar
Conferido em 24/12/2026 num Windows 11 limpo, em português.

1. Baixe o `MyBots-<versão>-windows-x64.exe` da Release **pc-latest** (https://github.com/AugustodoBRT/Mybots/releases/tag/pc-latest), sem precisar de login.
2. O Edge segura o arquivo ("normalmente não é baixado"), porque o instalador não é assinado. Em Downloads: **… → Manter**. O botão azul da janela seguinte é Excluir: abra a **setinha ao lado dele → Manter mesmo assim**.
3. Abra o arquivo. Se aparecer "O Windows protegeu o computador": **Mais informações → Executar assim mesmo**.
4. O instalador tem duas telas (para quem instalar e em que pasta), sem pedir administrador. Depois: **Concluir**.
5. Na primeira abertura o Firewall do Windows pergunta sobre o MyBots: **Permitir**. É o que deixa o celular falar com o computador.

O MyBots se registra para iniciar com o Windows e depois se atualiza sozinho pelo botão "Atualizar e reiniciar".

## Conectar as IAs
No primeiro acesso, ou em **Ajustes → IAs e contas**, toque em **Conectar** na IA que você já usa. Basta uma. Uma janela preta instala o programa, sem Node.js, e o navegador abre a página de login:
- **ChatGPT** e **Claude**: entre na conta no navegador.
- **Gemini** (Antigravity): aperte **Enter** na janela preta e entre na conta Google no navegador.

O cartão mostra em que passo está. Fechou a página? **Abrir de novo**. O opencode fica em "Outras opções" e ainda precisa do Node.js.

O MyBots acha os programas pelo `PATH` do usuário e entende os atalhos `.cmd` que o npm cria. 

## O que funciona e o que não
| | Windows |
|---|---|
| Janela, bots, conversas, rotinas, sincronização, relé, celular pareado (pelo QR) | Sim |
| Codex | Só leitura e sem terminal (não há isolamento no Windows) |
| Claude Code | Comandos e escrita fora da pasta do bot pedem **cartão de aprovação** |
| Navegador dos bots | Usa o Chrome (ou o Edge) instalado; o navegador da janela é próprio |
| Controle de tela e teclado (o bot usar o mouse) | Desligado (só Linux/Hyprland) |
| Ditado por voz | Desligado |
| Avisos do sistema | Toast do Windows (feito por PowerShell; pode precisar de ajuste) |
| Atualização | Botão "Atualizar e reiniciar" na janela (baixa, instala e reinicia sozinho), pela Release `pc-latest` |

Dados: `%APPDATA%\MyBots`. Os arquivos secretos não têm o modo 600 do Linux; ficam na pasta do seu usuário.

## Roteiro de teste (marque o que falhar e anote a mensagem)
1. **Instala e abre**: o instalador roda, a janela abre, o ícone aparece na bandeja.
2. **Assistente**: lista Codex, Claude Code, Antigravity e opencode com "instalado/conectado" certo; mostra o Chrome ou o Edge; gera o QR.
3. **Sobe o nó**: `%APPDATA%\MyBots\node.log` sem erros; a janela mostra "Só neste computador".
4. **IA responde**: crie um bot, mande "oi" e veja a resposta (Codex e Claude, se os dois estiverem instalados). Se não responder, copie o `node.log`.
5. **Aprovação**: peça ao bot (Claude) para criar um arquivo ou rodar um comando; deve aparecer o cartão de aprovação.
6. **Navegador**: peça para abrir um site; confira o painel do navegador na janela.
7. **Celular**: pareie pelo QR (**Ler o QR do computador** no app) e veja os bots no celular.
8. **Reinício**: reinicie o Windows e veja se o MyBots volta sozinho para a bandeja.
9. **Fechar**: fechar a janela só esconde (a bandeja continua); "Fechar" na bandeja encerra tudo (confira no Gerenciador de Tarefas que não sobra processo).
10. **Janelas piscando**: durante o uso não deve aparecer nenhuma janela preta de console.

## VM de teste (VirtualBox)

Para reproduzir problemas do Windows sem usar o PC de casa: VM Windows 11 `mybots-windows`, controlada por `scripts/windows-vm.sh`. **Use sempre o script, nunca `VBoxManage startvm`**: a VM nasceu de um instalador autônomo que apaga o disco, e ligar com ele plugado reinstala o Windows (aconteceu em 14/11/2026). O script só liga a VM marcada como instalada, tira o DVD e fixa o boot só pelo disco; `snapshot` e `restore` guardam e voltam a VM limpa em segundos.

