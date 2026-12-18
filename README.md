# Amado Cartas Online

Mesa multiplayer privada de jogos de cartas, sem bots. A modalidade principal é **Canastra do Amado**, com o 2x2 oficial e adaptação para 1x1. O anfitrião pode personalizar as regras antes de criar a sala, e todos os jogadores podem consultar a regra efetiva pelo botão Regras.

[Regulamento oficial da Canastra do Amado](docs/canastra-amado.md).

## Jogar pelo celular

Endereço da publicação estática: https://gabrielogaier.github.io/amado-cartas-online/

A publicação usa GitHub Pages. Abra o mesmo endereço HTTPS em todos os aparelhos.

1. Um jogador informa um apelido, escolhe 1x1 ou 2x2, mantém as regras oficiais ou personaliza a partida e cria a sala.
2. Compartilha o convite ou o código com os demais.
3. Os convidados entram com seus apelidos. Em duplas, os assentos 1/3 e 2/4 são parceiros; o anfitrião pode ajustar a ordem.
4. O anfitrião inicia. Compre do monte ou justifique o lixo (selecione cartas e toque nele, ou use + topo em um jogo existente), baixe/estenda sequências e descarte.
5. Ao fim da rodada, o anfitrião inicia a próxima ou a revanche.

No Android, abra pelo Chrome e use a opção de instalar/adicionar à tela inicial. No iOS, abra pelo Safari, Compartilhar > Adicionar à Tela de Início. Não há APK ou publicação na App Store nesta versão.

Mantenha a aba do anfitrião aberta e o aparelho ativo. Se fechar ou recarregar essa aba, a partida é perdida. A reconexão de convidados durante a partida é tentada enquanto a aba original permanece aberta.

## Desenvolvimento

Node.js 22.12+ ou 24 LTS:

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

O Pages apenas entrega os arquivos estáticos. O aplicativo utiliza PeerJS Cloud como sinalização e os servidores ICE públicos padrão da biblioteca (STUN e tentativa de TURN compartilhado). O processamento e o estado oficial ficam no navegador anfitrião. Redes com CGNAT/NAT restritivo ou bloqueios podem exigir um TURN dedicado. O relay público é experimental, sem garantia de disponibilidade ou conectividade universal.

## Estrutura

- `src/core/cards.js`: baralho genérico, embaralhamento e identificadores.
- `src/core/room.js`: assentos, equipes da modalidade atual, lobby, autenticação da sessão, revisões e ações.
- `src/games/`: módulos de regras independentes; confira [regras da Canastra do Amado](docs/canastra-amado.md) e [referência inicial](docs/canastra.md).
- `src/net/session.js`: transporte PeerJS, códigos e projeções por jogador.
- `src/main.js` / `src/style.css`: interface mobile responsiva.
- `public/` / `scripts/`: manifesto, ícones, service worker/PWA.
- `tests/`: testes unitários do motor e da sala.

## Privacidade e limitações

- Nenhuma conta, senha, analytics, banco remoto de partidas ou servidor do proprietário.
- O código de sala é um convite aleatório; compartilhe somente com pessoas conhecidas. Não o publique. A sinalização recebe um identificador derivado do código.
- Apenas a mão do próprio jogador e o estado público da mesa são enviados ao cliente, por WebRTC. A sinalização e os mecanismos ICE podem conhecer IPs/metadados de conexão; quando TURN é usado, ele intermedeia tráfego WebRTC criptografado.
- O anfitrião é a autoridade confiável; uma versão alterada do app do anfitrião pode trapacear. Não utilizar para apostas.
- Nenhum token privado de TURN de longa duração ou chave privada deve entrar no bundle, no Git ou em arquivos estáticos. Para uso em redes restritivas, a integração TURN deverá emitir credenciais temporárias por canal seguro.
- Sem persistência de partida, migração de anfitrião ou garantia de execução em segundo plano.
- PeerJS Cloud é infraestrutura de terceiros, sujeita a disponibilidade e limites. Para produção, escolher sinalização e relays adequados.

Consulte [handoff.md](handoff.md) para o estado técnico atual.
