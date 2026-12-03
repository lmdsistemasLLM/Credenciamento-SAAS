# Servidor de produção (VPS Windows)

O Credenciamento sobe do mesmo jeito que o License Control e o P.I.G.O:

- **Backend Node** (`backend/server.js`) roda em segundo plano na porta **3002**, sem nodemon.
- **Fronts** (`saas-admin`, `saas-public`, `totem-public`) são gerados com `npm run build` e o
  **Caddy compartilhado** (`C:\Projetos\caddy\Caddyfile.production`) serve as pastas `dist`
  e encaminha `/api/*` para a porta 3002. Não é mais preciso deixar o Vite dev rodando.
- **Início automático**: tarefa agendada `Credenciamento-Backend` (conta SYSTEM) sobe o backend
  quando o Windows liga e reinicia se ele cair.
- **Painel do Servidor**: dois cliques em `Painel do Servidor.cmd` (na pasta `Credenciamento`).

Para testar mudanças antes de lançar, existe um segundo ambiente separado (outra pasta, outro
banco, porta 3012): veja [HOMOLOGACAO.md](HOMOLOGACAO.md).

## Painel do Servidor

| Botão | O que faz |
| --- | --- |
| Iniciar / Parar / Reiniciar sistema | Liga ou desliga o backend na porta 3002 |
| Iniciar site (Caddy) | Sobe o Caddy compartilhado, se ele não estiver rodando |
| Atualizar sistema | `git pull` → `npm install` → build dos 3 fronts → backup → para o backend → `prisma migrate deploy` + `generate` → sobe o backend |
| Verificar atualizações | Mostra os commits do GitHub que ainda não estão no servidor |
| Fazer backup do banco | `pg_dump` em `C:\Projetos\backups\credenciamento-*.dump` (guarda os 15 últimos) |
| Iniciar com o Windows | Liga ou desliga a tarefa agendada |
| Editar configuração (.env) | Abre `backend\.env` no Bloco de Notas |

Os logs ficam em `Credenciamento\logs` (`backend.out.log`, `backend.err.log` e a saída da última ação do painel).

Os mesmos scripts podem ser usados direto no PowerShell (como Administrador):

```powershell
cd "C:\Projetos\Credenciamento SAS\Credenciamento"
powershell -ExecutionPolicy Bypass -File .\scripts\backend.ps1 -Acao iniciar|parar|reiniciar|status
powershell -ExecutionPolicy Bypass -File .\scripts\atualizar.ps1   # -SemPull -SemFrontend -SemBackup
powershell -ExecutionPolicy Bypass -File .\scripts\backup.ps1
```

## Primeira instalação

1. **Pasta do projeto como clone do GitHub** (o "Atualizar sistema" usa `git pull`):

   ```powershell
   cd C:\Projetos
   git clone https://github.com/lmdsistemasLLM/Credenciamento-SAAS "Credenciamento SAS"
   ```

   Se a pasta atual já existe e não é um clone, renomeie-a antes e copie dela só os `.env`
   e a pasta `backend\.license-cache`.

2. **Configuração**: copie `backend\.env.example` para `backend\.env` e preencha
   `DATABASE_URL`, `JWT_ACCESS_SECRET`, `CORS_ORIGINS` etc. Os fronts usam `/api` na mesma
   origem e não precisam de `.env` em produção (o `saas-admin\.env.production` já vem no repositório).

3. **Primeira atualização**: abra o Painel do Servidor e clique em **Atualizar sistema**.
   Isso instala as dependências, gera os 3 builds, aplica as migrations e sobe o backend.

4. **Caddy**: copie os blocos de [`Caddyfile.credenciamento.example`](Caddyfile.credenciamento.example)
   para `C:\Projetos\caddy\Caddyfile.production`, ajuste o caminho da pasta se for outro e recarregue:

   ```powershell
   cd C:\Projetos\caddy
   .\caddy.exe reload --config Caddyfile.production --adapter caddyfile
   ```

   Se esses domínios hoje apontam para as portas 5173/5174/5175 (Vite dev), substitua esses blocos
   pelos novos. Depois de conferir que os sites abrem, pare os processos do Vite e do nodemon.

5. **Início automático**: no painel, clique em **Iniciar com o Windows**.

## Observações

- O cliente do Prisma (`backend/generated`) deixou de ser versionado: ele é gerado no servidor
  pelo "Atualizar sistema". Assim o `prisma generate` não deixa arquivos alterados que bloqueiem o próximo `git pull`.
- O backend continua abrindo o pool do Firebird das rotas legadas ao iniciar; isso não impede
  o SaaS de funcionar.
- O Helper de impressão (`print-helper`) não roda na VPS: ele é instalado no computador do evento.
