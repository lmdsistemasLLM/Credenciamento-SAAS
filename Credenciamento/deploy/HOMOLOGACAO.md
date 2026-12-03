# Homologação: testar mudanças sem mexer na produção

A ideia é ter **duas cópias independentes** do Credenciamento na mesma VPS:

| | Produção (o que os clientes usam) | Homologação (testes) |
| --- | --- | --- |
| Ramo do git | `main` | `homologacao` |
| Pasta | `C:\Projetos\Credenciamento SAS` | `C:\Projetos\Credenciamento-Homolog` |
| Banco PostgreSQL | `credenciamento_saas` | `credenciamento_homolog` |
| Porta do backend | 3002 | 3012 |
| Sites | `admincredenciamento.…`, `credenciamento.…`, `totemcredenciamento.…` | `admincredenciamento-homolog.…`, `credenciamento-homolog.…`, `totemcredenciamento-homolog.…` |
| Início com o Windows | tarefa `Credenciamento-Backend` | tarefa `Credenciamento-Backend-homologacao` |
| Backups | `C:\Projetos\backups\credenciamento-*.dump` | `C:\Projetos\backups\credenciamento-homologacao-*.dump` |

Cada pasta tem o seu `Painel do Servidor.cmd`. A janela mostra em destaque
**PRODUÇÃO** (vermelho) ou **HOMOLOGACAO** (azul). Os botões de uma pasta só param,
atualizam e fazem backup daquele ambiente.

## Como fica o dia a dia

1. As mudanças entram no ramo `homologacao` no GitHub.
2. No **painel da homologação**, clique em **Atualizar sistema**. Ele baixa o ramo
   `homologacao`, gera os sites de teste e aplica as migrations no banco de testes.
3. Teste nos endereços `-homolog`. Se precisar corrigir, volte ao passo 1.
4. Aprovado, o ramo `homologacao` é juntado ao `main` (pull request no GitHub).
5. No **painel da produção**, clique em **Atualizar sistema**. Só aqui a versão nova chega aos clientes.

A pasta de produção só aceita atualizar pelo ramo `main`: se ela estiver em outro ramo,
o "Atualizar sistema" para com erro antes de mexer em qualquer coisa.

## Montar a homologação (uma vez só)

Tudo no PowerShell como Administrador.

1. **DNS**: crie 3 registros `A` apontando para o IP da VPS (o mesmo dos endereços atuais):
   `admincredenciamento-homolog`, `credenciamento-homolog` e `totemcredenciamento-homolog`
   (em `lmdsistemasdev.qzz.io`). Se já existir um `*` (curinga), não precisa criar nada.

2. **Pasta**: clone o repositório no ramo de testes.

   ```powershell
   cd C:\Projetos
   git clone -b homologacao https://github.com/lmdsistemasLLM/Credenciamento-SAAS Credenciamento-Homolog
   ```

3. **Banco**: crie um banco vazio só para testes (mesmo PostgreSQL da produção).

   ```powershell
   & "C:\Program Files\PostgreSQL\<versao>\bin\psql.exe" -U postgres -c "CREATE DATABASE credenciamento_homolog;"
   ```

4. **Configuração**: copie o `.env` da produção e ajuste só estas linhas.

   ```powershell
   Copy-Item "C:\Projetos\Credenciamento SAS\Credenciamento\backend\.env" "C:\Projetos\Credenciamento-Homolog\Credenciamento\backend\.env"
   notepad "C:\Projetos\Credenciamento-Homolog\Credenciamento\backend\.env"
   ```

   ```ini
   AMBIENTE=homologacao
   DATABASE_URL="postgresql://postgres:SENHA@localhost:5432/credenciamento_homolog?schema=public"
   SERVER_PORT=3012
   SERVER_HOST=127.0.0.1
   CORS_ORIGINS=https://admincredenciamento-homolog.lmdsistemasdev.qzz.io,https://credenciamento-homolog.lmdsistemasdev.qzz.io,https://totemcredenciamento-homolog.lmdsistemasdev.qzz.io
   PUBLIC_APP_URL=https://credenciamento-homolog.lmdsistemasdev.qzz.io
   PUBLIC_CHECKIN_BASE_URL=https://credenciamento-homolog.lmdsistemasdev.qzz.io
   JWT_ACCESS_SECRET="um-segredo-diferente-do-da-producao"
   ```

   Atenção ao `DATABASE_URL`: ele **precisa** apontar para `credenciamento_homolog`. Se ficar
   igual ao da produção, os testes mexem nos dados reais. Se o `.env` tiver `SERVER_PORT` duas
   vezes, ajuste as duas. Se ele tiver `HTTPS_KEY_PATH`/`HTTPS_CERT_PATH`, apague essas linhas
   (o Caddy já cuida do HTTPS), senão a homologação tenta usar a mesma porta 3443 da produção.

