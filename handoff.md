# Handoff técnico

## Objetivo
Plataforma de mesas privadas para jogos de cartas entre amigos, com Canastra do Amado 2x2 oficial e 1x1 adaptado. PWA instalável para Android/iOS e navegador desktop, sem VPS própria ou contas de usuário.

## Fluxo de publicação
Definido pelo usuário em 2027-01-01: commits lineares direto na main, sem criar branches remotas avulsas. Cada envio à main publica o site pelo GitHub Actions; usar [skip ci] em commits só de documentação.

## Arquitetura
JavaScript ES modules, Vite, PeerJS/WebRTC, canal reserva por brokers MQTT públicos e relay HTTPS opcional, PWA com manifesto e cache dos arquivos compilados. O host executa o motor e valida as ações; convidados recebem exclusivamente suas mãos e o estado público. Sinalização PeerJS Cloud; ICE público padrão da biblioteca (STUN/TURN compartilhado). Não há credenciais privadas de infraestrutura.

## Funcional
- Lobby com código criptograficamente aleatório de 96 bits, link/compartilhamento, apelido, assentos e escolha da meta.
- Motor Canastra do Amado: sorteio de distribuidor, troca da primeira carta, lixo fechado justificado, trincas de ases, curinga móvel do mesmo naipe, 2 natural, descarte de 2 que tranca o lixo, morto direto/indireto, batida limpa sem lixo, Buraco 75/90, pontuação, rodadas e revanche. Motor aberto inicial preservado para referência.
- Configuração de regras/valores antes da sala, validada pelo host e disponível aos convidados; regulamento consultável no app. Protocolo v2 incompatível com v1.
- Duplas alternadas, jogos compartilhados, mãos privadas, validação e projeção por jogador.
- Protocolo v3, heartbeat, reconexão automática, lugares reservados no lobby e na partida. Snapshot do anfitrião e token do convidado ficam no navegador; retomada após reload. Sem migração de host.
- Interface responsiva, regras consultáveis e build GitHub Pages.

## Arquivos
Ver README e docs/canastra-amado.md (principal; docs/canastra.md é a referência inicial). Motor principal src/games/amado.js e configuração/descrição src/games/amado-rules.js. A camada de transporte está em src/net/session.js, canal reserva em src/net/reserve.js (cliente MQTT em src/net/mqtt.js), relay opcional em src/net/relay.js e relay/server.mjs, persistência em src/net/storage.js, autoridade em src/core/room.js, registro de jogos em src/games/index.js.

## Validação e estado
Testes unitários do motor/sala aprovados (11 casos, incluindo 7 da variante Amado); build Vite aprovado; npm audit sem vulnerabilidades reportadas após atualização do Vite. Tentativa de integração local em Chromium conseguiu abrir lobby do anfitrião, mas o canal WebRTC dos convidados excedeu o tempo limite neste ambiente restrito (interface de rede indisponível para Node). Não é uma comprovação de funcionamento ponta a ponta. Testar Android e iOS reais, primeiro na mesma Wi-Fi e depois em redes distintas. GitHub Pages requer seleção da fonte GitHub Actions no repositório e execução bem-sucedida do workflow. As execuções remotas #2/#3 falharam no checkout (cliente SHA-1, servidor SHA-256). O workflow agora identifica o formato do SHA do evento, inicializa o Git nesse formato, baixa o commit exato e verifica HEAD. Simulação local de ambos os formatos aprovada. Execução #4 aprovada integralmente no GitHub Actions, inclusive implantação Pages. URL: https://gabrielogaier.github.io/amado-cartas-online/.

## Riscos e pendências
- Variante Amado implementada a partir do regulamento fornecido e das confirmações sobre curinga, descarte de 2, Buraco e batida com a mesa. Decisões digitais restantes descritas no regulamento; validar em partidas reais.
- Conexão pública e relay sem SLA; se necessário, operar TURN com credenciais temporárias. Não gravar segredos em código/Pages.
- Host é confiável, não há solução anti-trapaça criptográfica. Convites são segredos de acesso temporários, não devem ser publicados.
- Estado oficial persistido localmente por até sete dias. Fechar/recarregar pausa e permite retomar no mesmo navegador, desde que o armazenamento seja preservado. iOS pode suspender abas.
- A reconexão em ambientes reais WebRTC e HTTPS ainda requer teste em aparelhos; relay HTTPS local foi exercitado 1x1 e 2x2.
- Novas regras exigirão módulo de jogo e UI apropriada; sem modo nativo de loja ou APK nesta etapa.

## Próximo passo
Testar duas e quatro pessoas no Pages; registrar incidentes de conectividade e validar o comportamento da regra do Amado em mesa real. Depois avaliar disponibilizar relay HTTPS em infraestrutura existente caso PeerJS ainda falhe, bem como migração de anfitrião e outras modalidades conforme prioridade.

