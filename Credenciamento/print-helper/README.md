# LMD Totem Helper

Servico local que conecta o painel/Totem às impressoras acessíveis pelo computador do evento. O backend apenas gera o trabalho RAW; este processo lista impressoras do Windows e envia os bytes para uma fila Windows/USB ou para um IP da rede local.

## Requisitos

- Windows 10/11
- Node.js 20 ou superior
- impressora instalada no Windows ou acessível na rede local

## Configuração

Copie `.env.example` para `.env` e informe as origens exatas que abrirão o painel e o Totem:

```env
LMD_HELPER_PORT=3210
LMD_ALLOWED_ORIGINS=https://admincredenciamento.lmdsistemasdev.qzz.io,https://credenciamento.lmdsistemasdev.qzz.io,https://totemcredenciamento.lmdsistemasdev.qzz.io,http://localhost:5173,http://localhost:5174,http://localhost:5175
```

Não inclua barra no final das origens. O Helper escuta somente em `127.0.0.1`, portanto não abre a impressora ou a porta 3210 para a rede.

Em produção, painel e Totem devem ser publicados por HTTPS. O Chrome só permite que uma origem pública solicite a permissão de acesso à rede local em um contexto seguro. Na primeira tentativa, aceite a permissão exibida pelo navegador.

Se o frontend precisar usar outra porta local, configure nele:

```env
VITE_PRINT_HELPER_URL=http://127.0.0.1:3210
```

## Executar e instalar na inicialização

```powershell
cd print-helper
Copy-Item .env.example .env
npm start
```

Em outro PowerShell, confirme:

```powershell
curl.exe http://127.0.0.1:3210/health
curl.exe http://127.0.0.1:3210/printers
```

Para iniciar de forma oculta a cada login do usuário Windows:

```powershell
npm run install:startup
```

Para remover a inicialização automática:

```powershell
npm run uninstall:startup
```

## Endpoints locais

- `GET /health`: estado e versão do Helper.
- `GET /`: diagnóstico de CORS, Local Network Access, origem e versão.
- `GET /printers`: impressoras instaladas no Windows.
- `POST /printer/test`: teste local da fila Windows ou do socket TCP.
- `POST /print`: impressão RAW de um `printJob` gerado pelo backend.

O teste de impressão deve ser feito com a impressora real antes do evento. A detecção de linguagem é uma estimativa pelo nome/driver; quando houver dúvida, selecione TSPL, ZPL, EPL ou ESC/POS explicitamente no painel.

Se o painel informar bloqueio, confirme nesta ordem:

1. o painel está aberto por `https://`;
2. o Helper está em execução;
3. a origem HTTPS exata está em `LMD_ALLOWED_ORIGINS`;
4. a permissão de rede local foi concedida no ícone de configurações do site;
5. `http://127.0.0.1:3210/` abre no mesmo computador.