5. **Primeira atualização**: abra o `Painel do Servidor.cmd` da pasta `Credenciamento-Homolog`,
   confira que aparece **HOMOLOGACAO** e porta **3012**, e clique em **Atualizar sistema**.
   Ele cria as tabelas no banco de testes e sobe o backend na porta 3012.

6. **Dados para testar** (escolha um):
   - **Cópia da produção** (recomendado, para testar com eventos e inscritos reais e já com a
     licença configurada): no painel da **produção** clique em "Fazer backup do banco"; depois,
     na pasta da homologação:

     ```powershell
     cd C:\Projetos\Credenciamento-Homolog\Credenciamento
     powershell -ExecutionPolicy Bypass -File .\scripts\copiar-banco-producao.ps1
     ```

     O script só lê o backup da produção e restaura no banco de testes. Ele se recusa a rodar
     na pasta da produção ou num banco sem `homolog`/`teste` no nome. Dá para repetir sempre
     que quiser dados atualizados.
   - **Banco limpo**: `cd backend` e `npx prisma db seed` (cria o super admin e a empresa `empresa-teste`).
     Nesse caso a licença precisa ser configurada pelo painel, como numa instalação nova.

7. **Caddy**: copie os blocos da parte **HOMOLOGACAO** de
   [`Caddyfile.credenciamento.example`](Caddyfile.credenciamento.example) para o fim de
   `C:\Projetos\caddy\Caddyfile.production` e recarregue (não derruba os outros sites):

   ```powershell
   cd C:\Projetos\caddy
   .\caddy.exe reload --config Caddyfile.production --adapter caddyfile
   ```

8. **Início automático** (opcional): no painel da homologação, "Iniciar com o Windows".
   Se a homologação só for usada de vez em quando, dá para deixar desligado e iniciar pelo painel.

## Observações

- O "Atualizar sistema" da homologação cria sozinho o arquivo `saas-admin\.env.production.local`
  com os endereços `-homolog`. Assim os links de inscrição e do totem gerados no painel de testes
  abrem os sites de teste, e não os da produção. Esse arquivo não vai para o git.
- Os dois ambientes usam o mesmo Caddy e o mesmo PostgreSQL, mas bancos diferentes.
  Reiniciar o Caddy afeta os dois (e os outros sistemas da VPS); o "reload" não derruba nada.
- Se a cópia da produção trouxer domínios próprios de clientes (`TenantSetting`), eles continuam
  apontando para a produção. Nos testes, entre pelos endereços `-homolog` (ou com `?tenant=`).

## Testar no seu computador (modo local)

O mesmo `Painel do Servidor.cmd` funciona no seu computador, sem Caddy e sem mexer na VPS.
Com `AMBIENTE=local` no `backend\.env`, o painel:

- **Iniciar sistema**: sobe o backend (porta 3002) e as 3 telas no Vite:
  painel http://localhost:5173, público http://localhost:5174 e totem http://localhost:5175;
- **Parar / Reiniciar**: para ou reinicia tudo junto (use Reiniciar depois de mudar algo no backend);
- **Atualizar sistema**: `git pull` do ramo da pasta (`homologacao`), `npm install` de tudo,
  `prisma migrate deploy` + `generate` e sobe de novo. Não gera build nem faz backup;
- **Abrir painel**: abre http://localhost:5173.

Os botões de backup e de início automático ficam escondidos nesse modo. Os logs das telas
ficam em `Credenciamento\logs` (`saas-admin.log`, `saas-public.log`, `totem-public.log`).

Montagem (uma vez): clone o ramo `homologacao`, crie um banco local (ex.: `credenciamento_dev`),
crie o `backend\.env` com `AMBIENTE=local` e o `DATABASE_URL` desse banco, abra o painel,
clique em **Atualizar sistema** e depois, só na primeira vez, rode na pasta `backend`:

```powershell
npx prisma db seed
npm run seed:license-config
```
