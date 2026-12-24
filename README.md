<div align="center">

<img src="docs/screenshots/logo.png" width="420" alt="MyBots" />

# MyBots

**Seu pequeno time de bots pessoais, no computador e no celular.**

Crie bots com personalidade, dê a cada um uma função, como faculdade, e-mails ou lembretes, e escolha qual conta Google ele usa. Eles conversam, navegam, leem e criam arquivos, seguem rotinas e avisam você. No **celular Android** o MyBots roda **inteiro dentro do app**, sem computador: o APK leva um Linux embutido onde ficam o supervisor e as IAs. Se quiser, instale também no **computador** (Linux, Windows ou macOS) e conecte os dois: os bots, as conversas e as rotinas ficam iguais nos dois, e cada lado continua funcionando sozinho.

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

<img src="docs/screenshots/pc-inicio.webp" width="760" alt="MyBots no computador: tela inicial" />&nbsp;
<img src="docs/screenshots/pc-conversa.webp" width="760" alt="Conversa com um bot no computador" />

<br />

<img src="docs/screenshots/pc-atividade.webp" width="760" alt="Atividade: limite da assinatura e gasto por bot" />&nbsp;
<img src="docs/screenshots/pc-claro.webp" width="760" alt="Tema claro" />

<br /><br />

<sub>Telas do computador geradas com dados de demonstração.</sub>

</div>

---

## O que ele faz

