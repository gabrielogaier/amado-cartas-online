# Canastra aberta v1 (referência inicial)

A canastra possui variações regionais. Esta configuração é uma referência jogável para validar o motor, não uma declaração de regra oficial universal.

- 2 baralhos de 52 cartas, sem curingões. As duas cópias têm IDs distintos.
- 11 cartas por jogador, dois mortos de 11, uma carta inicial no lixo.
- 1x1 (equipes individuais) ou 2x2 (assentos alternados A/B/A/B).
- Turno: comprar uma carta do monte ou todo o lixo aberto; baixar/completar jogos opcionalmente; descartar uma carta.
- Jogos: sequência de 3 ou mais cartas naturais do mesmo naipe, ou sequência com 2 naturais e um único curinga 2 de qualquer naipe. Ás alto, sequência 3 até A, sem trinca, sem sequência circular. Um 2 nunca é tratado como natural nesta versão. O motor pode reposicionar o 2 ao ampliar a sequência.
- Pelo menos 7 cartas formam uma canastra; limpa sem 2 vale 200, suja vale 100.
- Mãos dos parceiros são privadas, jogos são compartilhados por equipe. Cada equipe pega um morto uma única vez.
- Ao acabar a mão baixando cartas, pegue o morto e continue; acabando por descarte, pegue e passe a vez.
- Para bater após pegar o morto, é preciso ter pelo menos uma canastra na equipe. Batida direta ou por descarte vale 100.
- Se o jogador tentar comprar do monte vazio, a rodada encerra sem bônus de batida.
- Cartas baixadas: 3 a 7 valem 5; 8 a K valem 10; A vale 15; 2 vale 20. Deduzem-se as cartas restantes nas mãos da equipe e 100 se ela não pegar o morto.
- Meta de 1000, 2000, 3000 (padrão) ou 5000. Em empate acima da meta, joga-se nova rodada. Vence quem tiver maior pontuação e atingir a meta.
- O primeiro jogador de cada rodada é rotacionado.

## Extensão

Um módulo deve oferecer `rules`, `createGame(players,target)`, `beginRound(state)`, `applyAction(state,playerId,action)`, `projectGame(state,playerId)`. Registrar no mapa de jogos. A tela de mesa atualmente implementa a Canastra aberta; outros jogos deverão fornecer renderização e configurações específicas. Alterações incompatíveis no protocolo exigem nova versão para não misturar clientes.
