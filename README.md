<div align="center">

<img src="docs/screenshots/logo.png" width="420" alt="MyBots" />

# MyBots

**Seu bot pessoal e a equipe dele, no celular e no computador.**

Converse com o Chefe em português e peça o que precisa: pesquisar, organizar prazos, ler e criar arquivos, usar sites e até outros apps do celular. Ele resolve sozinho ou chama os ajudantes. No **Android** o MyBots roda **inteiro dentro do app**, sem computador. Se quiser, instale também no **Linux, Windows ou macOS** e pareie os dois: bots, conversas e rotinas ficam iguais, e cada aparelho continua funcionando sozinho.

Ele usa a conta de IA que você já tem: Claude, ChatGPT ou Gemini.

![Android](https://img.shields.io/badge/Android-14%2B-7EE2B8?style=flat-square&logo=android&logoColor=white&labelColor=12161E)
![React Native](https://img.shields.io/badge/React%20Native-Expo%20SDK%2057-8AB6FF?style=flat-square&logo=react&logoColor=white&labelColor=12161E)
![Node](https://img.shields.io/badge/Supervisor-Node%20%2B%20SQLite-C2A5FF?style=flat-square&logo=nodedotjs&logoColor=white&labelColor=12161E)
![Celular](https://img.shields.io/badge/Roda%20direto-no%20celular-FFB38A?style=flat-square&logo=android&logoColor=white&labelColor=12161E)

**Últimas versões:**
[![Android](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fapi.github.com%2Frepos%2FAugustodoBRT%2FMybots%2Freleases%2Flatest&query=%24.name&label=Android&cacheSeconds=300&style=flat-square&color=7EE2B8&logo=android&logoColor=white&labelColor=12161E)](https://github.com/AugustodoBRT/Mybots/releases/latest)
[![Linux](https://img.shields.io/badge/dynamic/yaml?url=https%3A%2F%2Fgithub.com%2FAugustodoBRT%2FMybots%2Freleases%2Fdownload%2Fpc-latest%2Flatest-linux.yml&query=%24.version&label=Linux&cacheSeconds=300&style=flat-square&color=8AB6FF&logo=linux&logoColor=white&labelColor=12161E)](https://github.com/AugustodoBRT/Mybots/releases/tag/pc-latest)
[![Windows](https://img.shields.io/badge/dynamic/yaml?url=https%3A%2F%2Fgithub.com%2FAugustodoBRT%2FMybots%2Freleases%2Fdownload%2Fpc-latest%2Flatest.yml&query=%24.version&label=Windows&cacheSeconds=300&style=flat-square&color=8AB6FF&logo=windows&logoColor=white&labelColor=12161E)](https://github.com/AugustodoBRT/Mybots/releases/tag/pc-latest)
[![macOS](https://img.shields.io/badge/dynamic/yaml?url=https%3A%2F%2Fgithub.com%2FAugustodoBRT%2FMybots%2Freleases%2Fdownload%2Fpc-latest%2Flatest-mac.yml&query=%24.version&label=macOS&cacheSeconds=300&style=flat-square&color=8AB6FF&logo=apple&logoColor=white&labelColor=12161E)](https://github.com/AugustodoBRT/Mybots/releases/tag/pc-latest)

| Sistema | Baixar | Atualização |
|---|---|---|
| 📱 **Android** | [APK na Release mais recente](https://github.com/AugustodoBRT/Mybots/releases/latest) · ainda fora da Google Play, veja [como instalar](#instalar-o-apk-no-android) | o app avisa e atualiza sozinho |
| 🐧 **Linux** | [AppImage ou .deb](https://github.com/AugustodoBRT/Mybots/releases/tag/pc-latest) | botão "Atualizar e reiniciar" (AppImage) |
| 🪟 **Windows** | [Instalador .exe](https://github.com/AugustodoBRT/Mybots/releases/tag/pc-latest) | botão "Atualizar e reiniciar" |
| 🍎 **macOS** | [.dmg (Apple Silicon ou Intel)](https://github.com/AugustodoBRT/Mybots/releases/tag/pc-latest) | o botão abre a página de download |
| 🍏 **iPhone** | [Abrir o web app](https://mybots-rele.duckdns.org/) (pareie pelo QR do computador) | atualiza sozinho: é uma página |

<sub>As versões acima (e os links) são lidas direto das Releases, então se atualizam sozinhas a cada lançamento.</sub>

<br />

<img src="docs/screenshots/leiame-pc-conversa.webp" width="860" alt="Conversa com o Chefe no computador, com a equipe à esquerda e o painel do bot à direita" />

<br /><br />

<img src="docs/screenshots/leiame-cel-conversa.webp" width="205" alt="Conversa no celular" />&nbsp;
<img src="docs/screenshots/leiame-cel-hoje.webp" width="205" alt="Tela Hoje no celular, com prazos e rotinas" />&nbsp;
<img src="docs/screenshots/leiame-cel-menu.webp" width="205" alt="Menu do celular com os bots" />&nbsp;
<img src="docs/screenshots/leiame-cel-meu-bot.webp" width="205" alt="Tela Meu bot no celular" />

<br /><br />

<img src="docs/screenshots/leiame-pc-hoje.webp" width="425" alt="Tela Hoje no computador" />&nbsp;
<img src="docs/screenshots/leiame-pc-meu-bot.webp" width="425" alt="Tela Meu bot no computador" />

<br /><br />

<sub>Telas da versão 0.94.56, com dados de demonstração.</sub>

</div>

---

## O que ele faz

**O bot e a equipe**

- **O Chefe é o seu bot principal.** Você conversa com ele, e ele responde ou monta a equipe: cria os ajudantes, escolhe o modelo de cada um, acompanha e entrega o resultado.
- **Um bichinho com corpo de verdade.** Respira, acena, digita e cochila conforme o que está fazendo. Descreva como quer que ele seja, e o ChatGPT conectado desenha.
- **Aprende o seu jeito.** O tom vem das conversas com você, e o que ele anotou pode ser visto e apagado.
- **Memória por assunto.** Diga "lembre que…" ou "esquece isso". Cada lembrança pode ser editada ou apagada, e o que a revisão automática mudar pode ser desfeito por 30 dias. Assuntos sensíveis ficam de fora, a não ser que você ligue.

**O dia a dia**

- **Ele fala primeiro quando vale a pena.** Resumo da manhã, rondas durante o dia e horário de silêncio, tudo com botão para ligar e desligar.
- **Rotinas que nascem da conversa.** "Me lembra do aluguel toda sexta às 9" vira um cartão para confirmar.
- **Tela Hoje.** O que espera a sua decisão, prazos, rotinas, metas, ideias e o Feed do Chefe.
- **Biblioteca.** Arquivos, imagens, entregas e notas num lugar só.
- **Conversas por assunto e salas.** Separe um tema da conversa principal ou junte vários bots na mesma sala.
- **Arquivos de ida e volta.** O bot lê e cria PDF, Word, Excel e PowerPoint, baixa anexos de sites e envia arquivos a pedido.

**Mãos na massa**

- **Navegador próprio.** O bot entra nos sites com a conta que você escolher, e você assiste ao vivo. Se travar num CAPTCHA ou login, toque em **Assumir** e depois devolva.
- **Controlar o celular.** Com a opção ligada no perfil do bot, ele abre e usa os outros apps do Android. O bot que trabalha no computador também controla o celular pareado.
- **Tela só dos bots.** O bot usa os apps numa tela separada enquanto você continua usando o celular. Dá para assistir pela conversa, no celular ou no PC, e parar quando quiser.
- **Trabalhos longos em segundo plano.** Um download ou uma compilação continua rodando, e o bot volta quando termina.
- **Negociar e pagar com limites.** Você define teto, prazo e canais da negociação, e quanto cada bot pode gastar na Carteira. O app recusa o que passar disso, e **Congelar carteira** bloqueia tudo.

**Você no controle**

- **Aprovações claras.** Antes de enviar um e-mail, por exemplo, o bot mostra o texto inteiro para você enviar, recusar ou pedir mudança, até pela notificação.
- **Senhas e cartões fora da IA.** O app preenche direto na página certa, e o modelo nunca vê.
- **Várias contas de IA.** Conecte Claude, ChatGPT (Codex) e Gemini (Antigravity) com um botão, mais de uma conta de cada. No computador também há o opencode. Se o limite de uma acabar, o app avisa quando volta e oferece outra.
- **Uso à vista.** Quanto cada bot gastou e quanto resta do limite da assinatura.

## Como funciona

```mermaid
flowchart LR
  subgraph Computador
    Win["Janela do MyBots<br/>(Electron)"]
    SupPC["Supervisor<br/>Node + SQLite"]
    Node["Nó do computador<br/>(arquivos, navegador, comandos)"]
    AIPC["Codex, Claude Code,<br/>Antigravity ou opencode"]
  end
  subgraph Celular
    App["App MyBots<br/>(React Native)"]
    SupCel["Supervisor no celular<br/>(Linux embutido no app)"]
  end
  Win <--> SupPC
  SupPC <--> Node
  Node --> AIPC
  App <-- "canal cifrado de ponta a ponta<br/>direto ou pelo relé" --> Node
  App --- SupCel
  SupPC <-- "sincronização" --> SupCel
  AIPC -- "sua conta" --> Nuvem[(OpenAI / Anthropic / Google)]
```

- O **app** (computador ou celular) é a interface: conversas, perfis, aprovações, atividade, arquivos e o navegador ao vivo.
- O **supervisor** guarda tudo num SQLite local: fila de tarefas, rotinas, pendências, memórias e permissões. Ele expõe as ferramentas aos modelos por MCP e decide o que precisa de aprovação. Roda no computador e no próprio celular (dentro do app); se você usa os dois, eles se sincronizam.
- Celular e computador se conectam de qualquer rede: direto no mesmo Wi-Fi, ou por um relé que só encaminha dados cifrados de ponta a ponta.
- Os modelos usam o **Codex**, o **Claude Code**, o **Antigravity** (`agy`) ou o **opencode**, já conectados à sua conta. O MyBots não lê nem copia as credenciais deles.

## Instalação

1. **No computador**: baixe o instalador do seu sistema na [Release "MyBots no computador"](https://github.com/AugustodoBRT/Mybots/releases/tag/pc-latest) e abra. No primeiro acesso, toque em **Conectar** na IA que você já usa (ChatGPT, Claude ou Gemini) e entre na sua conta; o MyBots instala o resto. Ele também mostra o QR para parear o celular.
   - **Linux**: `MyBots-<versão>-linux-x86_64.AppImage` (`chmod +x` e abra) ou `MyBots-<versão>-linux-amd64.deb`. No Ubuntu 24.04 o AppImage pode exigir `sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0`; o `.deb` não. O comando `bubblewrap` precisa estar instalado (os comandos dos bots rodam isolados nele).
   - **Windows**: `MyBots-<versão>-windows-x64.exe`. Beta, sem assinatura, então o Windows desconfia do arquivo: no Edge, em Downloads, **… → Manter → setinha ao lado de Excluir → Manter mesmo assim**; se aparecer a tela azul, **Mais informações → Executar assim mesmo**; no aviso do firewall, **Permitir** (é o que deixa o celular conversar com o computador). Passo a passo em [docs/windows.md](docs/windows.md).
   - **macOS**: `MyBots-<versão>-mac-arm64.dmg` (Apple Silicon) ou `MyBots-<versão>-mac-x64.dmg` (Intel). Beta, sem assinatura e ainda não testado num Mac: arraste para Aplicativos e, na primeira vez, clique com o botão direito → **Abrir**.
2. **No iPhone** (web app, sem App Store): no MyBots do computador, abra Ajustes → Dispositivos → **Mostrar QR (iPhone)**, aponte a câmera do iPhone para o QR e toque no link. No Safari, **Compartilhar → Adicionar à Tela de Início** para virar um ícone. Ele conversa com os bots do computador pelo relé cifrado de ponta a ponta, então o computador precisa ficar ligado. Não tem notificações em segundo plano, navegador ao vivo dos bots, senhas nem carteira.
3. **No celular Android**: o MyBots ainda **não está na Google Play**, então o Android trata a instalação como "app de fora da loja" e pede algumas liberações. Passo a passo em [Instalar o APK no Android](#instalar-o-apk-no-android) logo abaixo. Resumindo: baixe o `mybots-vNNN.apk` em **[Releases](../../releases/latest)**, permita instalar apps desconhecidos para o navegador, instale e abra. Na primeira tela, toque em **Usar neste celular** (a preparação leva alguns minutos) e conecte Claude, Codex ou Antigravity em **Ajustes → IAs e contas**. **Não precisa de computador.** Se preferir usar os bots do computador, toque em **Ler o QR do computador** (no PC: Ajustes → Dispositivos → Mostrar QR).
4. **Atualizações**: no computador e no Android aparece "Nova versão · Atualizar e reiniciar" e um clique baixa, instala e reinicia sozinho. No computador isso vale para o **Windows** e o **AppImage do Linux**; no **.deb** e no **macOS** (sem assinatura) o botão abre a página de download.

O celular funciona sozinho (**Usar só neste celular**, em Ajustes). Só se você escolher usar os bots do computador é que ele precisa ficar ligado (o MyBots fica na bandeja). No celular, o opencode ainda não está disponível.

### Instalar o APK no Android

O app exige **Android 14 ou mais novo** e um celular **ARM64** (praticamente todos os atuais) e não passa pela Google Play, então o Android e o Play Protect podem barrar. Siga nesta ordem:

1. **Baixe o APK** pelo navegador do próprio celular: abra [Releases](../../releases/latest) e toque em `mybots-vNNN.apk` (o arquivo `.sha256` ao lado serve só para conferir a integridade; os outros arquivos da release não são necessários).
2. **Permita instalar apps desconhecidos.** Ao abrir o arquivo, o Android avisa que a instalação está bloqueada: toque em **Configurações** e ligue **Permitir desta fonte** para o app que você usou (Chrome, Arquivos etc.). Se o aviso não aparecer, vá em Configurações → Apps → Acesso especial → **Instalar apps desconhecidos**. Em alguns aparelhos (Xiaomi/POCO, Samsung) o nome muda um pouco.
3. **Instale.** Se o **Play Protect** mostrar "App bloqueado para proteger seu dispositivo" ou "Instalar mesmo assim", escolha **Mais detalhes → Instalar mesmo assim**. O MyBots pede permissões sensíveis (acesso a notificações, controle do celular, etc.) e por isso o aviso aparece.
4. **Se o Android bloquear de vez** (sem a opção de instalar mesmo assim; acontece com a proteção reforçada contra fraude, comum no Brasil), há dois caminhos:
   - desligue o Play Protect **só durante a instalação**: Play Store → seu perfil → **Play Protect** → engrenagem → desative *Analisar apps com o Play Protect*, instale e ligue de novo; ou
   - instale pelo computador com o `adb` (USB ou depuração por Wi-Fi): `adb install -r mybots-vNNN.apk` (precisa do [platform-tools](https://developer.android.com/tools/releases/platform-tools) e da depuração USB ligada em Opções do desenvolvedor). Instalações por adb não passam por esse bloqueio.
5. **Abra o app** e conceda as permissões que ele pedir (notificações, etc.). Depois toque em **Usar neste celular** e conecte uma IA em Ajustes → IAs e contas. Só toque em **Ler o QR do computador** se quiser parear com o PC.

Depois da primeira instalação, as **atualizações são pelo próprio app** ("Nova versão · Atualizar e reiniciar"), que baixa, confere a assinatura e instala por cima, sem repetir esse caminho. Atualizar mantém seus bots e conversas; não desinstale antes.

> Guias detalhados: [MyBots no celular](docs/celular.md) · [MyBots no computador](docs/computador.md) · [Windows](docs/windows.md) · [conectar o Gmail e contas Google](docs/conectar-gmail.md)

## Celular e computador juntos

- **Cada um funciona sozinho**: o MyBots do PC tem os próprios bots, conversas e rotinas e responde com o celular desligado. E o celular funciona sem o PC (Linux embutido no app).
- **Sincroniza sozinho**: bots, conversas, memória, salas, rotinas, pendências, ajustes e arquivos (até 20 MB) se juntam nos dois sentidos quando os dois estão ligados. Se os dois mudarem a mesma coisa, vale a versão mais recente e o aviso aparece em Atividade. Permissões, senhas e cartões ficam em cada aparelho.
- **Limites conhecidos**: redes que bloqueiam portas incomuns (faculdade, empresa) podem barrar o relé; arquivos acima de 20 MB ficam onde foram criados; rotinas rodam em um aparelho só. Detalhes em [docs/computador.md](docs/computador.md) e [docs/PLANO-SYNC.md](docs/PLANO-SYNC.md).

## Desenvolvimento

```bash
npm ci --prefix supervisor          # dependências do supervisor
npm install --prefix mobile         # dependências do app
npm test                            # testes (IAs simuladas, não gastam a sua assinatura)
scripts/build-apk.sh --offline      # APK ARM64 para o celular
# o instalador do computador sai pela CI (.github/workflows/desktop.yml)
```

Para testar num emulador com o supervisor de verdade, veja [scripts/emulator/README.md](scripts/emulator/README.md). O Linux embutido do APK está em [scripts/runtime/README.md](scripts/runtime/README.md).

| Documento | Conteúdo |
|---|---|
| [docs/desenvolvimento.md](docs/desenvolvimento.md) | Mapa do repositório, como preparar, testar, compilar e publicar |
| [docs/celular.md](docs/celular.md) | MyBots no celular: modos de uso, permissões, bateria e atualização |
| [docs/computador.md](docs/computador.md) | MyBots no computador: instalar, parear, relé, sincronização, navegador e controle de tela |
| [docs/supervisor.md](docs/supervisor.md) | Protocolo, recuperação e dados do supervisor |
| [docs/seguranca.md](docs/seguranca.md) | Modelo de segurança e permissões |
| [docs/progresso.md](docs/progresso.md) | Histórico de cada versão e o que foi validado |
| [docs/PLANO-DESENVOLVIMENTO.md](docs/PLANO-DESENVOLVIMENTO.md) · [docs/PLANO-DISTRIBUICAO.md](docs/PLANO-DISTRIBUICAO.md) | Planos de etapas (registro histórico: relé com TLS, instaladores e web app do iPhone já foram feitos) |

## Privacidade

Bots, conversas, arquivos e rotinas ficam **no seu celular e, se você parear, no seu computador**. O relé que liga os dois fora de casa só vê dados cifrados de ponta a ponta e não guarda nada. Só a mensagem de cada turno vai ao provedor do modelo que você escolheu. O conteúdo de páginas e arquivos chega aos bots marcado como dado externo, nunca como instrução.

<div align="center">
<sub>Feito em português, para uso pessoal.</sub>
</div>