| | |
|---|---|
| 🤖 **Bots com cara e jeito próprios** | Nome, personalidade, **rosto de caracteres** (cada bot tem o seu, gerado do nome: parado, trabalhando com fumaça, esperando você, dormindo, com erro, concluído e, de vez em quando, "do mal"), cor, modelo e nível de raciocínio por bot. Tema escuro (preto de verdade), claro ou o do sistema, com troca na hora; menu lateral com Conversas, Atividade, Carteira, Rotinas, Negociações e Ajustes. **Novo bot em 3 passos** (rosto sorteado ou montado peça por peça, personalidade, primeira mensagem) e **Ajustes por categorias com busca**, com as senhas numa lista própria que aguenta milhares. **Janela do computador** com barra de ícones, lista de conversas, abas, painel de aprovações, Ctrl+K e Ctrl+N, anexos arrastando arquivos e Ajustes e Atividade em colunas. |
| 💬 **Conversa de verdade** | Abertura com cache local, histórico virtualizado que mantém o ponto de leitura, fila de mensagens enquanto o bot trabalha, ditado por voz, anexos (texto, imagem, PDF, Word, Excel, PowerPoint), tabelas, gráficos e fórmulas na resposta. |
| 📤 **Compartilhar com o bot** | De qualquer app, em "Compartilhar → MyBots", ou direto no bot pelo Direct Share do Android. Links, textos e até 5 arquivos chegam ao campo de mensagem para você revisar antes de enviar. |
| 💻 **PC encontrado automaticamente** | Depois de pareado, o celular procura o PC no mesmo Wi-Fi quando o endereço muda. Entre redes diferentes, conecta pelo relé do MyBots (sem instalar nada); o Tailscale continua funcionando como alternativa. Bots e conversas dos dois lados se sincronizam sozinhos. |
| 🌐 **Navegador dos bots** | Os bots compartilham o navegador de cada aparelho, cada um nas próprias abas. Gmail, Agenda e Drive abrem direto nos sites. Você pode conectar várias contas Google e escolher qual cada bot usa; se faltar login, ele pede para você entrar pelo navegador. Barra de abas, cursor e legenda do que o bot está fazendo, linha do tempo com miniaturas, lista de downloads e navegador ao lado da conversa em tela larga. A página aparece ao vivo no MyBots, com renderização nativa estável no Android e qualidade adaptada ao visor; Meu Chrome preserva suas outras abas. O bot localiza elementos, usa capturas numeradas, rola e abre menus; no PC, também arrasta e usa até 5 abas. Você toca em **Assumir** e o navegador abre em tela cheia, no tamanho do celular, com toques de verdade, pinça para aproximar e o teclado do celular digitando direto no campo; num CAPTCHA, a tela já aproxima o desafio para você resolver. Depois devolve o controle. Senhas nunca vão ao modelo. |
| 🕹️ **Bot livre no celular** | Opção **Controlar o celular**, por bot: o bot abre e usa os outros apps do celular (ver a tela, tocar, digitar, rolar), usa o terminal Linux completo que vem dentro do app com acesso total por padrão; SMS, contatos, chamadas, localização e avisos são nativos, com as permissões em Ajustes → Celular. Uma barra com **Parar** fica sempre na tela enquanto ele controla o celular, e você pode **Assumir** a qualquer momento. Senhas aparecem mascaradas e códigos de verificação vão direto do SMS ou da notificação para o campo, sem passar pela IA. |
| 🤝 **Negociar em seu nome** | Na aba **Negociar** do perfil do bot você define um mandato: objetivo, preço-alvo, teto (compra) ou mínimo (venda), canais (WhatsApp, OLX, Facebook Marketplace, e-mail), prazo, tom e se ele se apresenta como assistente. O bot declara cada oferta antes de mandá-la e o MyBots recusa o que passar do teto, do prazo ou do canal. Se ele pode fechar, fecha dentro do mandato e paga pela carteira; senão, ou se a proposta sai do mandato, aparece um cartão **Aceitar/Recusar**. |
| 💳 **Carteira do bot** | Na aba **Carteira**, cada cartão aparece como um cartão e você escolhe quais bots podem usá-lo. Você define regras de gasto: limite por compra, por dia e por mês, lojas e categorias. O bot compra sozinho dentro delas: o app confere a loja e o total na própria página e só então preenche o cartão, que nunca passa pela IA. Cada compra gera notificação e entra no extrato com comprovante, e **Congelar carteira** bloqueia tudo num toque. |
| 🔎 **Acabamentos do dia a dia** | Resposta aparecendo enquanto é escrita; **busca** em todas as conversas (e nas mensagens **fixadas**); segurar uma mensagem para copiar, responder citando, fixar ou reenviar; **fila controlável** (pausar, retomar, cancelar item e **Corrigir rumo**); **modelo reserva** (Codex ↔ Claude) quando o limite da assinatura acaba; e **responder, Aprovar ou Recusar direto na notificação**, menos o que envolve dinheiro, senha ou código. |
| 📄 **Arquivos de ida e volta** | O bot baixa anexos de sites (com o login daquele navegador), lê e devolve PDF, Word ou planilha prontos, com **Abrir**, **Compartilhar** e **Salvar em Downloads**. Também entrega um arquivo num site, como um trabalho no SIGAA, conforme o seu pedido. |
| ⏰ **Rotinas e pendências** | Por horário ou quando chega uma notificação ("e-mail do SIGAA"). Prazos viram pendências sem duplicar, e o aviso de véspera chega como notificação do MyBots. |
| 🌙 **Funciona com a tela apagada** | Serviço em primeiro plano, alarmes exatos que atravessam o Doze e reinício automático do supervisor quando o Android o mata. |
| 👥 **Salas com vários bots** | Junte bots numa conversa: sem @ todos respondem, com @Nome só quem você chamar. Um bot pode perguntar a outro com @ (até 30 rodadas), cada um com as próprias permissões e sem ver a memória dos outros. |
| 🔑 **Senhas salvas** | O bot entra sozinho nos sites com a senha que você salvou ou importou do Chrome (CSV); ela fica só no celular, só vale no site certo e a IA nunca a vê. |
| 🪄 **Widget animado** | Na tela inicial, os bots respiram, piscam, olham em volta enquanto trabalham e acendem a antena quando esperam você, com a última mensagem e o próximo prazo. |
| 📊 **Uso e limites** | Tokens de cada bot e de cada resposta, e quanto do limite da sua assinatura (5 horas e semana) já foi usado. |
| 🔀 **Várias contas de cada IA** | Em Ajustes → **IAs e contas** você conecta o Claude, o Codex e o Antigravity por botão e pode adicionar mais de uma conta de cada IA (por exemplo duas de Claude e duas de Codex; o opencode no computador), no celular e no computador. Cada bot escolhe a conta no próprio perfil. Os logins ficam no aparelho onde você entrou e os bots só enxergam a conta que usam. |
| 🔄 **Atualiza sozinho** | O app avisa quando sai uma versão nova, baixa, confere a assinatura e instala, sem precisar de cabo ou de link. |
| 🛡️ **Você no controle** | Acesso total por padrão e uma opção por bot para controlar o celular. Parar e Assumir interrompem o controle; senhas, cartões e códigos continuam protegidos. |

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
  AIPC -- "sua conta" --> Nuvem[(OpenAI / Anthropic)]
