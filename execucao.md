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
