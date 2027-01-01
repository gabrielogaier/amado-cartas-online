# Relay HTTPS opcional

## Quando utilizar

O PWA publicado no Pages joga via WebRTC e, quando a conexão direta falha, pelo canal reserva em brokers públicos, sem conta adicional. Se esses brokers estiverem instáveis ou bloqueados, um serviço de encaminhamento por HTTPS torna a conexão mais compatível. Não é garantia contra todos os firewalls: o domínio e HTTPS ainda precisam estar permitidos. O serviço não é o motor do jogo. O anfitrião continua validando e salvando o estado oficial.

## Configuração opcional em um computador existente

Sem VPS, pode ser usado um computador Linux já conectado ao Tailscale do proprietário, desde que esteja disponível durante as partidas. Não é obrigatório instalar Tailscale nos celulares dos convidados se o Funnel estiver configurado para acesso público. O Funnel exige HTTPS/MagicDNS e a permissão apropriada da tailnet. Consulte [documentação oficial](https://tailscale.com/docs/features/tailscale-funnel).

1. No diretório raiz do projeto, com Node.js 22+, execute:

   ```bash
   node relay/server.mjs
   ```

   O relay escuta somente em 127.0.0.1:8787. Nenhum outro serviço é exposto. Para desenvolvimento local, autorize também a origem do Vite via ALLOWED_ORIGINS.

2. **Somente se desejar publicar o relay**, após revisar as permissões e o endereço público, configure o Tailscale Funnel exclusivamente para essa porta local. Consulte a ajuda de tailscale funnel e a documentação da sua versão. Não exponha SSH, interfaces de administração ou outros serviços. O endereço HTTPS público resultante deve apontar para o relay.
3. No repositório GitHub, Settings > Secrets and variables > Actions > Variables, adicione AMADO_RELAY_URL com o endereço HTTPS público. Não use um token, senha, IP privado ou chave. O endereço será visível no JavaScript compilado, por isso escolha um nome de serviço que não revele informações pessoais.
4. Execute novamente o workflow **Publicar PWA**. Abra a publicação atualizada nos aparelhos. Novas salas terão convites R- e usarão o relay; o modo P- continua disponível para WebRTC.
5. Ao desligar o relay, salas R- ficarão aguardando até o serviço e o anfitrião retornarem. A alternativa WebRTC é selecionada ao criar uma nova sala, não durante uma partida em andamento.

Nenhum Funnel, servidor remoto ou endereço de relay foi habilitado automaticamente.

## Privacidade e limites

- O convite aleatório gera um identificador de sala e uma chave AES-GCM distinta. Os conteúdos são cifrados no navegador; o relay enxerga apenas identificadores opacos, envelopes e metadados de rede. Pessoas que recebem o convite compartilham a chave de sala; o anfitrião é confiável e as caixas de mensagens são autenticadas com tokens aleatórios. Não é um protocolo de privacidade contra participantes maliciosos.
- O relay encaminha apenas mensagens direcionadas ao anfitrião ou a um convidado autenticado; não existe listagem pública de salas, banco de partidas ou histórico persistente. As mensagens ficam em memória até confirmação; a sala expira após inatividade. Nenhuma carta é gravada no servidor.
- Limites iniciais: 16 salas simultâneas, 8 endpoints por sala (incluindo tentativas temporárias), filas limitadas por endpoint, limite de requisições e tamanho do corpo. O acesso público não exige login: esses limites são proteção básica, não proteção completa contra abuso/DoS. Não habilitar internet pública sem aceitar esse risco e sem monitorar o serviço.
- A retomada usa identidade e snapshot locais. O relay pode reiniciar sem perda da mesa desde que o anfitrião mantenha sua sessão salva. Não há migração de anfitrião.
- As requisições são feitas por HTTPS em produção; apenas localhost usa HTTP no desenvolvimento.
- O servidor Node foi testado localmente com duas e quatro pessoas simuladas. Uma implantação pública e a conexão em aparelhos reais ainda precisam ser validadas.
