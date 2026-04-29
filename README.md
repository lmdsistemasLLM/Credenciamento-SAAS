# 🚀 Sicredi Conecta - Guia de Instalação e Uso

Este sistema é composto por um **Frontend moderno** (HTML/CSS/JS) e um **Backend robusto** (Node.js) integrado diretamente ao banco de dados **Firebird**.

## 📋 Pré-requisitos

1. **Node.js** instalado (v18 ou superior recomendado).
2. **Firebird 3.0** instalado e rodando.
3. Certifique-se de que o arquivo `fbclient.dll` está no caminho:
   `C:\DATAGOO CLIENTES\Clientes Firebird 3\fbclient.dll`

---

## 🛠️ Configuração do Backend

1. Abra um terminal na pasta do projeto: `c:\Projetos LMD\Sicred Conecta\backend`.
2. Instale as dependências:
   ```bash
   npm install
   ```
3. O arquivo `.env` já foi configurado com os dados fornecidos:
   - **Host:** localhost:3050
   - **Banco:** `C:\DATAGOO CLIENTES\Clientes Firebird 3\Dados\sicredi\DADOS.FDB`
   - **Usuário:** SYSDBA
   - **Senha Organizador (Web):** `sicredi2024` (usada para o cadastro de "Organização")

4. Inicie o servidor:
   ```bash
   npm start
   ```
   *O servidor rodará em `http://localhost:3001`.*

---

## 🌐 Acesso ao Sistema

O frontend não requer instalação de dependências. Basta abrir o arquivo `index.html` em qualquer navegador.

1. Navegue até: `c:\Projetos LMD\Sicred Conecta\frontend`.
2. Abra `index.html`. Agora o sistema inicia diretamente na tela de credenciamento.

---

## 🔍 Funcionalidades Implementadas

### 1. Lookup Inteligente
Ao digitar o CPF ou CNPJ no formulário de credenciamento, o sistema:
- Consulta a tabela `TB_PESSOA` em tempo real.
- Se encontrar o documento, carrega Nome, Cidade, Telefone e E-mail automaticamente para **atualização**.
- Se não encontrar, sinaliza um **novo cadastro**.

### 2. Validação de Documentos
- Valida **CPF** (11 dígitos) e **CNPJ** (14 dígitos) usando algoritmos de dígitos verificadores.
- Impede o avanço do formulário com dados inválidos.

### 3. Mapeamento de Campos (Firebird)
- **CPF/CNPJ** ➔ `PES_CNPJ_CPF`
- **Nome** ➔ `PES_RSOCIAL_NOME`
- **Cidade** ➔ `PES_CIDADE`
- **Telefone** ➔ `PES_CELULAR` e `PES_TELEFONE`
- **E-mail** ➔ `PES_EMAIL`
- **Tipo/Interesses** ➔ Gravados formatados no campo `PES_OBSERVACAO`
- **Metadados** ➔ `PES_STATUS = 'A'`, `PES_CLIENTE = 'S'`, `PES_DT_CADASTRO`, `PES_ULTIMA_ALTERACAO`.

### 4. Interface Premium
- Design moderno com **Glassmorphism**.
- Layout responsivo para Celular e Desktop.
- Animações de transição entre passos e partículas no Hero.
- QR Code gerado automaticamente no comprovante final.

---

## 💡 Dica de Suporte
Se o backend não conseguir conectar ao Firebird, verifique se o serviço do Firebird está ativo e se o caminho do banco de dados no `.env` está correto para sua máquina.
