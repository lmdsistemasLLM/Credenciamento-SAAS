# Modulo Totem - Analise do legado e estrategia adotada

## O que existe hoje em `totem-autoatendimento`

O legado encontrado em `totem-autoatendimento/` contem apenas a camada de frontend antigo:

- `frontend/index.html`
- `frontend/js/totem.js`
- `frontend/js/utils.js`
- `frontend/vendor/html5-qrcode.min.js`
- `frontend/vendor/qrcode.min.js`
- `frontend/css/*.css`

Nao existe um modulo SaaS moderno separado para esse Totem. A logica antiga de check-in e parte da impressao ficou misturada no backend principal, especialmente em [backend/server.js](/C:/Projetos%20LMD/Credenciamento%20SAS/Credenciamento/backend/server.js).

## Fluxo legado identificado

O fluxo antigo faz:

1. leitura de QR Code por camera;
2. fallback manual para codigo digitado;
3. chamada para rota legada `/api/checkin`;
4. consulta a dados de participantes em Firebird;
5. montagem de etiqueta em comandos TSPL;
6. tentativa de integracao com Android bridge e impressao local.

## O que pode ser reaproveitado

- A ideia de UX do terminal: estados de leitura, processando, sucesso, erro e ja utilizado.
- O conceito de fallback manual, importante quando a camera ou o leitor nao estiverem disponiveis.
- A logica conceitual de etiqueta TSPL como base inicial para impressoras por IP.
- O entendimento do fluxo operacional de check-in: localizar participante, validar evento, impedir duplicidade e registrar entrada.

## O que deve ser descartado

- Qualquer dependencia de Firebird e tabelas antigas como `TB_PESSOA`, `TB_INGRESSO` e similares.
- Regras fixas do projeto Sicredi.
- Endpoints legados nao versionados.
- Qualquer referencia hardcoded de empresa, banner, campos ou impressora.
- Integracoes acopladas a Android bridge sem isolamento por provider.

## Estrategia tecnica adotada no novo modulo

O novo Totem passa a seguir a arquitetura SaaS atual:

- multi-tenant;
- configuracao por evento;
- PostgreSQL via Prisma;
- APIs versionadas;
- layout White Label por evento;
- check-in isolado em Services e Repositories.

Estrutura nova criada ou consolidada:

- `backend/src/saas/services/totemService.js`
- `backend/src/saas/controllers/totemController.js`
- `backend/src/saas/routes/totemRoutes.js`
- `backend/src/saas/validators/totemSchemas.js`
- `backend/src/saas/totem/*`
- `saas-admin/src/pages/Totem/*`
- `totem-public/*`

## Estrategia de impressao

### Suporte implementado agora

Nesta etapa, o caminho mais seguro para impressao automatica e:

- impressora de rede/IP;
- envio direto via socket para porta `9100`;
- payload TSPL simples;
- teste de impressao pelo backend.

### Suporte preparado para depois

O modulo ja foi preparado para evoluir para:

- impressora instalada no Windows;
- USB local;
- porta manual;
- helper local no computador do Totem.

Hoje a listagem de impressoras do host Windows ja pode ser consultada pelo backend, mas a impressao automatica confiavel continua limitada a IP nesta fase.

## Recomendacao operacional

Para producao imediata, a melhor estrategia e:

1. usar impressora de rede/IP quando possivel;
2. usar o `totem-public` com leitor que se comporta como teclado;
3. adicionar helper local apenas quando o cliente exigir USB/Windows com automacao total.

## Ajustes de backend exigidos pelo novo modulo

Foram previstos:

- `address_json` e `contact_json` em `eventos`;
- `checkin_token` em `credenciados`;
- `device`, `source` e `printed_label` em `checkins`;
- nova tabela `totem_settings`.

## Resultado desta etapa

O legado foi analisado, mas nao foi reutilizado de forma cega.

O reaproveitamento ficou restrito a conceitos de fluxo e impressao. O novo modulo foi iniciado sobre a arquitetura SaaS atual, evitando carregar acoplamentos tecnicos do projeto antigo para o Credenciamento White Label.