A variante Amado foi publicada: Publicar PWA #5 (50352325920), build e deploy aprovados. A página publicada abriu corretamente, exibiu o regulamento, permitiu alterar a exigência de compra do lixo e restaurar o padrão. Partidas online em aparelhos reais continuam pendentes de teste.



## Atualização de conectividade e regras (2026-12-18)

- Regra principal: 2 curinga apenas do mesmo naipe; 2 natural não tranca nem torna a canastra suja; 2 deslocado pode ser reposicionado ao completar o jogo; só o 2 descartado tranca o lixo para o próximo jogador. A batida exige canastra limpa. Ás baixo (1) ou alto (14), apenas um por sequência, no máximo 13 cartas. Trincas de ases mantidas.
- Substituído em 2027-01-01: as tentativas TURN-only foram removidas (ver Canal reserva).
- Relay HTTPS opcional com envelopes AES-GCM e caixas autenticadas, in-memory, sem dependência de conta nova. O usuário preferiu evitar criar conta; nenhum serviço público foi ativado. Alternativa de execução em infraestrutura Tailscale existente em docs/relay.md. GitHub Pages permanece WebRTC por padrão enquanto AMADO_RELAY_URL não for definida.
- Validação local: restauração do snapshot para dois e quatro assentos; autenticação do relay; partidas 1x1/2x2 via HTTP local com retomada automática. Confirmar funcionamento entre celulares e redes externas.

Publicação #6 (50358703351) concluída com sucesso; a página pública abriu e exibiu as regras corrigidas (um único ás por sequência). A conexão WebRTC entre redes externas continua pendente de validação real.


## Correção da regra do 2 (2026-12-18)
- Padrão vigente para novas salas: lockWild desativado, lockDiscardTwo ativado. O curinga permanece restrito ao mesmo naipe; a sequência 5, 2, 6 é válida e o motor rearranja automaticamente o 2 ao completar o jogo. Se chegar à posição natural, a canastra fica limpa.
- O topo do lixo sendo 2 impede compra livre e justificada para o próximo jogador. O monte continua utilizável; o descarte seguinte libera o lixo quando não é outro 2. A projeção pública informa discardBlocked, que desabilita a compra e o uso do topo na UI.
- Salas antigas recuperadas preservam as configurações anteriores (não se alteram regras durante uma partida). A regra alternativa de trancar jogos com curinga continua disponível apenas na personalização.
- Validação local atual: 18 testes passaram e build aprovado. Publicar PWA #7 (50362359418) concluiu com sucesso, inclusive deploy no Pages. Teste visual e partidas reais em celulares permanecem pendentes.

## Compra justificada da mesa (2026-12-18)
- Na compra justificada, o topo do lixo pode ser selecionado sem recolher antecipadamente a pilha. O jogador escolhe um jogo existente via + topo (com zero ou mais cartas adicionais da mão) ou um novo jogo via Baixar com topo (mínimo de três cartas contando o topo).
- No Buraco, Adicionar à abertura inclui o topo no grupo e no cálculo dos pontos; o anfitrião valida o mínimo 75/90 do conjunto antes de revelar ou transferir o resto do lixo. A regra de bloqueio por descarte de 2 continua vigente.
- Validação atual: 20 testes e compilação passaram. Quatro fluxos de eventos da UI foram simulados com DOM mínimo e motor verdadeiro. Chromium local sem binário; teste visual e aparelhos reais pendentes. Deploy confirmado: Publicar PWA #8 (50369118738) concluído com sucesso.

## Mobilidade do 2 natural na ponta (2026-12-18)
- O 2 natural só fica preso na posição quando está entre A e 3. Na ponta pode assumir outra posição para completar uma sequência válida, inclusive na compra justificada do lixo, deixando a combinação suja. Exemplo: 2, 3, 4, 5 + 7 resulta em 3, 4, 5, 2, 7. Ao acrescentar o 6, o 2 volta à posição natural. As regras anteriores de curinga do mesmo naipe, descarte de 2 e batida final permanecem.
- Relato de conexão real do usuário: teste fora da LAN inicialmente falhou; com o anfitrião pelo 4G, a partida funcionou. Nenhum relay próprio foi ativado. Testar outras combinações de redes conforme necessário.
- Os 19 testes locais do motor/sala passaram, incluindo três regressões desta alteração. Suite completa e build pendentes de CI e a revisão ainda precisa ser testada em aparelhos reais.

Publicação da revisão do 2 confirmada: Publicar PWA #9 (50426996290), build/testes/deploy aprovados.

## Destaque de cartas recentes (2026-12-18)
- Interface usa src/ui/highlights.js para comparar projeções consecutivas por ID de carta, sem alterar motor ou rede. A mão identifica monte (azul), lixo (violeta) e morto (laranja), preservando as marcas até a próxima aquisição ou remoção da carta. Seleção continua dourada; as marcas são acompanhadas de legenda e rótulos acessíveis.
- Mesa de ambas as equipes marca em verde somente novas cartas, acumula baixadas do turno, preserva após descarte e limpa na próxima compra confirmada. O reposicionamento de cartas existentes não conta como baixada. A interface rola a mão até uma nova carta se nenhuma estiver visível (na vertical desde 2027-01-01). Marcas não persistem após recarregar e não são inventadas quando faltam projeções consecutivas.
- 22 testes locais do motor/sala e detecção de destaques passaram, assim como a checagem sintática de main.js. Build e suite completa serão executados no CI. Validar aparência no celular e comportamento em partida real; Chromium local indisponível.

