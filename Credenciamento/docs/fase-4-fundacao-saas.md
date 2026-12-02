# Fase 4 - Fundacao SaaS antes do Frontend

Data: 2026-07-01

## Objetivo

Consolidar a arquitetura do produto antes do desenvolvimento do `saas-admin` e do `saas-public`, reduzindo refatoracoes estruturais em autenticacao, autorizacao, auditoria, padroes de dados, infraestrutura e design system.

## Leitura do estado atual

Os pontos abaixo foram observados diretamente no codigo atual:

- O login emite apenas um JWT de 8 horas, sem refresh token, sem sessao persistida e sem controle de dispositivos. Ver [authController.js](../backend/src/saas/controllers/authController.js).
- O middleware de autorizacao ainda e baseado em nome de role e nao em permissoes. Ver [authMiddleware.js](../backend/src/saas/middlewares/authMiddleware.js).
- A resolucao de tenant ainda esta em modo placeholder e hoje define `req.tenantId = null`. Ver [tenantMiddleware.js](../backend/src/saas/middlewares/tenantMiddleware.js).
- As rotas de admin usam `authorize(...)`, mas ainda nao aplicam `authenticate(...)`, o que indica que a camada de protecao precisa ser revisada antes do frontend consumir essas rotas. Ver [adminRoutes.js](../backend/src/saas/routes/adminRoutes.js).
- O schema Prisma usa IDs sequenciais publicos e nomes de campos ainda nao padronizados no formato desejado (`criadoEm`, `atualizadoEm`, `dataCadastro`). Ver [schema.prisma](../backend/prisma/schema.prisma).
- A auditoria atual registra apenas `acao`, `entidade`, `antes`, `depois`, `ip` e `data`, sem metadados de request e sessao. Ver [auditService.js](../backend/src/saas/services/auditService.js).
- As respostas da API ainda nao seguem um contrato unificado. Existem endpoints que retornam objetos crus, arrays crus ou `{ error: "" }`.
- O processo atual mistura endpoints legados do totem/Firebird e a API SaaS no mesmo servidor Express. Isso nao impede a evolucao imediata, mas pede separacao por contexto.

## Decisoes arquiteturais aprovadas

### 1. Autenticacao e sessoes

Padrao alvo:

- `access token` JWT com expiracao de 15 minutos
- `refresh token` com expiracao de 30 dias
- logout invalida o refresh token
- revogacao de sessao individual
- listagem de dispositivos conectados

Decisao tecnica:

- O `access token` continua em JWT.
- O `refresh token` deve ser opaco e aleatorio, nao um JWT longo. Isso simplifica revogacao, rotacao e controle de sessao.
- Cada login cria uma linha em `user_sessions`.
- O refresh token armazenado no banco deve ficar com hash, nunca em texto puro.
- A cada refresh, o token deve ser rotacionado.

Tabela sugerida: `user_sessions`

- `id`
- `public_id` UUID
- `user_id`
- `tenant_id`
- `refresh_token_hash`
- `session_status` (`active`, `revoked`, `expired`)
- `device_name`
- `user_agent`
- `browser`
- `os`
- `ip`
- `last_used_at`
- `expires_at`
- `revoked_at`
- `revoked_by`
- `created_at`
- `updated_at`

Claims minimos do access token:

- `sub` = `user.public_id`
- `sid` = `session.public_id`
- `tid` = `tenant.public_id` quando existir
- `role` apenas como apoio de contexto, nao como fonte unica de autorizacao

Observacao importante:

- Se a revogacao precisar ser imediata, o middleware deve validar a sessao pelo `sid` em cache/DB.
- Se aceitarmos uma janela de ate 15 minutos, basta invalidar o refresh token e deixar o access token expirar.
- Para um admin SaaS, recomendo validar `sid` em cache/DB para suporte real a revogacao por dispositivo.

Endpoints novos:

- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/sessions`
- `DELETE /api/v1/auth/sessions/:sessionId`

### 2. Autorizacao baseada em permissoes

Padrao alvo:

- `roles`
- `permissions`
- `role_permissions`

Decisao tecnica:

- Roles continuam existindo, mas passam a ser agrupadores de permissoes.
- A API nao deve depender de nomes de role para decidir acesso.
- O middleware deve aceitar algo como `authorizePermissions(['evento.criar'])`.

Estrutura sugerida:

- `roles`
- `permissions`
- `role_permissions`
- opcional futuro: `user_permissions` para excecoes por usuario

Exemplos de permissoes:

- `evento.criar`
- `evento.editar`
- `evento.excluir`
- `evento.visualizar`
- `inscricao.visualizar`
- `inscricao.exportar`
- `layout.editar`
- `formulario.editar`
- `financeiro.visualizar`

Decisao de performance:

- Permissoes devem ser resolvidas por usuario + tenant.
- O resultado pode ser cacheado em memoria agora e em Redis depois.
- Nao recomendo embutir toda a matriz de permissoes no JWT, porque isso atrasa a propagacao de mudancas de acesso.

### 3. Auditoria ampliada

Padrao alvo:

- antes
- depois
- quem alterou
- quando alterou
- request metadata

Campos adicionais em `audit_logs`:

- `session_id`
- `request_id`
- `endpoint`
- `http_method`
- `duration_ms`
- `ip`
- `user_agent`
- `browser`
- `os`
- `status_code`

Decisao tecnica:

- Criar um `requestContextMiddleware` no inicio da pipeline.
- Esse middleware gera `requestId`, marca `startedAt`, identifica tenant/sessao/usuario e disponibiliza tudo em `req.context`.
- O `AuditService` passa a receber `req.context` inteiro, e nao parametros soltos.
- Auditoria deve registrar mutacoes relevantes e eventos de seguranca: login, refresh, logout, revogacao de sessao, troca de tenant, alteracoes de configuracao, CRUDs administrativos.

Observacao:

- `Audit Logs` nao devem ser usados como log de excecao da aplicacao.
- Auditoria e trilha de negocio; erro tecnico deve ir para `Application Logs` ou `Error Logs`.

### 4. Soft delete

Padrao alvo:

- `deleted_at`
- `deleted_by`

Decisao tecnica:

- Nenhuma entidade operacional deve ser excluida fisicamente por padrao.
- O repositorio/camada Prisma deve sempre filtrar `deleted_at = null` em listagens padrao.
- Excluir passa a significar `soft delete`.

Aplicar primeiro em:

- `tenants`
- `usuarios`
- `eventos`
- `evento_layouts`
- `formularios`
- `credenciados`
- `tenant_settings` se desejarmos historico e recuperacao

Nao aplicar como regra principal em:

- `audit_logs`
- `role_permissions`
- `permissions`
- `user_sessions`

### 5. Datas e rastreabilidade

Padrao alvo em tabelas operacionais:

- `created_at`
- `updated_at`
- `deleted_at`
- `created_by`
- `updated_by`
- `deleted_by`

Decisao tecnica:

- Como o projeto ainda esta em fase inicial, vale padronizar agora e evitar conviver com dois dialetos (`criadoEm`/`updated_at`) no longo prazo.
- No Prisma, podemos expor nomes JavaScript em camelCase com `@map("created_at")`, mantendo o banco padronizado em snake_case.

Exemplo recomendado:

- campo Prisma: `createdAt`
- coluna real: `created_at`

### 6. UUID publico

Objetivo:

- nao expor IDs sequenciais na API

Decisao tecnica:

- Manter `id` interno numerico para joins e performance.
- Adicionar `public_id` UUID em toda entidade exposta externamente.
- A API deve aceitar e retornar apenas `public_id`.

Aplicar em:

- `tenants`
- `usuarios`
- `roles`
- `permissions`
- `eventos`
- `formularios`
- `credenciados`
- `user_sessions`
- `audit_logs` quando a consulta externa fizer sentido

Isso atende o objetivo de seguranca sem sacrificar simplicidade interna do banco.

### 7. Contrato unico de resposta da API

Padrao de sucesso:

```json
{
  "success": true,
  "data": {},
  "message": "",
  "meta": {}
}
```

Padrao de erro:

```json
{
  "success": false,
  "message": "",
  "errors": [],
  "code": ""
}
```

Decisao tecnica:

- Criar helpers `ok(res, data, message, meta)` e `fail(res, status, message, errors, code)`.
- Criar middleware global de tratamento de erro.
- Toda resposta deve incluir `meta.requestId`.
- Listagens devem retornar metadados de pagina.

### 8. Paginacao nativa em listagens

Padrao de entrada:

- `page`
- `limit`
- `search`
- `orderBy`
- `order`
- `filters`

Padrao de saida:

```json
{
  "success": true,
  "data": [],
  "message": "",
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 120,
    "totalPages": 6,
    "hasNextPage": true,
    "hasPrevPage": false,
    "requestId": "..."
  }
}
```

Decisao tecnica:

- Toda listagem nasce paginada, mesmo com pouco volume inicial.
- `filters` deve virar objeto normalizado na camada de service.
- Ordenacao e filtros precisam usar whitelist para evitar abuso.

### 9. Storage provider abstrato

Objetivo:

- iniciar com disco local
- permitir troca futura para S3, R2 ou MinIO

Decisao tecnica:

- Criar interface `StorageProvider`.
- Implementacoes:
  - `LocalStorageProvider`
  - `S3StorageProvider`
  - `R2StorageProvider`
  - `MinioStorageProvider`
- O restante da aplicacao conversa apenas com a interface.

Estrutura sugerida:

- `src/shared/storage/storageProvider.js`
- `src/shared/storage/providers/localStorageProvider.js`
- `src/shared/storage/providers/s3StorageProvider.js`
- `src/shared/storage/providers/r2StorageProvider.js`
- `src/shared/storage/providers/minioStorageProvider.js`

Tabela sugerida para arquivos:

- `media_files`
- `public_id`
- `tenant_id`
- `provider`
- `bucket`
- `path`
- `original_name`
- `mime_type`
- `size_bytes`
- `checksum`
- `created_at`
- `created_by`

### 10. Configuracoes por tenant

O projeto ja possui `tenant_settings`, o que e um bom ponto de partida. Ver [schema.prisma](../backend/prisma/schema.prisma).

Decisao tecnica:

- Expandir a tabela atual em vez de espalhar configuracoes em varias entidades.
- Manter colunas estruturadas para itens recorrentes e um JSON para extensoes controladas.

Campos recomendados:

- `timezone`
- `locale`
- `currency`
- `date_format`
- `time_format`
- `name_format`
- `theme`
- `logo_file_id`
- `favicon_file_id`
- `custom_settings` JSONB

### 11. Camada de cache

Objetivo:

- memoria agora
- Redis depois

Decisao tecnica:

- Criar interface `CacheProvider`.
- Implementacoes:
  - `MemoryCacheProvider`
  - `RedisCacheProvider`

Itens prioritarios de cache:

- tenant por slug/dominio
- tenant settings
- layout publico
- eventos publicos
- permissoes resolvidas
- status resumido de sessao

Estrategia:

- cache-aside
- invalidacao explicita em updates
- TTL curto para dados sensiveis e medio para dados publicos

### 12. Separacao de logs

Categorias:

- `Audit Logs`
- `Application Logs`
- `Error Logs`

Decisao tecnica:

- `Audit Logs`: banco, estruturado e imutavel
- `Application Logs`: operacao normal, integracoes, jobs, cache hits/misses
- `Error Logs`: excecoes, stack trace, falhas externas, incidentes

Todos devem carregar:

- `request_id`
- `tenant_id`
- `user_id`
- `session_id`

### 13. Pasta de integracoes

Estrutura recomendada:

- `src/integrations/whatsapp`
- `src/integrations/email`
- `src/integrations/pagamentos`
- `src/integrations/external-api`
- `src/integrations/webhook`

Padrao interno por integracao:

- `providers`
- `dto`
- `mappers`
- `services`
- `templates` quando fizer sentido

## Ordem recomendada de execucao

### Bloco 0 - obrigatorio antes do frontend protegido

- concluir `tenantMiddleware`
- aplicar `authenticate` nas rotas administrativas
- criar `requestContextMiddleware`
- unificar resposta da API

### Bloco 1 - identidade e sessao

- criar tabela `user_sessions`
- implementar login com access token de 15 min + refresh token de 30 dias
- implementar refresh rotativo
- implementar logout e revogacao de sessao
- expor endpoint de dispositivos conectados

### Bloco 2 - autorizacao

- criar `permissions`
- criar `role_permissions`
- migrar `authorize([...roles])` para `authorizePermissions([...])`
- ajustar seed inicial

### Bloco 3 - padroes de dados

- adicionar `public_id`
- padronizar `created_at`, `updated_at`, `deleted_at`
- adicionar `created_by`, `updated_by`, `deleted_by`
- aplicar soft delete

### Bloco 4 - observabilidade e infraestrutura

- ampliar `audit_logs`
- separar logs tecnicos
- criar `StorageProvider`
- criar `CacheProvider`
- estruturar `integrations/`

### Bloco 5 - frontend foundation

- transformar `Credenciamento/` em workspace compartilhado para `saas-admin` e `saas-public`
- criar pacote compartilhado de UI e tokens
- estabelecer tema, tipografia, formularios, tabela, modal, botoes e icones antes das telas de negocio

## Design System como prioridade formal

Concordo com a inclusao do Design System antes de muitas telas. Com o estado atual dos dois apps React, isso deve virar uma etapa oficial do projeto.

Recomendacao:

- `packages/design-system`: componentes React compartilhados
- `packages/tokens`: cores, espacamentos, tipografia, sombras, radius, z-index
- `packages/icons`: icones e wrappers SVG
- `saas-admin`: consome o design system com tema administrativo
- `saas-public`: consome o mesmo design system com capacidade de white label por tenant

Componentes iniciais obrigatorios:

- `Button`
- `Input`
- `Select`
- `Checkbox`
- `Switch`
- `Textarea`
- `FormField`
- `Card`
- `Badge`
- `Alert`
- `Modal`
- `Drawer`
- `Table`
- `Pagination`
- `Tabs`
- `EmptyState`
- `Loader`

Tokens minimos:

- paleta neutra
- paleta de acao
- semanticos (`success`, `warning`, `danger`, `info`)
- tipografia
- espacamento
- borda e radius
- sombras
- breakpoints

O `saas-public` deve permitir sobreposicao de branding por tenant sem duplicar componentes; a customizacao deve acontecer por tokens, nao por forks de interface.

## Escopo recomendado da proxima etapa

Antes de construir as telas finais, a proxima etapa recomendada e:

1. Backend Fase 4A
2. Design System base
3. Frontend de autenticacao e shell administrativa

Ordem das primeiras telas apos essa fundacao:

1. Login
2. Selecao da empresa/tenant quando necessario
3. Dashboard
4. Configuracoes White Label
5. Cadastro de Eventos
6. Construtor de Formularios
7. Layout/CMS
8. Credenciamento Publico

## Conclusao

O direcionamento esta correto: vale investir agora em sessao, permissoes, auditoria, padronizacao de dados e design system antes de crescer o frontend. O backend atual ja provou o conceito, mas ainda nao esta na fundacao ideal para um SaaS white label multi-tenant com escala e governanca.

Se seguirmos a ordem acima, o frontend nasce em uma base bem mais segura e consistente, sem retrabalho estrutural nas proximas fases.
