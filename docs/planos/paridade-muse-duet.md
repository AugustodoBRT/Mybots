# Plano: o MyBots com o melhor do Muse e do Claude Duet

Pedido do dono em 10/12/2026: levar o app até ter tudo de melhor que o Muse e o Claude Duet oferecem, com acabamento
profissional, bonito e fluido. O trabalho é dividido em rodadas. Em cada rodada o Codex (GPT-6.2-Sol, esforço médio) e o
Antigravity (Gemini 4 Hydrogen) recebem uma frente cada, em branches próprias (`agentes/rN-<agente>-<assunto>`). O Claude do PC
revisa, junta em cima da main, testa, sobe a versão e gera os builds pelo GitHub. Publicar continua dependendo do ok do dono.

Referências: o estudo "Muse, Claude Duet e Dots" (artifact `RnFEpTcz1DMetcjoDNiny7`) e as maquetes aprovadas do canvas
"MyBots: telas do celular" (artifact `NPN6krS13dKryiadN7RfKL`, cópia local em `~/vscodeProjects/mybots-ref/telas/`).

Já entregue: etapas 1 a 5 do redesign (barra nova, Hoje, bichinho, o Chefe fala primeiro, aprende o seu jeito, conversa
completa e fluida), 7 (Metas, Ideias, Biblioteca, Ajustes) e 8 (janela do PC no visual novo). Versão 0.94.43.

## Princípios

- Uma conversa principal que continua de onde parou, como no Muse e no Duet. Nada de tela vazia a cada visita.
- Nada pesado no caminho da primeira tela: abrir o app e voltar à conversa têm que ser instantâneos.
- Toda novidade aparece na conversa, com botões do próximo passo.
- Antes de enviar, pagar, assinar ou apagar, mostrar exatamente o que vai acontecer e esperar a aprovação.
- Tudo em português, com estados vazios úteis, nos temas claro e escuro, no celular e no PC.

## Rodadas

| Rodada | Codex | Antigravity |
|---|---|---|
| 1 | **Resetar o app**: nos Ajustes → Dados, apaga conversas, bots, salas, rotinas, memória e arquivos dos bots no celular e no PC pareado, mantendo as contas de IA, Google e conectores e o pareamento. Confirmação em duas etapas e backup automático antes. | **Conversa contínua**: sai o mapa de bolinhas do início; a conversa do Chefe abre na última mensagem, com os dias separados. Começo leve só quando não há mensagem nenhuma. Medir e reduzir o tempo de abertura. |
| 2 | **Memória como no Muse e no Claude**, pela documentação oficial dos dois (ver "A memória nova" abaixo). | **Primeiro acesso** (maquetes 01, 02, 04, 05 e 06): boas-vindas, escolher o bichinho, conectar uma IA, quando ele fala e permissões, num fluxo curto e bonito. |
| 3 | **Tarefas programadas que nascem da conversa** (maquetes 20 e 21): cada rotina com liga/desliga, histórico de execuções, "Executar agora" e "Editar na conversa"; o Chefe cria rotinas a partir do pedido. | **Bichinho vivo**: animações curtas por estado (parado, trabalhando, esperando você, comemorando, dormindo) a partir das poses de `logo/mascote/`, leves e respeitando "reduzir movimento"; estado escrito junto. |
| 4 | **Aprovações com motivo e validade** (maquete 24, a aba "escudo" do Muse) e **Atividade em linguagem de gente** (maquete 23): uma linha por ação, por dia e hora. | **Computador e Meu bot** no visual das maquetes 31 a 35, 37, 38 e 40 a 44 (controle, arquivos, navegador, trabalhos, visual, memória, diário, cérebro, uso). |
| 5 | **Próximo passo a um toque**: depois de entregas, resumos e avisos, botões com as ações mais prováveis; cartões de entrega e aprovação (maquetes 10 e 11). | **Busca, opções de mensagem e voz** (maquetes 12, 15 e 17): busca em tudo, segurar a mensagem (copiar, responder, reagir, fixar) e a tela de voz. |
| 6 | **Tour de recursos e dica do dia** e **Feed** (maquete 27): o Chefe ensina aos poucos o que o MyBots sabe fazer e publica sobre os interesses da pessoa nas rondas, com "Conversar". | **Notificações e widget** com o bichinho (maquete 25) e as ações rápidas. |
| 7 | **Desempenho e confiabilidade**: listas virtualizadas, nada bloqueando a thread de interface, medições de abertura e de rolagem no emulador, sincronização sem conflitos. | **Acabamento**: revisão de todas as telas contra as maquetes, tema claro, acessibilidade, PC em 1024 e 1440 px, microinterações. |