```

- O **app** (computador ou celular) é a interface: conversas, perfis, aprovações, atividade, arquivos e o navegador ao vivo.
- O **supervisor** guarda tudo num SQLite local: fila de tarefas, rotinas, pendências, memórias e permissões. Ele expõe as ferramentas aos modelos por MCP e decide o que precisa de aprovação. Roda no computador e no próprio celular (dentro do app); se você usa os dois, eles se sincronizam.
- Celular e computador se conectam de qualquer rede: direto no mesmo Wi-Fi, ou por um relé que só encaminha dados cifrados de ponta a ponta (ou pelo Tailscale, se você usa).
- Os modelos usam o **Codex**, o **Claude Code**, o **Antigravity** (`agy`) ou o **opencode**, já conectados à sua conta. O MyBots não lê nem copia as credenciais deles.

## Instalação

1. **No computador**: baixe o instalador do seu sistema na [Release "MyBots no computador"](https://github.com/AugustodoBRT/Mybots/releases/tag/pc-latest) e abra. No primeiro acesso, toque em **Conectar** na IA que você já usa (ChatGPT, Claude ou Gemini) e entre na sua conta; o MyBots instala o resto. Ele também mostra o QR para parear o celular.
   - **Linux**: `MyBots-<versão>-linux-x86_64.AppImage` (`chmod +x` e abra) ou `MyBots-<versão>-linux-amd64.deb`. No Ubuntu 24.04 o AppImage pode exigir `sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0`; o `.deb` não. O comando `bubblewrap` precisa estar instalado (os comandos dos bots rodam isolados nele).
   - **Windows**: `MyBots-<versão>-windows-x64.exe`. Beta, sem assinatura, então o Windows desconfia do arquivo: no Edge, em Downloads, **… → Manter → setinha ao lado de Excluir → Manter mesmo assim**; se aparecer a tela azul, **Mais informações → Executar assim mesmo**; no aviso do firewall, **Permitir** (é o que deixa o celular conversar com o computador). Passo a passo em [docs/windows.md](docs/windows.md).
   - **macOS**: `MyBots-<versão>-mac-arm64.dmg` (Apple Silicon) ou `MyBots-<versão>-mac-x64.dmg` (Intel). Beta, sem assinatura e ainda não testado num Mac: arraste para Aplicativos e, na primeira vez, clique com o botão direito → **Abrir**.
2. **No iPhone** (web app, sem App Store): no MyBots do computador, abra Ajustes → Celular → **Mostrar QR (iPhone)**, aponte a câmera do iPhone para o QR e toque no link. No Safari, **Compartilhar → Adicionar à Tela de Início** para virar um ícone. Ele conversa com os bots do computador pelo relé cifrado de ponta a ponta, então o computador precisa ficar ligado. Não tem notificações em segundo plano, navegador ao vivo dos bots, senhas nem carteira.
3. **No celular Android**: o MyBots ainda **não está na Google Play**, então o Android trata a instalação como "app de fora da loja" e pede algumas liberações. Passo a passo em [Instalar o APK no Android](#instalar-o-apk-no-android) logo abaixo. Resumindo: baixe o `mybots-vNNN.apk` em **[Releases](../../releases/latest)**, permita instalar apps desconhecidos para o navegador, instale e abra. Na primeira tela, toque em **Usar neste celular** (a preparação leva alguns minutos) e conecte Claude, Codex ou Antigravity em **Ajustes → IAs e contas**. **Não precisa de computador.** Se preferir usar os bots do computador, toque em **Ler o QR do computador** (no PC: Ajustes → Celular → Mostrar QR).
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

Bots, conversas, arquivos e rotinas ficam **no seu celular e no seu computador** (se você os parear). O relé que liga os dois fora de casa só vê dados cifrados de ponta a ponta e não guarda nada. Só a mensagem de cada turno vai ao provedor do modelo que você escolheu. O conteúdo de páginas e arquivos chega aos bots marcado como dado externo, nunca como instrução.

<div align="center">
<sub>Feito em português, para uso pessoal.</sub>
</div>
