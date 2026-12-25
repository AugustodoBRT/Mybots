// O que mudou em cada versão, do mais novo para o mais antigo. Depois de atualizar, o app mostra uma vez as versões que a pessoa
// ainda não viu. A primeira entrada precisa ser a versão do app (versionName): um teste confere a cada entrega.
// kind: 'novo' (algo que não existia), 'melhoria' (algo que ficou melhor) ou 'correcao' (algo que estava errado).
export const CHANGELOG = [
  { version: '0.94.56', date: '2026-12-25', items: [
    ['novo', 'Um bot que trabalha no MyBots do computador também controla o celular pareado. Vale a opção Controlar o celular do perfil dele, e Parar e Assumir funcionam nos dois aparelhos.'],
    ['melhoria', 'O painel e o perfil do bot viraram um só, no computador e no celular: Atividade, Aprovações e Perfil, com o personagem dele no topo e cada ajuste em sua página.'],
    ['correcao', 'Voltar na tela dos bots funciona em celulares que recusam esse comando, como os da Xiaomi: o bot usa o botão de voltar do próprio app.'],
    ['correcao', 'A conversa abre no fim quando as mensagens novas cabem na tela, sem cortar a última.']
  ] },
  { version: '0.94.55', date: '2026-12-25', items: [
    ['novo', 'Tela só dos bots no Android 14 ou mais novo: o bot usa outros apps numa tela separada e você continua usando o celular. Para ligar, abra Ajustes, Permissões, Tela só dos bots e siga os três passos. Não precisa de computador.'],
    ['novo', 'Veja a tela do bot ao vivo pela conversa. Assumir traz o app para a sua tela, e Devolver leva de volta para o bot.'],
    ['correcao', 'O bot lê a tela como ela está agora, mesmo logo depois de rolar uma lista.'],
    ['novo', 'A janela do PC mostra quando um bot está usando o celular pareado, com a tela dele ao vivo e o botão Parar.'],
    ['correcao', 'O campo de escrever cresce com a mensagem, para você ler tudo antes de enviar.'],
    ['correcao', 'Quando o controle do celular está desligado, o bot explica onde ligar em vez de sugerir cabo e programas.']
  ] },
  { version: '0.94.54', date: '2026-12-24', items: [
    ['melhoria', 'Conectar uma IA no computador ficou com um botão só: toque em Conectar e entre na sua conta. O MyBots instala o que falta, sem precisar do Node.js, e mostra em que passo está.'],
    ['melhoria', 'Fechou a página de login sem querer? O botão "Abrir de novo" abre outra.'],
    ['correcao', 'O MyBots só diz que você está sem internet quando está mesmo. Falta de login, limite de uso, serviço fora do ar e bloqueio de antivírus agora aparecem com o nome certo.'],
    ['correcao', 'Se a internet cair, a conta que você já conectou continua como Pronto, sem pedir para entrar de novo.'],
    ['melhoria', 'Se a internet cair no meio de uma resposta, o bot avisa e continua quando ela volta.'],
    ['correcao', 'No Windows, a página de login do Claude abre também quando o MyBots iniciou junto com o computador.'],
    ['correcao', 'O aviso de que um bot terminou agora fica no lugar certo da conversa e sobe com ela, em vez de ficar preso embaixo.'],
    ['correcao', 'O Chefe sempre volta com o resultado, mesmo quando a tarefa passa várias vezes entre os bots.'],
    ['correcao', 'Depois de fechar e abrir o app, uma resposta antiga não fica mais repetida no fim da conversa.'],
    ['correcao', 'No Windows, os bots leem os seus arquivos com os acentos certos.'],
    ['correcao', 'Enquanto o bot trabalha, o passo aparece com um nome fácil de entender, sem códigos nem caminhos do Windows.'],
    ['correcao', 'No computador, abrir o MyBots não mostra mais avisos de erro enquanto ele ainda está ligando.'],
    ['correcao', 'Quem acabou de instalar vai direto para as boas-vindas, sem uma tela de erro e sem as novidades antes.']
  ] },
  { version: '0.94.53', date: '2026-12-23', items: [
    ['correcao', 'O bot, o menu e o botão "…" voltaram para o topo da tela no celular. Na 0.94.52 eles ficavam no meio, por cima da conversa.'],
    ['correcao', 'As janelas que sobem de baixo voltaram a escurecer o fundo e a fechar com um toque fora.'],
    ['melhoria', 'Os bots procuram primeiro com a pesquisa da própria IA, que é mais rápida, e só abrem o navegador quando a página não vem assim, precisa de login ou de cliques.'],
    ['melhoria', 'O bot que o Chefe cria nasce com a mesma conta Google, o mesmo GitHub e o mesmo acesso à tela do computador que ele.'],
    ['melhoria', 'O ajudante tenta outros caminhos antes de dizer que não deu, e o Chefe devolve o trabalho a ele em vez de refazer tudo sozinho.'],
    ['melhoria', 'Se a internet falhar na hora do resumo da manhã, o bot tenta de novo sem deixar um erro na conversa.'],
    ['melhoria', 'Avisos mais curtos na lista: toque para ler tudo na conversa.']
  ] },
  { version: '0.94.52', date: '2026-12-23', items: [
    ['novo', 'O personagem é seu: descreva como ele deve ser (roupa, cabelo, cor, acessório) em Meu bot, Visual, ou peça na conversa, e ele é desenhado e passa a se mexer com esse visual. O desenho usa o ChatGPT conectado e leva cerca de 1 minuto.'],
    ['novo', 'O Chefe comanda a equipe: em trabalhos grandes ele cria sozinho os bots de que precisa, escolhe para cada um o modelo mais barato que dá conta, acompanha, confere e entrega o resultado. Pedidos simples ele mesmo responde.'],
    ['melhoria', 'O bichinho foi refeito e agora tem corpo de verdade: respira, pisca, olha em volta, acena, digita no notebook, comemora e cochila, sem trocar de figura.'],
    ['melhoria', 'No primeiro acesso é o próprio bot que conversa com você, conta o que faz e pergunta como você quer que ele seja.'],
    ['melhoria', 'O menu acompanha o dedo ao ser puxado, as telas entram empurrando a anterior, as folhas fecham arrastando e dá para voltar puxando pela borda.'],
    ['melhoria', 'Telas do celular mais limpas: o bot no topo de Conversa, Hoje e Computador, listas abertas e o sino junto das outras opções no botão "…", que mostra o contador.'],
    ['melhoria', 'O app abre já com a conversa na tela, marca onde começam as mensagens novas, e a sua mensagem aparece na hora em que você envia.'],
    ['correcao', 'A resposta não pisca mais quando termina de ser escrita.'],
    ['correcao', 'Imagens criadas por um bot que responde pelo computador agora chegam à conversa.']
  ] },
  { version: '0.94.51', date: '2026-12-12', items: [
    ['novo', 'Conversas separadas por assunto: toque no + ao lado de um bot, no menu do celular ou na coluna Conversas do computador, e fale de um tema sem misturar com a conversa principal. Dá para renomear e apagar.'],
    ['correcao', 'A conversa aparece inteira ao abrir o app. Para quem já tinha resetado o MyBots, ela sumia da tela a cada abertura e parecia uma conversa nova; as mensagens continuavam guardadas.'],
    ['correcao', 'Mensagens que chegam do outro aparelho entram no horário em que foram escritas, e não no fim da conversa.'],
    ['correcao', 'O sino volta a mostrar o histórico de avisos no computador e no app da web, e o Feed, as dicas do Chefe e "salvar na Biblioteca" também funcionam ali.'],
    ['correcao', 'Um pedido de aprovação podia demorar a aparecer quando chegava junto com uma mensagem. Agora a tela lê de novo na hora.'],
    ['correcao', 'O número do sino conta cada coisa uma vez, sem esquecer avisos nem repetir o que já é um pedido esperando você.'],
    ['melhoria', 'Menos repetição: cada pendência aparece uma vez na conversa do computador, e os avisos do sino abrem com um toque, com Responder à vista e o resto no menu "…".'],
    ['melhoria', 'Meu bot ficou em três grupos (Identidade, O que ele sabe e Como trabalha) e os Ajustes em menos categorias, por ordem de uso.'],
    ['melhoria', 'O Chefe não repete no dia seguinte um aviso igual ao que já deu, e o computador não mostra o mesmo aviso duas vezes.'],
    ['melhoria', 'A tela Computador perdeu o botão "Assumir controle", que não controlava nada. "Ver navegador ao vivo" abre o navegador de verdade.']
  ] },
  { version: '0.94.49', date: '2026-12-12', items: [
    ['melhoria', 'Menu mais limpo. No computador a barra tem 8 itens: Conversa, Hoje, Computador, Meu bot, Biblioteca, Rotinas, Notificações e Ajustes. No celular ficam as quatro abas, o sino no topo e um menu curto.'],
    ['melhoria', 'O que saiu do menu mudou de lugar: Metas, Feed e Ideias em Hoje; Memória e o uso das IAs em Meu bot; Carteira, Como usar e Reportar em Ajustes; a busca, junto das conversas. No computador, Ctrl+K abre as telas e as ações principais.'],
    ['novo', 'Notificações junta tudo numa tela só: "Precisa de você" primeiro, depois os avisos, o que foi feito e as aprovações já respondidas.'],
    ['melhoria', 'Os bots falam quando têm algo útil: os botões de próximo passo só aparecem quando ajudam de verdade, e o resumo da manhã e as rondas ficam quietos quando não há nada importante.'],
    ['novo', 'Lembretes e tarefas novos com hora marcada avisam mesmo no horário de silêncio. Dá para desligar no cartão antes de confirmar. As rotinas que você já tem não mudam.'],
    ['melhoria', 'Acabamento visual: tema claro com mais contraste, botões mais fáceis de tocar e telas de carregamento mais suaves.'],
    ['melhoria', 'O Canvas saiu do app. Quem tinha cartões encontra tudo na nota "Canvas antigo", na Biblioteca.'],
    ['correcao', 'Tocar em "Ver mensagens anteriores" enquanto a conversa atualizava não fazia nada. No computador, confirmar uma rotina proposta na conversa agora funciona.']
  ] },
  { version: '0.94.48', date: '2026-12-10', items: [
    ['correcao', 'No computador, o MyBots voltou a iniciar depois de atualizar: a 0.94.47 do PC ficava em "ainda está iniciando" porque faltava um arquivo das notificações novas no instalador.']
  ] },
  { version: '0.94.47', date: '2026-12-10', items: [
    ['novo', 'Notificações com o bichinho do bot: cada aviso diz quem mandou e o que aconteceu, avisos parecidos se juntam, o horário de silêncio é respeitado e dá para aprovar direto da notificação. A tela Notificações guarda o histórico.'],
    ['novo', 'Widget novo na tela inicial do Android, com o bichinho do Chefe, o que ele está fazendo e atalhos para conversar e falar por voz.'],
    ['novo', 'Feed: publicações curtas do Chefe sobre as suas metas e interesses, com a fonte, "Conversar" e "Menos disso". Você diz em texto livre o que quer ver mais ou menos.'],
    ['novo', 'O Chefe mostra aos poucos o que o MyBots sabe fazer, uma dica por dia, com "Mostrar" e "Agora não". Nas Ideias, "O que o MyBots sabe fazer" marca o que você já viu.'],
    ['melhoria', 'O app abre mais rápido: a primeira leitura traz só o que a conversa precisa e o resto vem quando você abre cada tela. Conversas longas rolam mais leves.'],
    ['correcao', 'Celular e PC não perdem edições de rotinas e metas feitas nos dois lados, nem quando um deles volta depois de dias ou durante um reset. No navegador do bot, um campo de cartão recusa a digitação dizendo que é cartão.']
  ] },
  { version: '0.94.46', date: '2026-12-10', items: [
    ['novo', 'O bichinho ficou vivo: respira e pisca parado, balança trabalhando, acena quando espera você, pula quando termina algo e dorme no horário de silêncio, com o estado escrito ao lado.'],
    ['novo', 'Rotinas que nascem da conversa: peça "me lembra do aluguel toda sexta às 9" e o Chefe mostra um cartão para criar. A tela Rotinas mostra as próximas, o histórico, Executar agora e Editar na conversa.'],
    ['novo', 'Aprovações com o motivo e a validade de cada pedido; aprove uma vez, sempre para aquele destinatário, ou recuse dizendo por quê. A Atividade conta o que os bots fizeram em frases simples, por dia e hora.'],
    ['novo', 'Depois de uma entrega, botões com o próximo passo: salvar na Biblioteca, transformar em rotina, abrir no PC e outros.'],
    ['novo', 'Buscar em tudo (conversas, Biblioteca, rotinas, metas e memória), indo direto à mensagem. Segure uma mensagem para copiar, responder, reagir, fixar ou apagar. Nova tela de voz.'],
    ['melhoria', 'Computador e Meu bot com o visual novo, incluindo os trabalhos em segundo plano do PC.']
  ] },
  { version: '0.94.45', date: '2026-12-10', items: [
    ['novo', 'Primeiro acesso em 5 passos: boas-vindas, seu nome e o bichinho do Chefe (nome, cor e pose), conectar uma IA, quando ele pode te chamar e as permissões, cada uma explicada antes de pedir. No fim, o Chefe abre a conversa. Também aparece depois de resetar o MyBots.'],
    ['novo', 'Memória como no Muse e no Claude: o que os bots sabem de você fica em tópicos (Sobre você, Trabalho e estudos, Pessoas e lugares, Preferências, Projetos e Rotina), guardados durante a conversa. Diga "lembre que…", "o que você sabe de mim?" ou "esquece [assunto]".'],
    ['novo', 'Na tela Memória: editar e apagar cada lembrança, o Histórico com Desfazer por 30 dias, pausar, baixar e zerar a memória. Uma revisão de vez em quando junta repetidas e guarda as antigas no Histórico, sem inventar nada.'],
    ['novo', 'Assuntos sensíveis (saúde, religião, política e parecidos) ficam fora da memória, a não ser que você ligue em Ajustes. Números de documento, cartão e conta nunca são guardados: o lugar deles é o cofre e a Carteira.'],
    ['novo', 'Cada bot tem "Jeito e limites" no perfil: como fala, a personalidade e o que não faz. E o + da conversa oferece uma conversa sem memória antes da primeira mensagem.'],
    ['melhoria', 'As notas que os bots faziam viraram lembranças nos tópicos ou documentos da Biblioteca, sem perder nada.']
  ] },
  { version: '0.94.44', date: '2026-12-10', items: [
    ['melhoria', 'A conversa com o Chefe continua de onde parou: abrir o app mostra a última mensagem, com os dias separados, e rolar para cima traz as anteriores. Acabou a tela vazia a cada visita.'],
    ['melhoria', 'A tela de início não tem mais o mapa de bolinhas, que deixava o app lento. Quando ainda não há conversa, aparecem o bichinho, a saudação e sugestões: tocar numa deixa o pedido escrito para você enviar.'],
    ['novo', 'Resetar o MyBots, em Ajustes → Dados e backup: apaga bots, conversas, salas, rotinas, metas, memória e arquivos no celular e no computador pareado, e mantém as contas, os conectores, o pareamento, as senhas e a carteira. O app salva um backup antes e pede que você digite RESETAR.']
  ] },
  { version: '0.94.43', date: '2026-12-10', items: [
    ['novo', 'Metas: crie uma meta por área (saúde, finanças, carreira…) e acompanhe o que aconteceu, o próximo passo e a próxima data. O Chefe atualiza a situação quando encontra novidade na ronda ou no diário.'],
    ['novo', 'Ideias: sugestões feitas a partir do que o app já sabe (prazos perto, uma rotina que ajudaria, uma conta sem uso) e um catálogo do que os bots sabem fazer. Tocar numa ideia deixa o pedido escrito na conversa do Chefe para você revisar e enviar.'],
    ['novo', 'Biblioteca: arquivos, imagens, entregas, canvas e notas num lugar só, junto com o que o Chefe guarda sobre você (o seu jeito, os diários e o que ele vigia).'],
    ['melhoria', 'Ajustes organizados por assunto, com busca: Iniciativa e avisos, Geral, IAs e contas, Conectores, Navegador, Dispositivos, Permissões, Senhas, Aparência e Dados.'],
    ['melhoria', 'No computador, a janela ganhou o visual do celular e o bichinho: uma barra de ícones à esquerda com todas as áreas e, ao lado da conversa, o painel do bot com o que ele está fazendo, a atividade, as aprovações e quem ele é.'],
    ['melhoria', 'No computador, trocar de área é mais suave, a janela não pula ao mudar de tamanho e as páginas largas ficam numa coluna confortável de ler.']
  ] },
  { version: '0.94.42', date: '2026-12-10', items: [
    ['melhoria', 'A conversa ficou mais fluida: as mensagens novas entram deslizando, a tela de início some suavemente quando você manda a primeira mensagem e o rosto do bot cresce no topo em vez de aparecer de repente.'],
    ['melhoria', 'A barra de baixo desliza de uma aba para a outra, e a tela nova entra do lado certo. Os botões afundam um pouco ao toque e o celular dá um toque leve ao enviar e ao trocar de aba.'],
    ['novo', 'A conversa mostra o dia entre as mensagens: Hoje, Ontem ou a data.'],
    ['novo', 'Se chegam mensagens enquanto você lê mais acima, o botão de descer mostra quantas são novas.'],
    ['melhoria', 'A tela de início abre mais rápido: o mapa da memória em volta do bot carrega depois e aparece aos poucos.']
  ] },
  { version: '0.94.41', date: '2026-12-05', items: [
    ['novo', 'Enquanto o bot trabalha, a conversa mostra os passos: o que ele já fez, com um visto, e o que está fazendo agora. Dá para ver os detalhes ou parar.'],
    ['novo', 'Quando o bot pede sua aprovação, ele pergunta "Posso enviar este e-mail?" com o texto inteiro. Toque em Enviar, em Não enviar ou em Editar para dizer o que mudar. Escrever na conversa também vale como mudança.'],
    ['novo', 'O + da conversa abre "Adicionar": um arquivo do celular, um arquivo do PC, criar uma rotina, comandos e chamar outro bot.'],
    ['novo', 'Quando o limite de uma IA acaba, a conversa avisa a hora em que ele volta e oferece continuar com outra IA conectada ou esperar.'],
    ['melhoria', 'No menu, cada bot diz se está esperando você, trabalhando, parado ou se terminou algo.']
  ] },
  { version: '0.94.40', date: '2026-12-05', items: [
    ['novo', 'O Chefe aprende o seu jeito de falar (mensagens curtas, gírias, emojis) e todos os bots passam a acompanhar o seu tom. Veja e apague o que ele anotou em Meu bot → O seu jeito.'],
    ['novo', 'Os bots reagem às suas mensagens com um emoji quando combina, como numa conversa com gente.'],
    ['novo', 'Diário do Chefe: no fim do dia ele anota o que ajudou, o que errou, o que está em andamento e o que preparar para amanhã. O resumo da manhã usa isso. Leia em Meu bot → Diário.'],
    ['melhoria', 'Ninguém escolhe mais a personalidade do bot: no perfil e no Novo bot o campo agora é só "O que ele faz". O jeito ele aprende com você.']
  ] },
  { version: '0.94.39', date: '2026-12-05', items: [
    ['novo', 'O Chefe agora fala primeiro: todo dia às 8h ele manda um resumo da manhã com o que importa no dia e o que chegou à noite.'],
    ['novo', 'Rondas às 11h, 15h e 19h: o Chefe olha os e-mails e as notificações que chegaram e só escreve se algo valer a pena. Se não houver nada, ele fica quieto e não aparece nada na conversa.'],
    ['novo', 'Peça na conversa "me avise quando a Marina escrever": quando chegar, o Chefe avisa na hora. "Não me avise mais disso" faz ele ignorar.'],
    ['novo', 'Silêncio das 22h às 7h: o que chegar nesse horário fica para o resumo da manhã.'],
    ['novo', 'Na tela Hoje, liga e desliga o resumo, as rondas e o silêncio, e vê o que o Chefe está vigiando.']
  ] },
  { version: '0.94.38', date: '2026-12-05', items: [
    ['novo', 'Visual novo em todo o app do celular: cores mais suaves, cartões sem bordas, botões redondos e listas agrupadas.'],
    ['novo', 'Seu bot agora é um bichinho de pelúcia na cor que você escolheu para ele. Ele muda de pose quando está trabalhando, esperando você ou dormindo.'],
    ['novo', 'Barra embaixo com Conversa, Hoje, Computador e Meu bot. Os outros bots, a Memória, o Canvas e os Ajustes ficam no menu do canto de cima.'],
    ['novo', 'Tela Hoje: o que espera sua decisão, o que os bots estão fazendo, prazos e as próximas rotinas, tudo num lugar só.'],
    ['novo', 'Tela Computador: se o PC está ligado, os bots que trabalham nele e pedidos prontos para mandar ao Chefe.'],
    ['novo', 'Tela Meu bot: o Chefe em destaque, com perfil, cérebro, memória, rotinas e o que ele pode fazer.']
  ] },
  { version: '0.94.37', date: '2026-12-05', items: [
    ['novo', 'No celular, o app abre direto na conversa com o Chefe. O menu no canto de cima leva ao Início, ao Canvas, à Memória, aos Ajustes e aos seus outros bots.'],
    ['melhoria', 'Conversa mais limpa no celular: o bot no centro do topo, balões sem bordas, campo de mensagem em uma linha, opções em botões e a cor verde do logo.'],
    ['melhoria', 'Para trocar a IA, toque em "IA" no topo. O horário, o modelo e os tokens de uma resposta aparecem ao segurar a mensagem.'],
    ['melhoria', 'A troca de telas no celular agora tem uma transição suave.']
  ] },
  { version: '0.94.36', date: '2026-12-02', items: [
    ['correcao', 'Um bot não fica mais em ciclo quando para uma tarefa em fundo: o aviso de fim só chega para o que ele não parou.'],
    ['correcao', 'No computador, o bot não tenta mais entrar no GitHub sozinho. Sem a permissão "Usar o seu GitHub", ele pede para você ligar.']
  ] },
  { version: '0.94.35', date: '2026-11-25', items: [
    ['melhoria', 'As instruções de bateria e de início automático falam só em celular, sem citar marcas.']
  ] },
  { version: '0.94.34', date: '2026-11-25', items: [
    ['novo', 'Em Ajustes → Celular há um passo a passo para rodar tudo só no celular: baixar e conectar a IA, avisos, tela apagada e permissões, mostrando o que já está pronto.'],
    ['correcao', 'Os textos sobre bateria agora falam só em celular, sem nome de marca ou de sistema.']
  ] },
  { version: '0.94.33', date: '2026-11-25', items: [
    ['correcao', 'No computador, o botão de atualizar agora fica na barra de cima, ao lado dos anéis de uso das IAs, e não mais por cima deles.'],
    ['correcao', 'O aviso de que a IA do bot não está conectada agora fica na tela até resolver, em vez de sumir depois de alguns segundos.']
  ] },
  { version: '0.94.32', date: '2026-11-25', items: [
    ['correcao', 'Quando a IA de um bot não estava conectada, o seletor ficava preso em "Carregando opções…" e não dava para trocar. Agora ele avisa qual IA falta e deixa escolher outra.'],
    ['correcao', 'O botão "Tentar" agora confere de novo as IAs do computador. Sem nenhuma IA conectada, o MyBots também confere sozinho a cada poucos segundos.'],
    ['correcao', 'No computador, o rodapé não mostra mais "Iniciando o MyBots…" por causa de um erro qualquer, e um início lento não deixa mais o app travado.'],
    ['melhoria', 'No Windows, o MyBots encontra as IAs instaladas em mais lugares (pnpm, bun, scoop, Volta, Yarn e outros).'],
    ['novo', 'Guia "Como usar" dentro do próprio app, no lugar da janela separada. No computador, os botões Instalar e Entrar abrem o terminal com o comando pronto.']
  ] },
  { version: '0.94.31', date: '2026-11-19', items: [
    ['correcao', 'O aviso "Ativar o resumo semanal" agora mostra "Ativando…", confirma quando ativa, mostra o erro no próprio aviso se algo falhar e tem um "x" para descartar.'],
    ['correcao', 'Os avisos de conexão da tela inicial (como pedir para instalar o Codex) ganharam um "x" para descartar, no computador e no celular.'],
    ['correcao', 'No computador, o botão de atualizar não deixa mais ver o que está atrás dele enquanto baixa: ele fica sólido e mostra uma barra de progresso.'],
    ['correcao', 'O QR de Android em Ajustes → Celular era o de parear (só o app entende, e na câmera comum aparecia como link quebrado). Agora há também o "QR para baixar o app (Android)", que abre a página do APK.']
  ] },
  { version: '0.94.30', date: '2026-11-17', items: [
    ['melhoria', 'Os bots agora aparecem sempre em 3D, no computador e no celular: o rosto plano de partículas foi retirado do app, e o botão "Bots em 3D" dos Ajustes não existe mais.'],
    ['correcao', 'No computador, se a placa de vídeo falhar (por exemplo, depois de uma atualização do driver sem reiniciar), o MyBots reinicia uma vez e passa a desenhar o 3D pelo processador, em vez de deixar os bots sem aparência. Ele tenta a placa de novo depois de um reinício ou de trocar o driver.'],
    ['correcao', 'O balãozinho do bot sobre o navegador do computador mostra o bot em 3D.']
  ] },
  { version: '0.94.29', date: '2026-11-17', items: [
    ['correcao', 'Corrige o MyBots do celular, que na versão 0.94.28 podia não iniciar (faltavam arquivos das tarefas em fundo no pacote).'],
    ['correcao', 'O aviso de que uma tarefa em fundo terminou agora chega ao MyBots que a iniciou (o do computador ou o do celular) e só some depois de confirmado; antes podia ir para o outro e o bot não acordava.']
  ] },
  { version: '0.94.28', date: '2026-11-17', items: [
    ['novo', 'Os bots agora conseguem deixar um comando demorado rodando em segundo plano (um build, um download grande, os testes) e terminar a resposta. Quando o comando acaba, o bot recebe o resultado e continua sozinho, e o aviso aparece no chat como "Tarefa em fundo". Funciona no computador e no celular.']
  ] },
  { version: '0.94.27', date: '2026-11-17', items: [
    ['novo', 'Quando um bot Claude faz uma pergunta com opções (como no terminal), ela aparece no chat com botões e um campo para você escrever; sua resposta volta ao bot e ele continua dali.'],
    ['melhoria', 'Os bots usam primeiro a pesquisa e a leitura de páginas da própria IA para consultar a internet, que são mais rápidas, e só abrem o navegador quando precisam de login, de cliques ou quando a pesquisa não alcança o conteúdo.']
  ] },
  { version: '0.94.26', date: '2026-11-17', items: [
    ['melhoria', 'Os bots Claude gastam bem menos no começo de cada conversa (as ferramentas são carregadas só quando precisam), o Chefe responde uma saudação direto, sem consultar a memória, e o título de uma conversa curta sai na hora, sem chamar outra IA.'],
  ] },
  { version: '0.94.25', date: '2026-11-16', items: [
    ['correcao', 'A conversa permanece aberta ao iniciar uma sessão do Chefe, sem telas vazias entre atualizações. Respostas chegam progressivamente e o indicador de trabalho termina junto com a resposta, sem esperar tarefas internas.'],
    ['correcao', 'Corrige a instalação antiga do Codex no celular, que continuava sendo usada sem o executor das ferramentas. O reparo agora reconhece essa instalação, e conectar uma conta já instala o Codex completo.']
  ] },
  { version: '0.94.24', date: '2026-11-16', items: [
    ['correcao', 'Restaura o acesso dos bots Codex às ferramentas do MyBots (como o navegador) no celular sem PC: o atualizador agora baixa e repara automaticamente o codex-code-mode-host junto do Codex.']
  ] },
  { version: '0.94.23', date: '2026-11-16', items: [
    ['correcao', 'Corrige a queda contínua do MyBots no celular quando o computador está desligado: a busca na rede local falhava ao listar interfaces no Android 16 e encerrava o supervisor.']
  ] },
  { version: '0.94.22', date: '2026-11-16', items: [
    ['correcao', 'O diagnóstico do celular agora abre mesmo com o supervisor desconectado e mostra os erros recentes do ambiente local.']
  ] },
  { version: '0.94.21', date: '2026-11-16', items: [
    ['correcao', 'Melhora a reconexão ao MyBots deste celular e evita repetir a inicialização por falhas ao atualizar a tela.']
  ] },
  { version: '0.94.20', date: '2026-11-15', items: [
    ['correcao', 'O MyBots corrige automaticamente a configuração que impedia o Antigravity (Gemini) de reconhecer as ferramentas dos bots.']
  ] },
  { version: '0.94.19', date: '2026-11-15', items: [
    ['melhoria', 'O Antigravity (Gemini) ficou muito mais rápido: o MyBots mantém um servidor dele sempre aberto por bot, em vez de abrir tudo do zero a cada mensagem, e envia os anexos direto para a conversa.'],
    ['novo', 'Os bots de computador já vêm de fábrica com as habilidades de documentos (PDF, Word, Excel e PowerPoint), usando só quando você pede, sem misturar habilidades pessoais de outras ferramentas do seu PC.'],
    ['melhoria', 'Quando o Chefe cria outros bots para a equipe, ele já cria direto nos modelos rápidos e econômicos padrão de cada IA conectada (Claude Haiku 5.5, GPT-6-Luna ou Gemini 4 Hydrogen, todos em esforço médio), sem parar para perguntar qual modelo escolher.'],
    ['melhoria', 'O Claude, o Codex e o Antigravity usam suas próprias ferramentas nativas de busca na web, subtarefas em paralelo, leitura de páginas e geração de imagens, com andamento ao vivo na conversa.']
  ] },
  { version: '0.94.18', date: '2026-11-14', items: [
    ['correcao', 'No Windows, uma janela preta (terminal) piscava de tempos em tempos. Era o atualizador automático do Antigravity abrindo uma janela. Agora o MyBots desliga esse atualizador quando usa o Antigravity; para atualizá-lo, use Ajustes → IAs e contas.']
  ] },
  { version: '0.94.17', date: '2026-11-13', items: [
    ['melhoria', 'O Termux saiu de vez do MyBots: o MyBots do celular roda sempre dentro do app. Quem ainda estava no Termux passa sozinho para o MyBots do app, e o que está no computador volta pela sincronização.'],
    ['melhoria', 'A permissão "Comandos no Termux" agora se chama "Comandos no celular" (o terminal do Linux que vem dentro do app). Quem tinha escolhido pedir antes continua sendo perguntado.'],
    ['melhoria', 'O modo antigo "Celular + computador" por link, de antes do pareamento por QR, saiu. Para usar os bots do computador, leia o QR em Ajustes → Computador.'],
    ['correcao', 'Em Backup e diagnóstico, ler as informações do aparelho dava erro quando o Termux não estava instalado. Agora mostra normalmente.']
  ] },
  { version: '0.94.16', date: '2026-11-13', items: [
    ['melhoria', 'O Tailscale saiu do MyBots: o celular e o computador se acham sozinhos em casa e, fora de casa, pelo relé do MyBots. Não precisa instalar nada.'],
    ['melhoria', 'As telas de conexão ficaram mais simples: mostram só se está conectado, sem falar de Wi-Fi ou rede local.'],
    ['melhoria', 'O botão "No celular" da tela Início não abre mais a escolha antiga "Celular + computador". Para trocar como o app se conecta, use Ajustes → Computador.']
  ] },
  { version: '0.94.15', date: '2026-11-13', items: [
    ['correcao', 'No celular, abrir o Canvas ou tocar no grafo da Memória podia fechar o app na hora, quando havia muitas notas ou cartões espalhados.'],
    ['correcao', 'Arrastar uma nota com muitas ligações no grafo da Memória ficava travando no celular. Agora o celular desenha só a parte que está na tela.']
  ] },
  { version: '0.94.14', date: '2026-11-13', items: [
    ['correcao', 'Quando um site copia algo (como o código no Google Stitch), o bot agora recebe o texto como arquivo, em vez de o site dizer que falhou. A sua área de transferência não é tocada.'],
    ['correcao', 'Downloads de sites que abrem a janela "Salvar como" (como o ZIP do Google Stitch) agora chegam aos arquivos do bot.'],
    ['melhoria', 'No computador, os bots abrem direto no navegador as páginas que eles mesmos fizeram (HTML, imagens, PDF) da sua pasta pessoal, sem precisar ligar um servidor.'],
    ['melhoria', 'Um bot que já tem uma pergunta aberta para você não manda outra igual: a nova substitui a antiga.'],
    ['melhoria', 'Mensagens de bots que só dizem "entendido" ou "sigo aguardando" não acordam mais outro bot à toa.']
  ] },
  { version: '0.94.13', date: '2026-11-13', items: [
    ['novo', 'No celular, Início, Canvas, Memória e Ajustes ficam numa barra embaixo da tela.'],
    ['melhoria', 'O app abre na tela Início, com o Chefe fixado no topo da lista. Tocando nele, a conversa começa numa sessão nova; se você sair e voltar sem fechar o app, continua na mesma.'],
    ['melhoria', 'A tela Equipe saiu: ela mostrava o mesmo que a Início.'],
    ['correcao', 'Se o celular fechasse o MyBots bem na hora em que ele estava iniciando, o MyBots do celular podia não subir mais até reinstalar. Agora ele se recupera sozinho.']
  ] },
  { version: '0.94.12', date: '2026-11-13', items: [
    ['melhoria', 'Os bots não mexem mais na sua tela, no seu mouse e no seu Chrome: cada um usa o navegador próprio dele, e vários trabalham ao mesmo tempo. Se quiser que um bot controle a tela do computador, ligue em Perfil → Acesso → Controlar a tela do computador.']
  ] },
  { version: '0.94.11', date: '2026-11-13', items: [
    ['correcao', 'Os bots não conseguiam digitar em sites que desenham os campos dentro de outro site, como o Google Stitch. Agora eles clicam no campo e digitam nele, no computador e no celular. Senhas, códigos e cartões continuam só com você.'],
    ['correcao', 'O controle da tela do computador ficava preso com o primeiro bot que mexia nele até ele terminar tudo. Agora fica livre depois de 1 minuto sem uso, e o aviso diz qual bot está com ele.'],
    ['correcao', 'O checklist do pedido agora é o mesmo no celular e no computador.']
  ] },
  { version: '0.94.10', date: '2026-11-13', items: [
    ['novo', 'O Chefe anota cada coisa que você pediu num checklist e, no fim, a resposta dele mostra item por item o que foi feito e o que não deu (com o motivo). Nada do que você pediu some sem aviso.'],
    ['novo', 'O Chefe vê as skills do computador e liga nos bots certos. Para instalar uma skill nova do GitHub, ele te mostra o repositório e só instala depois que você aprovar.'],
    ['melhoria', 'As skills que você instalou para o Antigravity (como impeccable, taste e frontend-design) agora servem para todos os bots, de qualquer IA.'],
    ['melhoria', 'Quando você pede algo criativo e ousado, o Chefe pede 2 ou 3 direções bem diferentes para você escolher antes de polir, e alguém revisa contra o seu pedido. Sem esse pedido, segue o estilo que já existe.'],
    ['melhoria', 'Quando um bot não consegue usar um site ou uma ferramenta que você pediu (por exemplo, falta login), ele avisa e pede, em vez de trocar por outro caminho em silêncio.']
  ] },
  { version: '0.94.9', date: '2026-11-13', items: [
    ['correcao', 'O uso e o gasto dos bots com Gemini (Antigravity) apareciam muito maiores do que eram: cada resposta somava a conversa inteira de novo. Agora conta só a resposta, e o histórico foi corrigido.'],
    ['melhoria', 'Uma sala agora aceita até 30 bots (eram 8).'],
    ['melhoria', 'O Chefe não empilha mais pedidos num bot que ainda está trabalhando: espera a resposta e junta as correções numa mensagem só.'],
    ['melhoria', 'Ao sugerir a IA dos bots novos, o Chefe olha quanto tempo cada modelo leva para responder no seu aparelho e prefere os rápidos para quem vai trabalhar em sala.']
  ] },
  { version: '0.94.8', date: '2026-11-13', items: [
    ['correcao', 'No celular, quando o MyBots deste celular parava sozinho depois de um tempo, o app ficava tentando "reconectar ao Termux" e não voltava. Agora ele reinicia o MyBots do celular sozinho, inclusive quando você volta para o app.'],
    ['melhoria', 'O Termux saiu de vez: quem usava passa automaticamente para o MyBots dentro do app, e o que está no computador volta pela sincronização.'],
    ['melhoria', 'O Chefe pode criar quantos bots precisar de uma vez (antes eram no máximo 5), com uma pergunta só sobre a IA para até 30 bots.']
  ] },
  { version: '0.94.7', date: '2026-11-13', items: [
    ['melhoria', 'Uma mensagem agora leva até 20 arquivos (eram 5), nas conversas e nas salas.'],
    ['melhoria', 'No celular, os arquivos maiores vão em partes, como no computador: os anexos de uma mensagem não precisam mais somar menos de 10 MB.']
  ] },
  { version: '0.94.6', date: '2026-11-13', items: [
    ['novo', 'Antes de criar bots, o Chefe pergunta uma vez só qual IA usar em todos eles: a recomendação dele vem primeiro e as outras opções variam a IA. Você toca numa opção ou escreve o que quer.'],
    ['novo', 'No computador, o uso de cada IA (Antigravity, Claude e Codex) fica no topo da janela: um anel em volta do ícone mostra o que resta das 5 horas, e ao passar o mouse aparecem as 5 horas, a semana e quando renova.'],
    ['novo', 'O uso do Antigravity agora aparece, inclusive por grupo de modelos.'],
    ['correcao', 'O modo claro no computador: a barra lateral e o topo não ficam mais escuros, e os nomes dos bots voltam a aparecer.']
  ] },
  { version: '0.94.5', date: '2026-11-12', items: [
    ['melhoria', 'No Windows e no Mac, os bots com permissão de mexer no computador usam o terminal com qualquer IA (Codex, Claude e Antigravity). Antes o Codex ficava sem terminal.'],
    ['correcao', 'No Windows, o comando para entrar numa conta de IA usa o caminho completo do programa, então funciona mesmo quando o instalador não colocou a pasta no PATH (como o do Claude). Se a IA não estiver instalada, o app diz como instalar.'],
    ['correcao', 'O assistente do PC no Windows mostra o instalador oficial do Claude (sem Node.js) e os comandos de login que o PowerShell aceita.'],
    ['correcao', 'No Windows e no Mac, os bots não recebem mais as ferramentas de controlar a tela, que só funcionam no Linux.']
  ] },
  { version: '0.94.4', date: '2026-11-12', items: [
    ['correcao', 'No Windows, o Antigravity (agy) instalado depois de abrir o MyBots agora é encontrado sem reiniciar o app; o mesmo vale para Claude e Codex.'],
    ['correcao', 'No Windows, mandar mensagem para um bot com Codex não abre mais uma janela de terminal na tela.'],
    ['correcao', 'No Windows, o MyBots não usa mais o codex.exe que vem dentro do app Codex/ChatGPT da Microsoft Store, que também abria essa janela.'],
    ['melhoria', 'Quando falta o Antigravity, o app mostra o comando oficial para instalar a versão de linha de comando (o app Antigravity sozinho não basta).']
  ] },
  { version: '0.94.3', date: '2026-11-12', items: [
    ['novo', 'A nota Você, no centro da Memória: quem você é e como prefere as respostas. Todos os bots leem; o Chefe propõe mudanças e você aprova. Ela substitui a ficha que ficava nos Ajustes (o que estava lá foi para a nota).'],
    ['novo', 'Importar das IAs (na Memória): o Chefe lê o que você escreveu no Claude Code, no Codex ou na exportação do ChatGPT e do Claude, mostra o que encontrou e monta a sua nota Você. Senhas, e-mails e as conversas dos próprios bots ficam de fora.'],
    ['melhoria', 'No gráfico da Memória, a nota Você aparece maior, em destaque e sempre com o nome.']
  ] },
  { version: '0.94.2', date: '2026-11-11', items: [
    ['novo', 'Botão Reportar: conte um problema ou peça uma melhoria direto do app, com uma foto se quiser. No computador dá para arrastar ou colar a imagem.'],
    ['novo', 'Esta janela: depois de cada atualização o app mostra o que mudou.']
  ] },
  { version: '0.94.1', date: '2026-11-10', items: [
    ['novo', 'O MyBots pode rodar inteiro dentro do app, sem Termux e sem computador (Ajustes → Usar só neste celular).'],
    ['novo', 'Claude, Codex e Antigravity se conectam por um botão, dentro do próprio app.'],
    ['novo', 'SMS, contatos, chamadas, localização e bateria agora vêm direto do app, sem o Termux:API.'],
    ['melhoria', 'A conversa ficou estável: não treme, não rola sozinha e não volta para a tela inicial.'],
    ['melhoria', 'O campo de mensagem continua livre enquanto o bot responde.'],
    ['correcao', 'Downloads de sites que pedem um formulário (como o SIGAA) agora baixam o arquivo de verdade.'],
    ['correcao', 'No computador, o teclado não sai mais do campo de mensagem quando um bot abre uma aba.']
  ] }
];

export const KIND_LABEL = { novo: 'Novo', melhoria: 'Melhoria', correcao: 'Correção' };
export const APP_VERSION = CHANGELOG[0].version;

/** The versions to show after an update: the ones newer than the last one seen. Nothing seen yet (first time with this window)
 *  shows only the current one; at most three versions so the window stays short. */
export function unseenVersions(seen, list = CHANGELOG) {
  if (seen === list[0].version) return [];
  const index = list.findIndex(entry => entry.version === seen);
  return list.slice(0, index < 0 ? 1 : Math.min(index, 3));
}
