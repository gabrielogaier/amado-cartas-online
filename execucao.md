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
