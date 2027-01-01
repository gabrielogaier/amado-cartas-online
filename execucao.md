# Histórico de execução

## 2026-12-18 | Primeira versão
- Objetivo: criar Canastra online 1x1/2x2 em plataforma de jogos de cartas, sem VPS própria, compatível com Android/iOS.
- Implementado: scaffold, código do motor, regra Canastra aberta v1, lobby, protocolo P2P, interface, PWA e workflow Pages.
- Arquivos: package.json, package-lock.json, vite.config.js, index.html, src/, public/, scripts/, tests/, docs/, README.md, AGENTS.md, .gitignore, .github/workflows/pages.yml, handoff.md e este histórico.
- Validações: quatro testes unitários passaram; build compilou; npm audit inicialmente encontrou avisos no Vite, corrigidos ao atualizar para 7.3.8, auditoria posterior sem vulnerabilidades reportadas. Teste browser local: lobby do host abriu; conexão convidado expirou em ambiente com restrição de interfaces de rede. Chromium inicialmente indisponível; alternativa headless permitiu iniciar páginas. Não validado em celulares reais nem entre redes diferentes.
- Pendências: ativar Pages e confirmar deployment, validar partidas em aparelhos, conexão e reconexão reais e adaptar regras específicas.
- Situação: implementação inicial pronta para publicação do código e teste experimental; não certificada para produção.

## 2026-12-18 | Publicação inicial
- Código publicado na main e conferido pela API e no repositório público. A primeira execução do workflow falhou no checkout: runner não conseguiu buscar o SHA do evento; nenhuma etapa de build remoto foi executada. Ajuste: checkout explícito da branch main e credenciais não persistidas. Pages ainda deve ser habilitado no painel autenticado do repositório.

## 2026-12-18 | Corrige checkout do workflow #3
- O log do job build confirmou falha anterior ao npm: `fatal: mismatched algorithms: client sha1; server sha256`. O checkout padrão inicializava o Git com SHA-1; o servidor usa SHA-256.
- Alterado somente o checkout em .github/workflows/pages.yml: inicialização explícita compatível com SHA-1/SHA-256, fetch do commit exato do evento, validação de HEAD e sem credenciais persistidas. Mantidas etapas de npm, testes, build e deploy.
- Validação local: simulação do checkout em repositórios temporários SHA-1 e SHA-256 passou nos dois formatos. Execução remota do novo workflow pendente de confirmação.

- Validação remota concluída: execução #4 (50349560014) aprovou checkout, npm ci, npm test, build, upload do artefato e deploy Pages. URL informada pelo deploy: https://gabrielogaier.github.io/amado-cartas-online/.


## 2026-12-18 | Canastra do Amado
- Objetivo: substituir a regra principal pela regra da Canastra do Amado, oferecer personalização e exibir regulamento aos jogadores.
- Implementado: novo módulo de regras e motor; 2x2 padrão e 1x1 adaptado; sorteio e troca inicial; lixo fechado com compra justificada atômica; trincas de ases; curinga tranca e 2 natural limpa; morto direto/indireto e multa; batida limpa sem comprar lixo; Buraco com primeira baixada conjunta de um único jogador, 75/90; reciclagem do morto e pontuação sem desconto de mãos no fim por monte.
- Personalização de opções e valores antes de criar a sala; regras efetivas públicas no lobby e na mesa; protocolo v2 evita incompatibilidade com salas antigas. Regulamento adaptado disponível em docs/canastra-amado.md. O documento original não foi publicado.
- Arquivos: src/games/amado.js, src/games/amado-rules.js, src/games/index.js, src/core/room.js, src/net/session.js, src/main.js, src/style.css, tests/amado.test.js, index.html, README.md, docs/canastra-amado.md, handoff.md e execucao.md.
- Validação local: 11 testes (7 da variante Amado, 4 anteriores) e build aprovados. Workflow Publicar PWA #5 (50352325920) aprovou build, testes e deploy. Conferência no Pages: título, regulamento, personalização da compra do lixo e restauração da regra oficial funcionaram. Sessões multiplayer reais em aparelhos pendentes.
- Decisões digitais: sorteio de desempate, sequência com no máximo um 2, valor de abertura sem bônus, rotação do distribuidor e manutenção de carta na mão se não há morto disponível. Consulte regulamento digital.



