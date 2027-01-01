# Amado Cartas Online

Mesa multiplayer privada de jogos de cartas, sem bots. A modalidade principal é **Canastra do Amado**, com o 2x2 oficial e adaptação para 1x1. O anfitrião pode personalizar as regras antes de criar a sala, e todos os jogadores podem consultar a regra efetiva pelo botão Regras.

[Regulamento oficial da Canastra do Amado](docs/canastra-amado.md).

## Jogar pelo celular

Endereço da publicação estática: https://gabrielogaier.github.io/amado-cartas-online/

A publicação usa GitHub Pages. Abra o mesmo endereço HTTPS em todos os aparelhos.

1. Um jogador informa um apelido, escolhe 1x1 ou 2x2, mantém as regras oficiais ou personaliza a partida e cria a sala.
2. Compartilha o convite ou o código com os demais.
3. Os convidados entram com seus apelidos. Em duplas, os assentos 1/3 e 2/4 são parceiros; o anfitrião pode ajustar a ordem.
4. O anfitrião inicia. Compre do monte ou justifique o lixo (selecione o topo e as cartas da mão e toque em Baixar com topo, ou use + topo em um jogo existente com as cartas adicionais necessárias), baixe/estenda sequências e descarte. Na regra oficial, o 2 do mesmo naipe pode mudar de posição ao completar um jogo, inclusive sair da ponta natural para atuar como curinga; quando está entre A e 3, deve permanecer natural. O 2 descartado tranca o lixo para o próximo jogador.
5. Ao fim da rodada, o anfitrião inicia a próxima ou a revanche.

As cartas recebidas aparecem com borda e marca de origem na mão: azul para o monte, violeta para o lixo e laranja para o morto. As cartas recém-baixadas na mesa de qualquer equipe aparecem em verde até a próxima compra confirmada do jogador seguinte; as baixadas do mesmo turno acumulam as marcações. A seleção continua dourada. Na mão, as marcas somem à medida que as cartas são usadas ou na próxima aquisição pelo próprio jogador.

Quando chega a sua vez, o quadro "Sua vez" pisca e o aplicativo toca um aviso curto, uma vez por jogada. Se o quadro estiver fora da tela, aparece também um aviso flutuante. O navegador só libera o som depois do primeiro toque na página, e o volume ou o modo silencioso do aparelho continuam valendo. As cartas se movem na tela entre o monte, o lixo, o morto, a mão e os jogos; as compras dos outros jogadores aparecem viradas para baixo. Quem ativa a redução de movimento no aparelho joga sem as animações. As cartas da mão ocupam duas linhas; quando não couberem, a mão rola para baixo.

No Android, abra pelo Chrome e use a opção de instalar/adicionar à tela inicial. No iOS, abra pelo Safari, Compartilhar > Adicionar à Tela de Início. Não há APK ou publicação na App Store nesta versão.

Mantenha o aplicativo aberto durante o jogo. A mesa pausa quando um jogador perde a conexão e reserva seu assento. Ao reabrir o aplicativo no mesmo navegador/perfil, use **Retomar sala**: o anfitrião recupera a mesa completa e os convidados voltam ao mesmo lugar. A sessão local permanece disponível por até sete dias desde a última gravação. Limpar os dados do site, trocar de perfil ou esquecer a partida remove essa possibilidade. Se o anfitrião cair, todos aguardam seu retorno. Não é preciso instalar a PWA para jogar.

## Desenvolvimento

Node.js 22.19+ ou 24 LTS:

```bash
npm ci
npm test
npm run dev
```

Para executar a compilação estática:

```bash
npm run build
npm run preview
```

O build fica em `dist/`. Para abrir em celulares, publique por HTTPS; HTTP em um IP da rede local não oferece todos os recursos necessários (Web Crypto e PWA). `localhost` é aceito para desenvolvimento em um computador.

### Publicar sem VPS

1. No GitHub, abra Settings > Pages > Build and deployment > Source.
2. Selecione **GitHub Actions**.
3. Em Actions > Publicar PWA > Run workflow, execute para a branch main.
4. Aguarde o deployment e acesse o endereço informado pelo GitHub Pages.

O Pages apenas entrega os arquivos estáticos. Sem configuração adicional, o aplicativo usa PeerJS Cloud para sinalização e os servidores ICE públicos fornecidos pela biblioteca (STUN/TURN). O heartbeat detecta interrupções em aproximadamente 35–40 segundos em primeiro plano; navegadores podem suspender temporizadores em segundo plano.

Muitos roteadores e provedores impedem a conexão direta entre dois aparelhos, e o TURN gratuito do PeerJS não tem garantia de funcionamento. Por isso o anfitrião fica disponível em dois canais ao mesmo tempo:

