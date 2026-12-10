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
| 2 | **Memória como no Muse e no Claude** (ver "A memória nova" abaixo). | **Primeiro acesso** (maquetes 01, 02, 04, 05 e 06): boas-vindas, escolher o bichinho, conectar uma IA, quando ele fala e permissões, num fluxo curto e bonito. |
| 3 | **Tarefas programadas que nascem da conversa** (maquetes 20 e 21): cada rotina com liga/desliga, histórico de execuções, "Executar agora" e "Editar na conversa"; o Chefe cria rotinas a partir do pedido. | **Bichinho vivo**: animações curtas por estado (parado, trabalhando, esperando você, comemorando, dormindo) a partir das poses de `logo/mascote/`, leves e respeitando "reduzir movimento"; estado escrito junto. |
| 4 | **Aprovações com motivo e validade** (maquete 24, a aba "escudo" do Muse) e **Atividade em linguagem de gente** (maquete 23): uma linha por ação, por dia e hora. | **Computador e Meu bot** no visual das maquetes 31 a 35, 37, 38 e 40 a 44 (controle, arquivos, navegador, trabalhos, visual, memória, diário, cérebro, uso). |
| 5 | **Próximo passo a um toque**: depois de entregas, resumos e avisos, botões com as ações mais prováveis; cartões de entrega e aprovação (maquetes 10 e 11). | **Busca, opções de mensagem e voz** (maquetes 12, 15 e 17): busca em tudo, segurar a mensagem (copiar, responder, reagir, fixar) e a tela de voz. |
| 6 | **Tour de recursos e dica do dia** e **Feed** (maquete 27): o Chefe ensina aos poucos o que o MyBots sabe fazer e publica sobre os interesses da pessoa nas rondas, com "Conversar". | **Notificações e widget** com o bichinho (maquete 25) e as ações rápidas. |
| 7 | **Desempenho e confiabilidade**: listas virtualizadas, nada bloqueando a thread de interface, medições de abertura e de rolagem no emulador, sincronização sem conflitos. | **Acabamento**: revisão de todas as telas contra as maquetes, tema claro, acessibilidade, PC em 1024 e 1440 px, microinterações. |

Depois da rodada 7, uma rodada de conferência: o Claude passa por todas as telas no emulador e no PC, compara com o Muse e o
Duet item a item e abre a lista do que ainda falta, que vira as rodadas seguintes.

## A memória nova

Pedido do dono: a memória dos bots não deve ser "notas que os bots fazem"; deve funcionar como no Muse e no Claude, o melhor jeito.
O app pode mudar por dentro para isso, não só por fora.

Como os dois fazem (pesquisado em 10/12/2026, em guias de terceiros; o Duet usa a memória da conta Claude):
- **Muse**: arquivos editáveis do agente: *Soul* (o jeito dele, limites, como fala), *Identity* (nome, aparência) e *Memory*
  (fatos sobre a pessoa). A pessoa edita, apaga ou pede na conversa para lembrar, mudar ou esquecer. Fontes:
  [agent-tune](https://agent-tune.com/guides/meta-muse-characters), [agentwikis](https://agentwikis.com/wiki/muse/wiki/concepts/memory-and-personality.md),
  [itechguides](https://www.itechguides.com/meta-muse-memory-what-it-keeps-and-how-to-manage-it/).
- **Claude**: depois de cada conversa extrai o que importa (papel, preferências, projetos) e guarda um resumo, não a conversa;
  agrupado por assunto, editável e apagável; dá para pausar ou zerar; "lembre disso" e "esqueça aquilo" funcionam conversando.
  Fontes: [cognee](https://www.cognee.ai/claude-memory), [Syracuse ITS](https://its.syr.edu/claude-has-a-memory-heres-how-to-use-it/),
  [ai-toolbox](https://www.ai-toolbox.co/claude-management-and-productivity/claude-memory-how-it-works-2026).

Como fica no MyBots:
- **Uma memória sobre a pessoa, compartilhada pelo time** (o Chefe cuida; os outros bots leem o que for do assunto deles):
  fatos curtos agrupados por assunto (Sobre você, Trabalho e estudos, Preferências, Pessoas, Projetos, Rotina), cada um com de onde
  veio e quando. Extraída **depois** das conversas (resumo, não transcrição), sem a pessoa pedir; "lembre que…", "esquece isso"
  e "o que você sabe de mim?" funcionam conversando.
- **O jeito de cada bot** (como o Soul do Muse): o que ele faz e como fala, juntando o "O seu jeito" que já existe.
- **Tela Memória** com os assuntos e os fatos, editar e apagar com um toque, pausar a memória e zerar a memória (separado do reset
  do app). As notas viram documentos da Biblioteca, não "memória".
- Migração: as lembranças e notas atuais viram fatos e documentos, sem perder nada; sincronizado entre celular e PC.
- Cuidado com custo: a extração usa a IA da pessoa só quando a conversa teve algo novo, com o modelo mais barato disponível.

## Como cada rodada fecha

1. Puxar a main (a sessão da nuvem também trabalha no redesign).
2. Cada agente numa worktree e branch próprias, com as regras de `~/vscodeProjects/mybots-ref/BRIEF-COMUM.md`.
3. O Claude revisa o diff, junta as duas branches numa branch de junção, resolve conflitos e roda a suíte.
4. Capturas das telas mudadas, conferidas antes de seguir.
5. Versão nova, novidades em `mobile/changelog.js`, registro em `docs/progresso.md`, push na main.
6. APK e instaladores pelo GitHub Actions, conferidos. Publicação só com o ok do dono.