## 2026-12-18 | Recuperação de sessão, conectividade e ajustes oficiais
- Objetivo: melhorar falhas de conexão sem VPS ou conta adicional, reservar assentos e continuar exatamente no estado confirmado após desconexão.
- Implementado: protocolo v3, heartbeat e reconexão automática, TURN/TCP e tentativas TURN-only, persistência local da mesa e identidade de cada convidado; pausa, retomada, expiração de sete dias e liberação de assento desconectado no lobby.
- Relay HTTP(S) opcional sem dependências adicionais: envelopes AES-GCM, autenticação de caixas, confirmação, limites de fila/tempo e configuração via variável pública de build. O usuário preferiu não criar conta; nenhuma infraestrutura remota nova foi habilitada. Documentação de uso opcional com Tailscale existente.
- Ajustes de regra: 2 curinga do mesmo naipe, canastra suja quando o 2 sai da posição natural, batida limpa, ás como 1 ou 14 em uma única ponta, máximo de 13 cartas. Não é permitido o segundo ás na mesma sequência. Jogos exclusivos de ases permanecem permitidos.
- Validações locais: 15 testes do motor, snapshot, autenticação/cifragem e sessões HTTP locais 1x1/2x2 com retomada automática; build. Sem teste real de firewall ou rede móvel externa. Relay público não configurado.

- Publicação confirmada: Publicar PWA #6 (50358703351), 15 testes, build e deploy aprovados. Na página pública, conferidos o texto de recuperação e as regras atualizadas do 2, ás e batida. O teste Chromium local da interface não foi executado por ausência do binário; a integração Node local 1x1/2x2 aprovou. O WebRTC entre aparelhos reais continua pendente.


## 2026-12-18 | Correção do curinga e trancamento da mesa
- Objetivo: distinguir o 2 usado em uma sequência do 2 descartado.
- Implementado: o padrão não tranca jogos com 2 curinga do mesmo naipe, permitindo acrescentar cartas e reposicionar o curinga automaticamente, inclusive na posição natural para limpar a canastra. O exemplo 5, 2, 6 é válido. Somente o descarte de um 2 tranca a compra do lixo no próximo turno; o descarte seguinte, se não for 2, libera a mesa. Host valida as duas modalidades de compra; a interface sinaliza e desabilita o lixo e a justificação por topo.
- A sala personalizada conserva a opção alternativa de trancar jogos com curinga e permite configurar a trava do lixo. Partidas salvas na versão anterior preservam suas regras; as novas salas usam o padrão corrigido.
- Arquivos: src/games/amado.js, src/games/amado-rules.js, src/main.js, src/core/room.js, tests/amado.test.js, docs/canastra-amado.md, README.md, handoff.md e execucao.md.
- Validação local: 18 testes aprovados, incluindo movimentação do 2 para os dois lados, conversão em canastra limpa, bloqueio/liberação do lixo justificado e livre e recuperação de regras de salas antigas. Build Vite aprovado. Teste em aparelho real e deploy desta revisão pendentes.

- Publicação confirmada: workflow Publicar PWA #7 (50362359418) concluiu com sucesso, incluindo testes, build e deploy no GitHub Pages. Não foi realizado teste visual ou partida entre aparelhos reais nesta revisão.

