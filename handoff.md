# Handoff técnico

## Objetivo
Plataforma de mesas privadas para jogos de cartas entre amigos, começando pela Canastra aberta 1x1 e 2x2. PWA instalável para Android/iOS e navegador desktop, sem VPS própria ou contas de usuário.

## Arquitetura
JavaScript ES modules, Vite, PeerJS/WebRTC, PWA com manifesto e cache dos arquivos compilados. O host executa o motor e valida as ações; convidados recebem exclusivamente suas mãos e o estado público. Sinalização PeerJS Cloud; ICE público padrão da biblioteca (STUN/TURN compartilhado). Não há credenciais privadas de infraestrutura.

## Funcional
- Lobby com código criptograficamente aleatório de 96 bits, link/compartilhamento, apelido, assentos e escolha da meta.
- Motor Canastra aberta com baralhos, mãos, mortos, turnos, compra do monte/lixo, sequências, canastras, descarte, batida, pontuação, rodadas e revanche.
- Duplas alternadas, jogos compartilhados, mãos privadas, validação e projeção por jogador.
- Reconexão de convidados em partida ativa enquanto a aba original estiver viva; pausa se um jogador desconectar, sem migração de host.
- Interface responsiva, regras consultáveis e build GitHub Pages.

## Arquivos
Ver README e docs/canastra.md. A camada de transporte está em src/net/session.js, autoridade em src/core/room.js, registro de jogos em src/games/index.js.

## Validação e estado
Testes unitários do motor/sala aprovados (4 casos); build Vite aprovado; npm audit sem vulnerabilidades reportadas após atualização do Vite. Tentativa de integração local em Chromium conseguiu abrir lobby do anfitrião, mas o canal WebRTC dos convidados excedeu o tempo limite neste ambiente restrito (interface de rede indisponível para Node). Não é uma comprovação de funcionamento ponta a ponta. Testar Android e iOS reais, primeiro na mesma Wi-Fi e depois em redes distintas. GitHub Pages requer seleção da fonte GitHub Actions no repositório e execução bem-sucedida do workflow. As execuções remotas #2/#3 falharam no checkout (cliente SHA-1, servidor SHA-256). O workflow agora identifica o formato do SHA do evento, inicializa o Git nesse formato, baixa o commit exato e verifica HEAD. Simulação local de ambos os formatos aprovada. Execução #4 aprovada integralmente no GitHub Actions, inclusive implantação Pages. URL: https://gabrielogaier.github.io/amado-cartas-online/.

## Riscos e pendências
- Regras são uma referência regional proposta; validar com usuário antes de implementar a variante específica.
- Conexão pública e relay sem SLA; se necessário, operar TURN com credenciais temporárias. Não gravar segredos em código/Pages.
- Host é confiável, não há solução anti-trapaça criptográfica. Convites são segredos de acesso temporários, não devem ser publicados.
- Estado em memória; fechar/recarregar o host encerra a partida. Sem persistência ou retomada após reload. iOS pode suspender abas.
- A reconexão do convidado na mesma aba ainda requer teste em aparelhos.
- Novas regras exigirão módulo de jogo e UI apropriada; sem modo nativo de loja ou APK nesta etapa.

## Próximo passo
Testar duas e quatro pessoas no Pages; registrar incidentes de conectividade e confirmar regras específicas. Depois implementar persistência/migração e outras modalidades conforme prioridade.
