# Licença do Credenciamento (License Control)

O Credenciamento é integrado ao **License Control** da LMD Sistemas em duas partes.

| Parte | O que faz | Onde fica |
|---|---|---|
| **A. Empresas** | O License Control avisa este sistema sempre que uma empresa ganha, renova ou perde a licença. Empresa com `ativo: false` não entra no painel, no link público nem no Totem. | `backend/src/core/license/tenantSync/` |
| **B. Licença do servidor** | O servidor confirma a própria licença no License Control ao iniciar e a cada `LICENSE_REVALIDATE_MINUTES`. Se o License Control estiver fora do ar, confere o token salvo com a chave pública RS256 por até 72 horas. | `backend/src/core/license/` |

## Variáveis (`backend/.env`)

| Variável | De onde vem |
|---|---|
| `LICENSE_SYNC_TOKEN` | Gere um token forte (comando abaixo). O mesmo valor vai no License Control em **Projetos > Editar > Integração > Token**. |
| `LICENSE_REQUIRE_TENANT_SYNC` | `false` por enquanto. Com `true`, empresa que ainda não veio do License Control também fica bloqueada. Ligue depois que todas as empresas estiverem sincronizadas. |
| `LICENSE_API_URL` | `https://lmdsistemasdev.qzz.io/api` |
| `LICENSE_KEY`, `LICENSE_API_KEY`, `LICENSE_CNPJ`, `LICENSE_PUBLIC_KEY` | License Control > **Clientes** > botão de chave > aba do projeto > **Copiar .env** |
| `PROJECT_SLUG` | Slug do projeto no License Control: `credenciamento-online-saas` |
| `LICENSE_REVALIDATE_MINUTES` | Intervalo da revalidação (padrão 60, mínimo 5). |

Gerar o token da sincronização (PowerShell):

```powershell
$b = New-Object byte[] 32; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); ($b | % { $_.ToString('x2') }) -join ''
```

Se `LICENSE_KEY` ficar vazio, o servidor continua usando a configuração antiga gravada na tabela `license_config`. Assim a troca para o `.env` pode ser feita com calma.

## Endereço da sincronização (Parte A)

Cadastre em **Projetos > Editar > Integração** no License Control:

- Produção: `https://admincredenciamento.lmdsistemasdev.qzz.io/api/internal/license-control/tenants/sync`
- Homologação: `https://admincredenciamento-homolog.lmdsistemasdev.qzz.io/api/internal/license-control/tenants/sync`

Marque **Integração ativa**, salve e clique em **Reenviar** no cartão do projeto. Cada empresa recebida aparece na tabela `tenants`:

- Se já existir uma empresa com o mesmo CNPJ e sem vínculo, ela é vinculada (não duplica).
- Senão, a empresa é criada com um endereço curto (slug) a partir do nome fantasia.
- O nome exibido no sistema não é sobrescrito nas atualizações seguintes.
- Avisos com `updated_at` mais antigo que o já salvo são ignorados.

O primeiro usuário de uma empresa nova ainda é criado pelo super-admin.

## Rotas

| Rota | Uso |
|---|---|
| `POST /api/internal/license-control/tenants/sync` | Chamada pelo License Control (Bearer `LICENSE_SYNC_TOKEN`). |
| `GET /api/license/status` | Resumo para o painel: faixa de carência e tela de bloqueio. Não traz chave, token nem CNPJ. |
| `GET /api/v1/license/status` | Status detalhado (dados sensíveis mascarados). |
| `POST /api/v1/license/activate`, `/verify`, `/refresh` | Só super-admin. Forçam uma consulta ao License Control. |

Quando a licença bloqueia, a API responde `403 { "error": "LICENSE_BLOCKED", "message": "..." }` (licença do servidor) ou `403 { "code": "TENANT_LICENSE_BLOCKED", "message": "..." }` (licença da empresa). O painel mostra a tela de bloqueio, o link público mostra um aviso neutro e o Totem mostra o motivo para a equipe.

## Como testar

1. Testes automáticos: `cd backend && node --test tests/licenseControl/*.test.js tests/license/*.test.js`
2. No License Control, use uma empresa de teste com o projeto marcado. Depois do **Reenviar**, ela aparece no sistema e o login funciona.
3. Desmarque o projeto na aba Projetos do cliente (fica suspenso). O login da empresa passa a mostrar "A licença do Credenciamento desta empresa está suspensa" e quem estava logado vê a tela de bloqueio.
4. Marque o projeto de novo. O acesso volta sozinho.

## Homologação sem licença

Com `AMBIENTE=homologacao` (ou `local`) no `backend/.env`, o sistema **não exige licença**:
nem a do servidor nem a de cada empresa. Assim a empresa teste da homologação funciona sem
cadastro no License Control. A tela Configurações > Licença mostra "Dispensada na homologação".

Para testar o bloqueio de licença na homologação, coloque `LICENSE_ENFORCE=true` no `.env`
e reinicie o sistema. Na produção (sem a linha `AMBIENTE` ou `AMBIENTE=producao`) a licença
continua obrigatória e `LICENSE_ENFORCE` não muda nada.