## 2026-12-18 | Compra justificada da mesa e abertura
- Objetivo: tornar a carta de cima do lixo utilizável tanto em um jogo já baixado quanto em uma nova combinação, incluindo a abertura do Buraco.
- Causa: a interface tratava o toque no lixo como tentativa imediata de novo jogo, exigindo duas cartas da mão mesmo quando o jogador pretendia completar um jogo existente; o botão + topo também descartava a seleção da mão na ação enviada ao motor.
- Implementado: toque no topo seleciona a carta sem comprar; a interface conta o topo como uma carta selecionada, permite escolher Baixar com topo para um jogo novo (mínimo de três cartas no total) ou + topo no jogo existente, incluindo as cartas selecionadas da mão se forem necessárias. A abertura em Buraco inclui o valor normal do topo na prévia e na validação; o restante do lixo só vai para a mão após a justificação. A trava do 2 e as demais regras foram mantidas.
- Arquivos: src/main.js, src/games/amado.js, src/games/amado-rules.js, tests/amado.test.js, docs/canastra-amado.md, README.md, handoff.md e execucao.md.
- Validação local: 20 testes passaram e build Vite aprovado. Simulação dos eventos da interface com DOM mínimo e o motor real confirmou quatro fluxos: encaixe só com o topo, encaixe acompanhado de carta da mão, jogo novo e abertura de exatamente 75 pontos com o topo. O executável Chromium não está disponível (wrapper sem binário); não foi realizado teste visual ou multiplayer entre aparelhos reais. Deploy pendente.

- Publicação confirmada: Publicar PWA #8 (50369118738), testes, build e deploy concluídos com sucesso no GitHub Pages.

## 2026-12-18 | Mobilidade do 2 natural na ponta
- Objetivo: permitir que o 2 natural na ponta inferior passe a atuar como curinga, preservando o 2 natural entre A e 3.
- Relato de teste real: anfitrião pelo 4G conseguiu jogar com convidado em outra rede; a tentativa anterior fora da LAN não conectou. A infraestrutura HTTPS opcional permanece desativada. Não há confirmação de funcionamento universal entre redes.
- Causa do erro observado: prepareGroups rejeitava qualquer mudança de 2 natural para curinga. A trava foi limitada à sequência que começa com A, 2, 3. A extensão por carta da mão ou pelo topo do lixo usa a mesma validação do anfitrião. O motor continua privilegiando a posição natural quando possível.
- Arquivos: src/games/amado.js, src/games/amado-rules.js, tests/amado.test.js, docs/canastra-amado.md, README.md, handoff.md e execucao.md.
- Validação: três novos casos de regressão; antes da correção, dois falharam com a mensagem relatada pelo jogador. Depois, 19 testes locais do motor e da sala passaram; o terceiro novo caso confirmou que A, 2, 3 permanece natural e pode ser estendido. Suite completa e build serão executados no CI; teste da correção em aparelhos reais pendente.

- Publicação da correção do 2 confirmada: workflow Publicar PWA #9 (50426996290), testes, build e deploy aprovados.

## 2026-12-18 | Destaque das cartas recebidas e baixadas
- Objetivo: mostrar quais cartas acabaram de entrar na mão e quais foram acrescentadas aos jogos de ambas as equipes, sem confundir com seleção.
- Implementado: módulo de interface compara duas projeções consecutivas por ID físico. Na mão, contorno e indicador azul para monte, violeta para lixo e laranja para morto; as marcas de recebimento permanecem até a próxima aquisição do próprio jogador ou até a carta sair da mão. Na mesa, o contorno verde identifica somente cartas acrescentadas (inclusive topo justificado), acumula no mesmo turno e permanece após o descarte até a próxima compra confirmada. Um curinga apenas reposicionado não é carta nova. A seleção dourada permanece independente. Quando nenhuma carta recém-recebida estiver visível, rola apenas a mão horizontalmente para mostrar uma delas. Distribuição inicial, nova rodada e retomadas com revisões perdidas não marcam as cartas antigas.
- Nenhuma alteração nas regras, motor, transporte, projeções, privacidade ou persistência da partida. As marcações são locais e não são persistidas.
- Arquivos: src/ui/highlights.js, src/main.js, src/style.css, tests/highlights.test.js, README.md, execucao.md e handoff.md.
- Validação local: 22 testes do motor/sala/interface de projeção passaram (três novos casos com ações do motor real) e node --check src/main.js aprovado. Chromium local não tem binário; aparência e rolagem precisam ser conferidas em aparelho real. CI completo e deployment pendentes.

