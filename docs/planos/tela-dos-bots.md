# Tela só dos bots no Android

O bot que usa outros apps do celular trabalha numa tela virtual só dele; a pessoa continua usando o celular. Sem configurar nada, tudo segue como antes: o bot usa a tela da pessoa.

## Peças

| Peça | O que faz |
|---|---|
| `ScreenHelper.java` | Ajudante com a identidade shell do Android, iniciado a partir do APK do app. Cria a tela, abre apps nela e tira os quadros ao vivo. Lista curta e fixa de operações; nunca roda um comando recebido. |
| `BotScreen.kt` | O lado do app: liga e desliga o ajudante e conversa com ele em 127.0.0.1. Os dois lados provam que sabem um segredo, entregue ao ajudante pela entrada padrão. |
| `adb/` | Cliente da depuração sem fio do próprio aparelho, aproveitado do Mika (Apache 2.0, ver `docs/licencas/mika.md`). Só fala com 127.0.0.1. |
| `BotScreenPairing.kt` | Pareamento: o código de seis números é digitado numa notificação, porque a janela do Android fecha se a pessoa sair dela. |
| `MyBotsAccess.kt` | Ver, tocar, escrever e fotografar continuam com a acessibilidade, agora na tela onde o bot está. As proteções (senhas, cartões, códigos, apps proibidos, Parar) são as mesmas. |
| `supervisor/phone.mjs` | `phone.own` diz onde o bot está; `phone.frame` entrega a tela dele ao vivo. |

## Regras

- O app que está na frente da pessoa nunca é tirado dela.
- Assumir traz o app do bot para a tela da pessoa; Devolver leva de volta.
- Se o ajudante cair no meio de uma tarefa, o bot não passa para a tela da pessoa: a tarefa recebe um erro e só a próxima usa a tela dela.
- Os apps do bot ficam abertos por 15 minutos depois da tarefa.
- Depois de reiniciar o celular, a tela volta sozinha quando houver um Wi-Fi já autorizado.

## Limites

- Android 14 ou mais novo.
- Apps que proíbem captura (bancos) aparecem pretos: ficam com a pessoa, como antes.
- O mesmo app não fica aberto nas duas telas ao mesmo tempo.

## Teste

`.github/workflows/tela-bots-android.yml` roda o APK de verdade no Android 14, 15 e 16 emulados: `roteiro.mjs` (o bot e a pessoa ao mesmo tempo) e `pareamento.mjs` (ligar sem computador). Só em aparelho físico: HyperOS/Xiaomi e o som dos apps.
