require('dotenv').config();
const express = require('express');
const cors = require('cors');
const Firebird = require('node-firebird');

const app = express();
app.use(cors());
app.use(express.json());

// ─── Firebird connection options ───────────────────────────────────────────────
const fbOptions = {
  host: process.env.HOST || '127.0.0.1',
  port: 3050,
  database: process.env.DATABASE || 'C:\\DATAGOO CLIENTES\\Clientes Firebird 3\\Dados\\sicredi\\DADOS.FDB',
  user: process.env.FB_USER || 'SYSDBA',
  password: process.env.FB_PASSWORD || 'masterkey',
  lowercase_keys: false,
  role: null,
  pageSize: 4096,
  retryConnectionInterval: 1000 // Tenta reconectar se falhar
};

// Set the client lib path if defined
if (process.env.FB_CLIENT_LIB) {
  // Configurações de blob removidas se causarem erro
}

// ─── Helper: run a query and return rows ──────────────────────────────────────
function removeAccents(str) {
  if (!str) return '';
  return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function queryFirebird(sql, params) {
  return new Promise((resolve, reject) => {
    Firebird.attach(fbOptions, (err, db) => {
      if (err) return reject(err);
      db.query(sql, params, (err, result) => {
        db.detach();
        if (err) return reject(err);
        resolve(result);
      });
    });
  });
}

// ─── Helper: execute insert/update ────────────────────────────────────────────
function executeFirebird(sql, params) {
  return new Promise((resolve, reject) => {
    Firebird.attach(fbOptions, (err, db) => {
      if (err) return reject(err);
      db.query(sql, params, (err, result) => {
        db.detach();
        if (err) return reject(err);
        resolve(result);
      });
    });
  });
}

// ─── Helper: get next sequence ID ─────────────────────────────────────────────
function getNextId() {
  return new Promise((resolve, reject) => {
    Firebird.attach(fbOptions, (err, db) => {
      if (err) return reject(err);
      // Try common generator names used in Firebird
      const generators = ['GEN_PES_ID', 'GEN_TB_PESSOA_ID', 'GEN_PESSOA_ID', 'GEN_ID_PESSOA'];
      let tried = 0;

      function tryGenerator(genName) {
        db.query(`SELECT GEN_ID(${genName}, 1) AS NEXT_ID FROM RDB$DATABASE`, [], (err, result) => {
          if (!err && result && result.length > 0) {
            const id = result[0].NEXT_ID || result[0].next_id;
            db.detach();
            return resolve(id);
          }
          tried++;
          if (tried < generators.length) {
            tryGenerator(generators[tried]);
          } else {
            // Fallback: get max id + 1
            db.query('SELECT MAX(PES_ID) AS MAX_ID FROM TB_PESSOA', [], (err2, result2) => {
              db.detach();
              if (err2) return reject(err2);
              const maxId = (result2 && result2[0] && (result2[0].MAX_ID || result2[0].max_id)) || 0;
              resolve(maxId + 1);
            });
          }
        });
      }

      tryGenerator(generators[0]);
    });
  });
}

// ─── Validation helpers ────────────────────────────────────────────────────────
function cleanDoc(doc) {
  return doc ? doc.replace(/\D/g, '') : '';
}

function isValidCPF(v) {
  if (!v || v.length !== 11 || /^(\d)\1+$/.test(v)) return false;
  let s = 0;
  for (let i = 0; i < 9; i++) s += parseInt(v.charAt(i)) * (10 - i);
  let r = (s * 10) % 11;
  if (r === 10 || r === 11) r = 0;
  if (r !== parseInt(v.charAt(9))) return false;
  s = 0;
  for (let i = 0; i < 10; i++) s += parseInt(v.charAt(i)) * (11 - i);
  r = (s * 10) % 11;
  if (r === 10 || r === 11) r = 0;
  return r === parseInt(v.charAt(10));
}

function isValidCNPJ(v) {
  if (!v || v.length !== 14 || /^(\d)\1+$/.test(v)) return false;
  let size = v.length - 2;
  let numbers = v.substring(0, size);
  let digits = v.substring(size);
  let sum = 0;
  let pos = size - 7;
  for (let i = size; i >= 1; i--) {
    sum += numbers.charAt(size - i) * pos--;
    if (pos < 2) pos = 9;
  }
  let result = sum % 11 < 2 ? 0 : 11 - (sum % 11);
  if (result != digits.charAt(0)) return false;
  size = size + 1;
  numbers = v.substring(0, size);
  sum = 0;
  pos = size - 7;
  for (let i = size; i >= 1; i--) {
    sum += numbers.charAt(size - i) * pos--;
    if (pos < 2) pos = 9;
  }
  result = sum % 11 < 2 ? 0 : 11 - (sum % 11);
  return result == digits.charAt(1);
}

// ─── GET /api/pessoa/:cpf_cnpj ─────────────────────────────────────────────────
// Consulta pessoa por CPF/CNPJ
app.get('/api/pessoa/:cpf_cnpj', async (req, res) => {
  try {
    const doc = cleanDoc(req.params.cpf_cnpj);
    if (!doc) return res.status(400).json({ error: 'Documento não informado.' });

    // Removemos a validação de checksum na consulta (GET) para permitir encontrar 
    // registros que possam ter sido salvos sem validação no passado.
    // Apenas validamos o checksum no cadastro (POST).

    const sql = `
      SELECT
        p.PES_ID,
        p.PES_TIPO_PESSOA,
        p.PES_RSOCIAL_NOME,
        p.PES_CNPJ_CPF,
        c.CID_NOME AS PES_CIDADE,
        p.PES_TELEFONE,
        p.PES_CELULAR,
        p.PES_EMAIL,
        p.PES_OBSERVACAO
      FROM TB_PESSOA p
      LEFT JOIN TB_CIDADE c ON c.CID_ID = p.PES_CIDADE
      WHERE TRIM(p.PES_CNPJ_CPF) = ?
    `;

    const rows = await queryFirebird(sql, [doc]);

    if (!rows || rows.length === 0) {
      return res.json({ found: false });
    }

    const row = rows[0];
    // Normalize keys to uppercase
    const pessoa = {};
    for (const key of Object.keys(row)) {
      pessoa[key.toUpperCase()] = row[key];
    }

    return res.json({ found: true, pessoa });
  } catch (err) {
    console.error('Erro ao consultar pessoa:', err);
    return res.status(500).json({ error: 'Erro ao consultar banco de dados: ' + err.message });
  }
});

// ─── GET /api/cidades ──────────────────────────────────────────────────────────
// Busca lista de cidades únicas cadastradas
app.get('/api/cidades', async (req, res) => {
  console.log('🔍 Buscando nomes de cidades na tabela TB_CIDADE...');
  try {
    const sql = 'SELECT CID_NOME FROM TB_CIDADE WHERE CID_NOME IS NOT NULL ORDER BY CID_NOME';
    const rows = await queryFirebird(sql, []);
    
    const cidades = rows.map(r => {
      const val = r.CID_NOME || r.cid_nome || '';
      return val.trim().toUpperCase();
    }).filter(v => v !== '');

    const uniqueCidades = [...new Set(cidades)];
    return res.json(uniqueCidades);
  } catch (err) {
    console.error('❌ Erro ao buscar cidades:', err.message);
    return res.status(500).json({ error: 'Erro ao buscar cidades: ' + err.message });
  }
});

// ─── POST /api/credenciamento ──────────────────────────────────────────────────
// Salva ou atualiza credenciamento
app.post('/api/credenciamento', async (req, res) => {
  try {
    const {
      cpf_cnpj,
      nome,
      cidade,
      telefone,
      email,
      tipo,
      interesses,
      org_password,
      empresa
    } = req.body;

    const doc = cleanDoc(cpf_cnpj || '');

    // Validação especial para Organização
    let validadoOrg = 'N';
    if (tipo === 'Organização') {
      const senhaEsperada = process.env.ORG_PASSWORD || 'sicredi2024';
      if (!org_password || org_password !== senhaEsperada) {
        return res.status(403).json({ error: 'Senha da organização inválida.' });
      }
      validadoOrg = 'S';
    }

    const isValid = doc.length === 11 ? isValidCPF(doc) : (doc.length === 14 ? isValidCNPJ(doc) : false);
    if (!isValid) {
      return res.status(400).json({ error: 'CPF ou CNPJ inválido.' });
    }
    if (!nome || nome.trim().length < 2) {
      return res.status(400).json({ error: 'Nome é obrigatório.' });
    }
    if (!cidade || cidade.trim().length < 2) {
      return res.status(400).json({ error: 'Cidade é obrigatória.' });
    }
    if (!telefone || cleanDoc(telefone).length < 10) {
      return res.status(400).json({ error: 'Telefone inválido.' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'E-mail inválido.' });
    }
    if (!tipo) {
      return res.status(400).json({ error: 'Tipo de participante é obrigatório.' });
    }

    // Buscar CID_ID pelo nome da cidade
    const citySql = 'SELECT FIRST 1 CID_ID FROM TB_CIDADE WHERE TRIM(UPPER(CID_NOME)) = ?';
    const cityRows = await queryFirebird(citySql, [cidade.trim().toUpperCase()]);
    const cidId = cityRows.length > 0 ? cityRows[0].CID_ID : null;

    // Se a cidade não existir, podemos ou retornar erro ou usar um valor padrão (como null ou ID 1)
    // Para este sistema, vamos usar o ID encontrado ou null
    const finalCidade = cidId;

    // Montar observação
    const interessesStr = Array.isArray(interesses) && interesses.length > 0
      ? removeAccents(interesses.join(', '))
      : 'Nenhum informado';
    
    const observacao = `INTERESSES: ${interessesStr.toUpperCase()}\nPERFIL: ${tipo}\nVALIDADO: ${validadoOrg}`;

    // Tipo de pessoa: F = Pessoa Física (CPF 11 dígitos), J = Pessoa Jurídica (CNPJ 14 dígitos)
    const tipoPessoa = doc.length === 11 ? 'F' : 'J';
    const telLimpo = cleanDoc(telefone);

    // Verificar se já existe
    const checkSql = 'SELECT PES_ID FROM TB_PESSOA WHERE PES_CNPJ_CPF = ?';
    const existing = await queryFirebird(checkSql, [doc]);

    if (existing && existing.length > 0) {
      // UPDATE
      const updateSql = `
        UPDATE TB_PESSOA SET
          PES_RSOCIAL_NOME = ?,
          PES_CIDADE = ?,
          PES_TELEFONE = ?,
          PES_CELULAR = ?,
          PES_EMAIL = ?,
          PES_OBSERVACAO = ?,
          CAMPO_1 = ?,
          PES_ULTIMA_ALTERACAO = CURRENT_TIMESTAMP
        WHERE PES_CNPJ_CPF = ?
      `;
      await executeFirebird(updateSql, [
        nome.trim().toUpperCase(),
        finalCidade,
        telLimpo,
        telLimpo,
        email.trim().toLowerCase(),
        observacao,
        empresa ? empresa.trim().toUpperCase() : null,
        doc
      ]);

      return res.json({ success: true, action: 'updated', message: 'Credenciamento atualizado com sucesso!' });
    } else {
      // INSERT - precisa do próximo ID
      const nextId = await getNextId();

      const insertSql = `
        INSERT INTO TB_PESSOA (
          PES_ID,
          PES_TIPO_PESSOA,
          PES_RSOCIAL_NOME,
          PES_CNPJ_CPF,
          PES_CIDADE,
          PES_TELEFONE,
          PES_CELULAR,
          PES_EMAIL,
          PES_OBSERVACAO,
          CAMPO_1,
          PES_DT_CADASTRO,
          PES_STATUS,
          PES_CLIENTE,
          PES_ULTIMA_ALTERACAO
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_DATE, 'A', 'S', CURRENT_TIMESTAMP
        )
      `;
      await executeFirebird(insertSql, [
        nextId,
        tipoPessoa,
        nome.trim().toUpperCase(),
        doc,
        finalCidade,
        telLimpo,
        telLimpo,
        email.trim().toLowerCase(),
        observacao,
        empresa ? empresa.trim().toUpperCase() : null
      ]);

      return res.json({ success: true, action: 'created', message: 'Credenciamento realizado com sucesso!', id: nextId });
    }
  } catch (err) {
    console.error('Erro ao salvar credenciamento:', err);
    return res.status(500).json({ error: 'Erro ao salvar no banco de dados: ' + err.message });
  }
});

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/api/health', async (req, res) => {
  try {
    await queryFirebird('SELECT 1 FROM RDB$DATABASE', []);
    res.json({ status: 'ok', message: 'Conexão com Firebird estabelecida com sucesso!' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Falha na conexão com Firebird: ' + err.message });
  }
});

// ─── Start server ─────────────────────────────────────────────────────────────
const PORT = process.env.SERVER_PORT || 3001;
app.listen(PORT, () => {
  console.log(`\n🚀 Servidor rodando em http://localhost:${PORT}`);
  console.log(`📋 Health check: http://localhost:${PORT}/api/health`);
  console.log(`🔥 Conectando ao Firebird em ${fbOptions.host}:${fbOptions.port}...`);
});