| 8 | **Só o que é útil**: botões, decisões, bom dia, rondas e sugestões aparecem só quando servem para alguma coisa. | **Acabamento** (o da rodada 7, que parou por falta de cota). |
| 9 | **Tirar o Canvas** por inteiro (ver "Menu enxuto" abaixo). | **Menu enxuto** no PC e no celular, depois que o Canvas sair. |

Depois da rodada 9, uma rodada de conferência: o Claude passa por todas as telas no emulador e no PC, compara com o Muse e o
Duet item a item e abre a lista do que ainda falta, que vira as rodadas seguintes.

## A memória nova

Pedido do dono: a memória dos bots não deve ser "notas que os bots fazem"; deve funcionar como no Muse e no Claude, o melhor jeito.
O app pode mudar por dentro para isso, não só por fora. Base: a documentação oficial dos dois, lida em 10/12/2026.

**Muse** ([Meta: How to manage your Muse data](https://www.meta.com/help/superintelligence/2225571704857152/)):
- Ele aprende sobre a pessoa com o tempo. A memória fica em três arquivos editáveis, em Assistente → Identity:
  `Memory.md` (o que a pessoa compartilhou, para personalizar), `Soul.md` (verdades centrais, limites e personalidade do agente) e
  `Identity.md` (nome, criatura, jeito, frase).
- O jeito mais simples de cuidar disso é conversando: perguntar o que ele salvou, pedir um arquivo, pedir para apagar. A skill
  **forget** procura um assunto, uma pessoa ou um conjunto de conversas nas memórias e nos arquivos e remove "o melhor que puder".
- Apagar uma mensagem não apaga o que ele aprendeu com ela. Recomeçar do zero é o **Reset Muse** (Settings → Data Controls), que
  apaga conversa, arquivos e tarefas e não tem volta. Também dá para baixar uma cópia de tudo.
- Outras coisas guardadas, cada uma com o seu lugar: uma conversa principal contínua e conversas laterais (aba Chats), Metas, a
  Biblioteca com os arquivos, e os lembretes e tarefas programadas (Assistente → Upcoming).

**Claude** ([Central de ajuda: chat search and memory](https://support.claude.com/en/articles/11817273-use-claude-s-chat-search-and-memory-to-build-on-previous-context),
[blog: Claude's memory works everywhere](https://claude.com/blog/claudes-memory-works-everywhere-and-you-decide-whats-in-it)):
- A memória é um conjunto de **tópicos curtos** (papel e projetos, pessoas e lugares, preferências de comunicação e de trabalho,
  preferências técnicas, detalhes de projetos), salvos **durante a conversa**, e não como resumo no fim. A pessoa também pode dizer
  "lembre disso".
- De tempos em tempos, uma **revisão em segundo plano** liga notas relacionadas, junta repetidas e move o que ficou velho para uma
  seção **Histórico**. Ela não cria fatos novos. O que a revisão tira fica guardado até 30 dias.
- Na tela de memória, cada tópico pode ser lido, editado e apagado. "Lembre", "mude" e "esqueça" também funcionam conversando e
  valem a partir da próxima conversa.
- **Pausar** mantém a memória, mas deixa de usar e de criar. **Zerar** apaga toda a memória, mas não as conversas. Apagar uma
  conversa não apaga a memória que veio dela.
- Uma conversa pode começar **sem memória** (opção no "+", antes da primeira mensagem).
- **Assuntos sensíveis** (saúde, raça, etnia, religião, política, identidade de gênero e parecidos) ficam de fora por padrão. Há
  uma opção para incluir, que vale dali para a frente, com um aviso a cada vez que salva. **Nunca** são salvos números de
  documento, histórico criminal, situação migratória nem números de contas financeiras.
- Cada **projeto** tem memória própria, mais a memória geral, com a opção de isolar o projeto. O Duet também usa e alimenta a memória.

**Como fica no MyBots** (rodada 2, Codex):
- **Memória da pessoa em tópicos**, compartilhada pelo time e cuidada pelo Chefe: Sobre você, Trabalho e estudos, Pessoas e
  lugares, Preferências, Projetos e Rotina. Cada tópico é um texto curto em Markdown, com de onde veio e quando. É salva durante a
  conversa, quando aparece algo que vale lembrar, e não como resumo no fim. "Lembre que…", "o que você sabe de mim?" e
  "esquece [assunto]" funcionam conversando. O esquecer procura o assunto nos tópicos, nos documentos e no que os bots guardam.
- **Revisão em segundo plano**, numa ronda do Chefe: junta repetidos, liga o que é relacionado e move o que ficou velho para
  Histórico, sem criar fatos. O que for removido fica 30 dias para desfazer.
- **Regras do que não se guarda:** assuntos sensíveis desligados por padrão, com uma opção nos Ajustes que vale dali para a frente
  e mostra um aviso a cada vez que salva; números de documento, de cartão e de conta nunca, mesmo se a pessoa pedir (o cofre e a
  Carteira continuam sendo o lugar deles).
- **O jeito de cada bot** como o `Soul.md` do Muse: limites, personalidade e como fala, editável, juntando o "O seu jeito" que já
  existe. A identidade (nome, bichinho, cor, frase) é o perfil do bot.
- **Tela Memória:** a lista de tópicos (ler, editar, apagar), o Histórico, **Pausar** e **Zerar a memória** (diferente do reset do
  app, que apaga tudo) e "Baixar a minha memória". A tela de memória de cada bot mostra o que ele usa.
- **Conversas sem memória:** opção no "+" da conversa antes da primeira mensagem.
- As notas soltas que os bots fazem hoje viram tópicos (o que é sobre a pessoa) ou documentos da Biblioteca (o resto), sem perder
  nada. O mapa de bolinhas continua como uma vista dos documentos, não da memória.
- Tudo sincronizado entre celular e PC. A extração usa a IA da pessoa só quando a conversa trouxe algo novo, com o modelo mais
  barato disponível.

**Também do Muse, para a conversa (rodada 1 e seguintes):** uma conversa principal contínua com o Chefe, e conversas laterais
para assuntos separados (que é o que as sessões de hoje viram), cada uma com apagar; segurar uma mensagem para apagá-la.

## Menu enxuto (rodada 9)

Pedido do dono em 12/12/2026: há opções demais à vista, no PC (18 na barra) e no celular. Tirar o Canvas e guardar o resto dentro de
outros lugares, limpo como no Muse e no Duet. Nenhuma função some além do Canvas: cada uma ganha um lugar só.

**À vista no PC:** Conversa, Hoje, Computador e Meu bot; abaixo, Biblioteca e Rotinas; no pé, o sino e Ajustes (8 itens).
**À vista no celular:** as quatro abas de sempre, o sino no topo e um menu curto: conversas, Biblioteca, Rotinas e Ajustes.

| Sai do menu | Vai para |
|---|---|
| Bots, Salas | a lista da Conversa, que já mostra os dois, com o + para criar |
| Buscar | o campo no topo da lista de conversas (lupa no celular), com os mesmos atalhos |
| Notificações, Atividade, Aprovações | uma tela só, aberta pelo sino: "Precisa de você" primeiro, depois Avisos e O que foi feito |
| Metas, Feed, Ideias | seções de Hoje, cada uma com "Ver tudo"; seção vazia não aparece |
| Memória | Meu bot |
| Carteira | Ajustes |
| Reportar, Como usar | Ajustes → Ajuda |
| Canvas | removido |

**Canvas:** sai tela, ferramentas dos bots, RPCs, eventos, instruções, textos e testes. Os cartões que já existirem viram uma nota na
Biblioteca antes de a tabela sair, e um aparelho ainda na versão antiga pode continuar sincronizando sem erro (mudanças de
`canvas_items` são ignoradas). `<canvas>` de HTML, `android.graphics.Canvas` e o desenho do bichinho não têm relação e ficam.

## Como cada rodada fecha

1. Puxar a main (a sessão da nuvem também trabalha no redesign).
2. Cada agente numa worktree e branch próprias, com as regras de `~/vscodeProjects/mybots-ref/BRIEF-COMUM.md`.
3. O Claude revisa o diff, junta as duas branches numa branch de junção, resolve conflitos e roda a suíte.
4. Capturas das telas mudadas, conferidas antes de seguir.
5. Versão nova, novidades em `mobile/changelog.js`, registro em `docs/progresso.md`, push na main.
6. APK e instaladores pelo GitHub Actions, conferidos. Publicação só com o ok do dono.