## Canal reserva e estabilidade da conexão (2027-01-01)
- Relato do usuário: visitantes só conectavam com o anfitrião na rede móvel. Causa provável: NAT/firewall impede a conexão direta e o TURN público do PeerJS não resolve; as tentativas TURN-only já publicadas também falhavam. O estado desse TURN não pôde ser verificado deste ambiente.
- Salas P- abrem dois canais simultâneos no anfitrião: direto (PeerJS) e reserva (MQTT 3.1.1 sobre WSS em três brokers públicos, sem conta). O visitante alterna 7 s no direto e 12 s no reserva e guarda em `via` o último que funcionou. Mesmo código de convite e protocolo v3: versões antigas continuam compatíveis pelo canal direto. Salas R- inalteradas.
- Sigilo: aperto de mão cifrado pela chave do convite; depois, chave ECDH exclusiva por visitante, com numeração crescente contra replay. Limite conhecido: convidado com cliente adulterado pode tentar se passar pelo anfitrião durante o aperto de mão.
- Queda da sinalização não encerra mais partidas em andamento (o anfitrião apenas registra a sala de novo) e a falha de um visitante não derruba os demais. Tentativas abandonadas não ocupam vagas.
- A mesma sala não pode ser hospedada em duas abas do mesmo navegador (Web Locks, quando disponível), pois ambas responderiam pelo canal reserva.
- `globalThis.AMADO_NETWORK_CONFIG.brokers` substitui a lista de brokers; lista vazia desativa o canal.
- Validação: 28 testes, build e cenários em Chromium com PeerServer e broker locais. **Confirmado em uso real (2027-01-01):** o usuário testou a versão publicada e a conexão foi feita pelo canal reserva, logo os brokers públicos funcionam e a conexão direta falhou naquela combinação de redes (redes e aparelhos não informados). Pendente: partida completa e estabilidade prolongada por esse canal.
- Publicação confirmada: Publicar PWA #11 (53185922290), testes, build e deploy aprovados.
- Se os brokers públicos se mostrarem instáveis, o próximo passo é o relay próprio (docs/relay.md) ou TURN com credenciais temporárias.

## Aviso de vez e mão em duas linhas (2027-01-01)
- src/ui/turn-alert.js decide quando avisar (uma vez por jogada; pausa ou reconexão na mesma vez não repete) e toca duas notas por Web Audio, sem arquivo de som. O áudio é liberado no primeiro toque e retomado a cada gesto, pois o celular o suspende em segundo plano. Som liberado com mais de 1,5 s de atraso é descartado. Sem vibração, notificação do sistema ou botão de mudo.
- O quadro da vez pisca três vezes em 2,1 s (classe flash; o atraso negativo mantém a animação quando a tela é refeita). Com o quadro fora da tela, aparece o toast "Sua vez de jogar!". Movimento reduzido no sistema desativa a piscada.
- A mão é uma grade de duas linhas: no mínimo seis cartas por linha em telas de 320 px ou mais, sem rolagem lateral; da terceira linha em diante, rolagem vertical com a ponta da próxima linha visível. No celular deitado, a coluna lateral mostra três linhas.
- Pendente: conferir em aparelhos reais o som no iPhone (modo silencioso e retorno do segundo plano).

## Movimento das cartas (2027-01-01)
- src/ui/moves.js compara duas projeções consecutivas do próprio jogador e devolve os movimentos (origem, destino e etapa). Cartas que ele não pode ver vêm como null e voam viradas para baixo. Distribuição, retomada, nova rodada e revisões perdidas não geram movimento. Motor, rede e projeções não mudaram.
- src/ui/flights.js anima: render() mede a tela antes e depois de refazer o HTML; cópias das cartas voam na camada #flights, fora de #app, e a carta real fica transparente até a cópia chegar. Um novo render no meio do voo não interrompe a animação. Cartas que só mudam de posição na mão ou no jogo deslizam.
- Cerca de 0,5 s por carta, com saída escalonada limitada a 0,56 s. As ações continuam liberadas durante o voo. Movimento reduzido ou aba oculta desativam as animações.
- O HTML da mesa usa data-zone (stock, discard, dead, hand, meld), data-card e data-player; preservar ao alterar main.js.
- Pendente: conferir a fluidez em aparelhos reais, principalmente os mais antigos. Não há animação da distribuição inicial.
- Canal próprio na Cloudflare avaliado e adiado pelo usuário: manter o canal reserva público enquanto atender ao grupo. A VPS pessoal não deve ser usada.
