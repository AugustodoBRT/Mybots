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
| 2 | **Tarefas programadas que nascem da conversa** (maquetes 20 e 21): cada rotina com liga/desliga, histórico de execuções, "Executar agora" e "Editar na conversa"; o Chefe cria rotinas a partir do pedido. | **Primeiro acesso** (maquetes 01, 02, 04, 05 e 06): boas-vindas, escolher o bichinho, conectar uma IA, quando ele fala e permissões, num fluxo curto e bonito. |
| 3 | **Aprovações com motivo e validade** (maquete 24, a aba "escudo" do Muse) e **Atividade em linguagem de gente** (maquete 23): uma linha por ação, por dia e hora. | **Bichinho vivo**: animações curtas por estado (parado, trabalhando, esperando você, comemorando, dormindo) a partir das poses de `logo/mascote/`, leves e respeitando "reduzir movimento"; estado escrito junto. |
| 4 | **Próximo passo a um toque**: depois de entregas, resumos e avisos, botões com as ações mais prováveis; cartões de entrega e aprovação (maquetes 10 e 11). | **Computador e Meu bot** no visual das maquetes 31 a 35, 37, 38 e 40 a 44 (controle, arquivos, navegador, trabalhos, visual, memória, diário, cérebro, uso). |
| 5 | **Tour de recursos e dica do dia**: o Chefe ensina, aos poucos, o que o MyBots sabe fazer (como o "tour de recursos" do Muse), sem repetir e respeitando o silêncio. | **Busca, opções de mensagem e voz** (maquetes 12, 15 e 17): busca em tudo, segurar a mensagem (copiar, responder, reagir, fixar) e a tela de voz. |
| 6 | **Feed** (maquete 27): publicações sobre os interesses da pessoa, escritas pelo Chefe nas rondas, com "Conversar"; instruções do feed em texto livre. | **Notificações e widget** com o bichinho (maquete 25) e as ações rápidas. |
| 7 | **Desempenho e confiabilidade**: listas virtualizadas, nada bloqueando a thread de interface, medições de abertura e de rolagem no emulador, sincronização sem conflitos. | **Acabamento**: revisão de todas as telas contra as maquetes, tema claro, acessibilidade, PC em 1024 e 1440 px, microinterações. |

Depois da rodada 7, uma rodada de conferência: o Claude passa por todas as telas no emulador e no PC, compara com o Muse e o
Duet item a item e abre a lista do que ainda falta, que vira as rodadas seguintes.

## Como cada rodada fecha

1. Puxar a main (a sessão da nuvem também trabalha no redesign).
2. Cada agente numa worktree e branch próprias, com as regras de `~/vscodeProjects/mybots-ref/BRIEF-COMUM.md`.
3. O Claude revisa o diff, junta as duas branches numa branch de junção, resolve conflitos e roda a suíte.
4. Capturas das telas mudadas, conferidas antes de seguir.
5. Versão nova, novidades em `mobile/changelog.js`, registro em `docs/progresso.md`, push na main.
6. APK e instaladores pelo GitHub Actions, conferidos. Publicação só com o ok do dono.