1. **Conexão direta** (WebRTC): o visitante tenta por até 7 segundos.
2. **Canal reserva**: se a direta falhar, o visitante entra por brokers MQTT públicos via WebSocket seguro (EMQX, HiveMQ e Mosquitto, portas 8084, 8884 e 8081), sem conta nem configuração. As mensagens são cifradas no navegador e o broker apenas as entrega.

Os canais se alternam até um deles funcionar, e o último que funcionou é tentado primeiro nas reconexões. O rodapé da sala mostra qual está em uso. O canal reserva depende de serviços públicos gratuitos, destinados a testes e sem SLA: serve para partidas casuais entre amigos. Para maior garantia, use o relay próprio abaixo.

### Alternativa HTTPS para redes restritivas (opcional)

O repositório contém um relay leve por HTTPS, sem dependências adicionais. Encaminha mensagens cifradas pelo navegador utilizando requisições POST, sem depender de WebRTC. O motor e o estado persistente continuam no aparelho anfitrião. Nenhuma conta é exigida dos jogadores. Entretanto, um intermediador precisa estar acessível publicamente: GitHub Pages não executa código de servidor.

É possível executá-lo em computador já autorizado na infraestrutura Tailscale do proprietário, sem VPS e sem outra conta. Nenhum serviço externo foi ativado nesta publicação. Confira [relay HTTPS](docs/relay.md) para configuração, limites e segurança. Quando o endereço público for configurado na variável AMADO_RELAY_URL do GitHub Actions, novas salas usam HTTPS por padrão; o anfitrião pode optar pelo WebRTC. Os convites v3 começam por P- (WebRTC) ou R- (HTTPS); convites anteriores não são compatíveis.

## Estrutura

- `src/core/cards.js`: baralho genérico, embaralhamento e identificadores.
- `src/core/room.js`: assentos, equipes da modalidade atual, lobby, autenticação da sessão, revisões e ações.
- `src/games/`: módulos de regras independentes; confira [regras da Canastra do Amado](docs/canastra-amado.md) e [referência inicial](docs/canastra.md).
- `src/net/session.js`: sessões, heartbeat, recuperação, códigos e projeções por jogador.
- src/net/storage.js: snapshots locais e identidade do assento.
- `src/net/reserve.js` / `src/net/mqtt.js`: canal reserva cifrado por brokers MQTT públicos e cliente MQTT mínimo.
- src/net/relay.js / relay/server.mjs: canal alternativo HTTPS com criptografia no navegador.
- `src/main.js` / `src/style.css`: interface mobile responsiva.
- `src/ui/`: destaques de cartas recentes, aviso de vez e movimento das cartas.
- `public/` / `scripts/`: manifesto, ícones, service worker/PWA.
- `tests/`: testes unitários do motor e da sala.

## Privacidade e limitações

- Nenhuma conta dos jogadores, analytics ou banco remoto de partidas. A conexão direta não exige servidor próprio. O relay HTTPS é opcional.
- O código de sala é um convite aleatório; compartilhe somente com pessoas conhecidas. Não o publique. A sinalização recebe um identificador derivado do código.
- Apenas a mão do próprio jogador e o estado público da mesa são enviados ao cliente, por WebRTC, pelo canal reserva ou pelo relay cifrado. No canal reserva, cada visitante combina com o anfitrião uma chave exclusiva (ECDH P-256 + AES-GCM): nem o broker nem os outros convidados que escutem o tópico leem as cartas. O broker conhece IPs, horários e tamanhos das mensagens. Um convidado mal-intencionado com cliente adulterado ainda poderia tentar se passar pelo anfitrião; convide apenas pessoas de confiança. A sinalização e os mecanismos ICE podem conhecer IPs/metadados de conexão; quando TURN é usado, ele intermedeia tráfego WebRTC criptografado.
- O anfitrião é a autoridade confiável; uma versão alterada do app do anfitrião pode trapacear. Não utilizar para apostas.
- Nenhum token privado de TURN de longa duração ou chave privada deve entrar no bundle, no Git ou em arquivos estáticos. Para uso em redes restritivas, a integração TURN deverá emitir credenciais temporárias por canal seguro.
- A recuperação usa armazenamento local. O anfitrião precisa voltar ao mesmo perfil/aparelho; não há migração de autoridade ou garantia de execução em segundo plano.
- PeerJS Cloud é infraestrutura de terceiros, sujeita a disponibilidade e limites. Para produção, escolher sinalização e relays adequados.

Consulte [handoff.md](handoff.md) para o estado técnico atual.
