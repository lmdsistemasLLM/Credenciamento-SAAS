# Sicredi Conecta - Guia de Uso

## Pre-requisitos

1. Node.js 18 ou superior.
2. Firebird 3.0 instalado e rodando.
3. `fbclient.dll` disponivel na maquina do backend.
4. Android e computador no mesmo Wi-Fi, se o acesso for pelo celular/tablet.

## Backend

1. Abra um terminal em `c:\Projetos LMD\Sicred Conecta - API\backend`.
2. Instale as dependencias:

```bash
npm install
```

3. Configure o arquivo `.env` com os dados do cliente.

Exemplo:

```env
HOST=127.0.0.1
DATABASE=C:\DATAGOO\Dados\DADOS.FDB
FB_USER=SYSDBA
FB_PASSWORD=masterkey
SERVER_PORT=3002
ING_EMPRESA=1
ING_TIPO_INGRESSO=1
```

4. Inicie o servidor:

```bash
npm start
```

O frontend e a API serao publicados juntos em `http://localhost:3002`.

## Totem no Windows

Para usar em modo quiosque no Chrome:

```bash
chrome.exe --kiosk --kiosk-printing "http://localhost:3002/index.html"
```

## Uso no Android

1. Descubra o IP da maquina onde o backend esta rodando.
2. No Android, abra:

```text
http://IP_DA_MAQUINA:3002/index.html
```

Exemplo:

```text
http://192.168.0.25:3002/index.html
```

O frontend agora usa a mesma origem da pagina para chamar a API, entao nao precisa mais editar `localhost` no JavaScript para o Android funcionar.

## Importante sobre camera no Android

Leitura ao vivo pelo navegador exige contexto seguro. Na pratica:

- `http://localhost` funciona.
- `http://IP_DA_MAQUINA` normalmente NAO libera a camera ao vivo no Android.
- `https://...` libera a camera ao vivo, desde que o certificado seja valido para o dispositivo.

Se voce abrir via HTTP comum no Android, use o botao `Usar camera ou foto do celular` ou o campo manual de CPF/CNPJ. Esse fluxo foi adicionado justamente para contornar a limitacao do navegador.

## APK / WebView para totem Android

Agora o projeto tambem tem um app Android nativo em `android-totem/`.

Esse app:

1. publica o `frontend/` localmente dentro do proprio APK
2. abre o totem em um `WebView` em tela cheia
3. faz proxy de `/api/*` para o backend configurado
4. usa `localhost` dentro do app, o que ajuda bastante no uso da camera ao vivo no Android

### Estrutura

- App Android: `android-totem/`
- Web servido dentro do APK: pasta `frontend/`
- Backend remoto: continua sendo `backend/server.js`

### Como abrir no Android Studio

1. Abra a pasta `android-totem` no Android Studio.
2. Espere o Gradle sincronizar.
3. Gere o APK por `Build > Build APK(s)` ou rode direto no dispositivo.

Observacao:

- o modulo foi preparado no repositorio, mas nao inclui `gradle wrapper`
- se quiser buildar por linha de comando, o mais simples e deixar o Android Studio gerar/sincronizar o projeto primeiro

### Primeiro uso no totem

Ao abrir o app pela primeira vez, configure a URL do backend.

Exemplo:

```text
http://192.168.0.25:3002
```

Nao precisa colocar `/api` no final. O app adiciona isso sozinho no proxy interno.

### Reabrir a configuracao depois

Se precisar trocar o IP/servidor depois:

1. toque 5 vezes no canto superior esquerdo da tela
2. a configuracao sera liberada
3. informe a nova URL do backend

### Fluxo final no totem Android

1. O backend Node + Firebird roda em outra maquina/servidor.
2. O totem Android roda apenas o APK.
3. O APK abre o frontend localmente e conversa com o backend remoto.

Esse e o caminho recomendado para o seu caso porque elimina a necessidade de abrir navegador manualmente e reduz o problema de camera em pagina HTTP remota.

## Impressao no Android

No mobile a impressao ficou manual. Depois do check-in, a etiqueta aparece em preview e o botao `Imprimir etiqueta` fica disponivel.

## Impressao local no Totem Windows

A VPS nao tenta acessar a impressora do evento. O fluxo de impressao e:

```text
Backend gera RAW (TSPL/ZPL/EPL/ESC-POS)
  -> navegador do Totem
  -> LMD Totem Helper em 127.0.0.1:3210
  -> impressora Windows/USB ou IP da rede local
```

No computador conectado a impressora:

```powershell
cd print-helper
Copy-Item .env.example .env
notepad .env
npm start
```

Em `LMD_ALLOWED_ORIGINS`, informe as URLs exatas do painel e do Totem. Depois confirme o servico e as impressoras encontradas:

```powershell
curl.exe http://127.0.0.1:3210/health
curl.exe http://127.0.0.1:3210/printers
```

Em producao, abra o painel e o Totem obrigatoriamente por HTTPS. O Chrome exige contexto seguro para mostrar a permissao de acesso a rede local. Na primeira listagem ou impressao, conceda essa permissao. Um painel aberto como `http://51.222.183.109:5173` deve ser publicado como, por exemplo, `https://painel.seudominio.com` por meio de um proxy HTTPS.

O endpoint abaixo mostra se o Helper possui suporte a CORS e Local Network Access:

```powershell
curl.exe http://127.0.0.1:3210/
```

Para iniciar o Helper oculto em cada login do Windows:

```powershell
npm run install:startup
```

As instrucoes completas estao em `print-helper/README.md`.

## Hospedando o frontend separado

Se em algum momento voce abrir o `index.html` em outra origem, pode informar a API manualmente:

```text
http://SEU_FRONT/index.html?apiBase=http://IP_DA_MAQUINA:3002/api
```

## Dica de suporte

Se o backend nao conseguir conectar ao Firebird:

1. Verifique se o servico do Firebird esta ativo.
2. Confirme o caminho do banco no `.env`.
3. Teste `http://localhost:3002/api/health` na maquina do backend.