## 2027-01-01 | Canal reserva e estabilidade da conexão
- Objetivo: permitir que visitantes entrem com o anfitrião em qualquer rede; hoje só funciona com o anfitrião na rede móvel.
- Diagnóstico: sem rota direta, o app dependia só do TURN público do PeerJS, sem alternativa. O código também agravava: visitante esperava 35 s por tentativa e metade delas era somente TURN; qualquer queda da sinalização, ou erro WebRTC de um visitante, destruía todas as conexões do anfitrião.
- Implementado: canal reserva cifrado por brokers MQTT públicos, aberto junto com o direto; alternância rápida no visitante com memória do último canal; reconexão da sinalização sem encerrar a partida; vagas não são consumidas por tentativas abandonadas; bloqueio de segunda aba do anfitrião; rodapé indica o canal.
- Arquivos: src/net/reserve.js, src/net/mqtt.js, src/net/session.js, src/net/relay.js (funções de cifra reaproveitadas), tests/reserve.test.js, package.json, package-lock.json (aedes e ws somente para testes), README.md, docs/relay.md, handoff.md e execucao.md.
- Validação local: 28 testes e build aprovados. Em Chromium, com WebRTC impedido, a versão anterior não conectou em 90 s (tempo limite do teste) e a nova entrou em cerca de 8 s, em 1x1 e 2x2, com compras e descartes. Queda da sinalização interrompia a partida na versão anterior e não interrompe na nova. Recarga do anfitrião e recusa da segunda aba conferidas.
- Pendente: brokers públicos reais não são acessíveis deste ambiente; testar em aparelhos com o anfitrião no Wi-Fi.

- Publicação confirmada: Publicar PWA #11 (53185922290), testes, build e deploy aprovados. O usuário definiu o fluxo de publicação: atualização linear direto na main, sem branches remotas avulsas.

## 2027-01-01 | Aviso de vez e mão em duas linhas
- Objetivo: avisar com som e piscada quando chega a vez do jogador e mostrar a mão inteira sem rolagem lateral.
- Implementado: aviso sonoro de duas notas e piscada no quadro da vez, uma vez por jogada, com aviso flutuante se o quadro estiver fora da tela; mão em grade de duas linhas com rolagem vertical quando não couber. Motor, regras, transporte e projeções sem alteração.
- Arquivos: src/ui/turn-alert.js, src/main.js, src/style.css, tests/turn-alert.test.js, README.md, handoff.md e execucao.md.
- Validação local: 29 testes e build aprovados. Em Chromium, partida 1x1: um aviso por vez e por jogador, com áudio ativo; 11 e 12 cartas visíveis em duas linhas de 320 a 430 px; 26 cartas com rolagem só vertical no celular e sem rolagem no computador; posição da rolagem preservada ao selecionar. Som não escutado em aparelho real.

- Publicação confirmada: Publicar PWA #12 (53187496976), testes, build e deploy aprovados; site publicado idêntico ao build do commit.

## 2027-01-01 | Canal reserva confirmado em uso real
- O usuário testou a versão publicada e informou conexão pelo canal reserva. Encerra a pendência de validação dos brokers públicos reais. Redes, aparelhos e duração da partida não foram informados; estabilidade prolongada segue em observação.

## 2027-01-01 | Movimento das cartas
- Objetivo: mostrar de onde cada carta sai e para onde vai, com movimentos suaves.
- Implementado: voo do monte, lixo e morto para a mão, da mão para a mesa e para o lixo, e das ações dos demais jogadores; deslizamento das cartas que se reorganizam.
- Arquivos: src/ui/moves.js, src/ui/flights.js, src/ui/highlights.js (sameRound), src/main.js, src/style.css, index.html, tests/moves.test.js, README.md, handoff.md e execucao.md.
- Validação local: 31 testes e build aprovados. Em Chromium, trajetórias medidas quadro a quadro nos dois jogadores: compra, descarte, baixada, lixo justificado e morto, com página rolada, toque no meio do voo e movimento reduzido; nenhuma cópia restante ou carta escondida. Fluidez em aparelho real pendente.

- Publicação confirmada: Publicar PWA #13 (53193906993), testes, build e deploy aprovados; site publicado idêntico ao build do commit.
