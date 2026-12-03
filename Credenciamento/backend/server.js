require('dotenv').config();
const express = require('express');
const cors = require('cors');
const Firebird = require('node-firebird');
const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');
const requestContextMiddleware = require('./src/shared/http/requestContextMiddleware');
const notFoundHandler = require('./src/shared/http/notFoundHandler');
const errorHandler = require('./src/shared/http/errorHandler');
const {
  getNetworkIpv4Addresses
} = require('./src/shared/net/networkUtils');
const {
  isAllowedCorsOrigin
} = require('./src/shared/http/urlResolver');
const {
  getDatabaseSchemaHealth,
  assertDatabaseSchemaIsReady
} = require('./src/shared/database/schemaHealthService');
const {
  initializeLicenseModule,
  licenseMiddleware,
  licenseRoutes
} = require('./src/core/license');
const registerSaasEventListeners = require('./src/saas/events/registerSaasEventListeners');
const createLicenseTenantSyncRouter = require('./src/core/license/tenantSync/licenseTenantSyncRoutes');

const app = express();
// A aplicacao recebe trafego externo por um unico reverse proxy (Caddy).
// Deve ser configurado antes de CORS, contexto, cookies e rotas.
app.set('trust proxy', 1);
app.use(requestContextMiddleware);

const technicalFrontendOrigins = [
  'https://admincredenciamento.lmdsistemasdev.qzz.io',
  'https://credenciamento.lmdsistemasdev.qzz.io',
  'https://totemcredenciamento.lmdsistemasdev.qzz.io',
  'https://admin.credenciamento.lmdsistemasdev.qzz.io',
  'https://publico.credenciamento.lmdsistemasdev.qzz.io',
  'https://totem.credenciamento.lmdsistemasdev.qzz.io'
];
const extraAllowedCorsOrigins = [
  ...technicalFrontendOrigins,
  ...String(process.env.CORS_ORIGINS || '')
  .split(',')
  .map((entry) => entry.trim())
  .filter(Boolean)
];

app.use(cors({
  origin(origin, callback) {
    if (isAllowedCorsOrigin(origin, extraAllowedCorsOrigins)) {
      callback(null, true);
      return;
    }

    callback(new Error(`Origin ${origin} nao permitido pelo CORS.`));
  },
  credentials: true
}));

app.use((req, res, next) => {
  if (req.method === 'POST' && req.path === '/api/v1/auth/login') {
    res.once('finish', () => {
      console.info('[AuthProxyDiagnostic]', {
        requestId: req.context?.requestId || null,
        ip: req.ip || null,
        ips: req.ips || [],
        protocol: req.protocol,
        secure: req.secure,
        effectiveClientIp: req.context?.ip || null,
        cloudflareClientIp: req.headers['cf-connecting-ip'] || null,
        forwardedFor: req.headers['x-forwarded-for'] || null,
        forwardedProto: req.headers['x-forwarded-proto'] || null,
        statusCode: res.statusCode
      });
    });
  }
  next();
});

app.use(express.json({ limit: '10mb' }));
app.use('/api/internal/license-control', createLicenseTenantSyncRouter());
app.use('/api/v1/license', licenseRoutes);
app.get('/api/license/status', require('./src/core/license/routes/publicLicenseStatusHandler'));
app.use(licenseMiddleware);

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

// Configura o pool de conexões (máximo 10 conexões simultâneas)
const pool = Firebird.pool(10, fbOptions);

// Set the client lib path if defined
if (process.env.FB_CLIENT_LIB) {
  // Configurações de blob removidas se causarem erro
}

// ─── Helper: run a query and return rows ──────────────────────────────────────
function removeAccents(str) {
  if (!str) return '';
  return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function cleanDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function normalizeCheckinType(value) {
  const normalizedType = removeAccents(String(value || '')).trim().toLowerCase();

  if (
    normalizedType.includes('document')
    || normalizedType.includes('documento')
    || normalizedType.includes('cpf')
    || normalizedType.includes('cnpj')
    || normalizedType === 'doc'
  ) {
    return 'documento';
  }

  if (
    normalizedType.includes('phone')
    || normalizedType.includes('telefone')
    || normalizedType.includes('celular')
    || normalizedType.includes('whatsapp')
    || normalizedType === 'tel'
  ) {
    return 'telefone';
  }

  return 'raw';
}

function resolveLookupType(normalizedType, cleanValue) {
  if (normalizedType === 'documento') {
    return 'documento';
  }

  if (normalizedType === 'telefone') {
    return 'telefone';
  }

  if (cleanValue.length === 11 || cleanValue.length === 14) {
    return 'documento';
  }

  if (cleanValue.length >= 10) {
    return 'telefone';
  }

  return 'raw';
}

function formatDocument(value) {
  const digits = cleanDigits(value);

  if (digits.length === 11) {
    return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  }

  if (digits.length === 14) {
    return digits.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  }

  return digits;
}

function normalizePerfil(value) {
  return removeAccents(String(value || '')).trim().toUpperCase();
}

function formatPerfil(value) {
  const perfilNormalizado = normalizePerfil(value);

  if (!perfilNormalizado) return 'Participante';
  if (perfilNormalizado.startsWith('VISIT')) return 'Visitante';
  if (perfilNormalizado.startsWith('EXPOS')) return 'Expositor';
  if (perfilNormalizado === 'ORGANIZADOR') return 'Organizador';
  if (perfilNormalizado.startsWith('ORGANIZ')) return 'Organizacao';
  if (perfilNormalizado.startsWith('PARTIC')) return 'Participante';

  return String(value || '').trim() || 'Participante';
}

function isPerfilSemEmpresa(value) {
  const perfilNormalizado = normalizePerfil(value);
  return perfilNormalizado.startsWith('VISIT')
    || perfilNormalizado === 'ORGANIZADOR'
    || perfilNormalizado.startsWith('ORGANIZ');
}

function normalizeRowKeys(row) {
  const normalized = {};

  for (const key of Object.keys(row || {})) {
    normalized[key.toUpperCase()] = row[key];
  }

  return normalized;
}

function extractPerfilFromObservacao(value) {
  const observacaoNormalizada = removeAccents(String(value || ''));
  const perfilMatch = observacaoNormalizada.match(/PERFIL\s*:\s*([^\r\n,;|]+)/i);

  return perfilMatch ? perfilMatch[1].trim() : '';
}

function extractPerfilFromPessoa(pessoa) {
  const atividadePessoa = (pessoa.PES_CAMPO_2 || pessoa.CAMPO_2 || '').trim();

  if (atividadePessoa) {
    return atividadePessoa;
  }

  return extractPerfilFromObservacao(pessoa.PES_OBSERVACAO || '');
}

function getPerfilRank(pessoa) {
  const perfil = normalizePerfil(extractPerfilFromPessoa(pessoa));

  if (perfil.startsWith('VISIT') || perfil.startsWith('EXPOS') || perfil.startsWith('ORGANIZ')) {
    return 2;
  }

  if (perfil) {
    return 1;
  }

  return 0;
}

function pickBestPessoa(rows) {
  const pessoas = (rows || []).map(normalizeRowKeys);

  if (pessoas.length === 0) {
    return null;
  }

  pessoas.sort((a, b) => {
    const rankDiff = getPerfilRank(b) - getPerfilRank(a);

    if (rankDiff !== 0) {
      return rankDiff;
    }

    const idDiff = Number(b.PES_ID || 0) - Number(a.PES_ID || 0);

    if (idDiff !== 0) {
      return idDiff;
    }

    return Number(Boolean(String(b.CAMPO_1 || '').trim()))
      - Number(Boolean(String(a.CAMPO_1 || '').trim()));
  });

  return pessoas[0];
}

function queryFirebird(sql, params) {
  return new Promise((resolve, reject) => {
    pool.get((err, db) => {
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
    pool.get((err, db) => {
      if (err) return reject(err);
      db.query(sql, params, (err, result) => {
        db.detach();
        if (err) return reject(err);
        resolve(result);
      });
    });
  });
}




// ─── Helper: get next ingresso ID ─────────────────────────────────────────────
const pessoaBaseSelect = `
  SELECT
    p.PES_ID,
    p.PES_TIPO_PESSOA,
    p.PES_RSOCIAL_NOME,
    p.PES_CNPJ_CPF,
    p.PES_CELULAR,
    p.PES_TELEFONE,
    p.PES_EMAIL,
    p.PES_OBSERVACAO,
    p.PES_FANTASIA_APELIDO,
    p.CAMPO_1,
    p.CAMPO_2,
    p.CAMPO_2 AS PES_CAMPO_2,
    c.CID_NOME
  FROM TB_PESSOA p
  LEFT JOIN TB_CIDADE c ON c.CID_ID = p.PES_CIDADE
`;

async function findPessoaByTelefone(telefone) {
  const cleanTelefone = cleanDigits(telefone);

  if (!cleanTelefone) return null;

  const sql = `
    ${pessoaBaseSelect}
    WHERE TRIM(p.PES_CELULAR) = ? OR TRIM(p.PES_TELEFONE) = ?
    ORDER BY p.PES_ID DESC
  `;
  const rows = await queryFirebird(sql, [cleanTelefone, cleanTelefone]);
  return pickBestPessoa(rows);
}

async function findPessoaByDocumento(documento) {
  const cleanDocumento = cleanDigits(documento);
  const formattedDocumento = formatDocument(cleanDocumento);
  const params = [cleanDocumento];

  if (formattedDocumento !== cleanDocumento) {
    params.push(formattedDocumento);
  }

  const placeholders = params.map(() => '?').join(', ');
  const sql = `
    ${pessoaBaseSelect}
    WHERE TRIM(p.PES_CNPJ_CPF) IN (${placeholders})
    ORDER BY p.PES_ID DESC
  `;
  const rows = await queryFirebird(sql, params);
  return pickBestPessoa(rows);
}

function getNextIngressoId() {
  return new Promise((resolve, reject) => {
    pool.get((err, db) => {
      if (err) return reject(err);

      // 1) Get current value from TB_SEQUENCIAL
      db.query("SELECT SEQ_SEQUENCIAL FROM TB_SEQUENCIAL WHERE SEQ_TABELA = 'TB_INGRESSO'", [], (err1, res1) => {
        if (err1) {
          db.detach();
          return reject(err1);
        }

        let seqVal = 0;
        if (res1 && res1.length > 0) {
          seqVal = res1[0].SEQ_SEQUENCIAL || res1[0].seq_sequencial || 0;
        }

        // 2) Get MAX(ING_ID) from TB_INGRESSO
        db.query("SELECT MAX(ING_ID) AS MAX_ID FROM TB_INGRESSO", [], (err2, res2) => {
          if (err2) {
            db.detach();
            return reject(err2);
          }

          let maxIngId = 0;
          if (res2 && res2.length > 0) {
            maxIngId = res2[0].MAX_ID || res2[0].max_id || 0;
          }

          // Next ID is the greater of the two plus one
          const nextId = Math.max(seqVal, maxIngId) + 1;

          // 3) Update TB_SEQUENCIAL (Insert if not found, otherwise Update)
          if (res1 && res1.length > 0) {
            db.query(
              "UPDATE TB_SEQUENCIAL SET SEQ_SEQUENCIAL = ? WHERE SEQ_TABELA = 'TB_INGRESSO'",
              [nextId],
              (err3) => {
                db.detach();
                if (err3) return reject(err3);
                resolve(nextId);
              }
            );
          } else {
            db.query(
              "INSERT INTO TB_SEQUENCIAL (SEQ_TABELA, SEQ_SEQUENCIAL, SEQ_EMPRESA) VALUES ('TB_INGRESSO', ?, NULL)",
              [nextId],
              (err3) => {
                db.detach();
                if (err3) return reject(err3);
                resolve(nextId);
              }
            );
          }
        });
      });
    });
  });
}

// ─── POST /api/checkin ────────────────────────────────────────────────────────
// Check-in via QR Code no totem de autoatendimento
// Baseado na estrutura real:
// TB_INGRESSO: ING_ID, ING_EMPRESA, ING_PESSOA, ING_TIPO_INGRESSO, ING_STATUS, ING_PEDIDO, ...
// TB_TIPO_INGRESSO: TING_ID, TING_DESCRICAO
app.post('/api/checkin', async (req, res) => {
  try {
    const { value, type } = req.body;
    const normalizedType = normalizeCheckinType(type);
    const cleanValue = cleanDigits(value);
    const lookupType = resolveLookupType(normalizedType, cleanValue);
    console.log('Check-in recebido:', {
      endpoint: '/api/checkin',
      method: req.method,
      body: req.body,
      normalizedType,
      lookupType,
      origin: req.headers.origin || null
    });
    if (!value) {
      return res.status(400).json({ error: 'Nenhum valor informado para check-in.' });
    }
    const ingEmpresa = parseInt(process.env.ING_EMPRESA) || 1;
    const ingTipoIngresso = parseInt(process.env.ING_TIPO_INGRESSO) || 1;
    let pessoa = null;

    // 1) Buscar pessoa conforme o tipo efetivo do lookup
    if (lookupType === 'documento') {
      pessoa = await findPessoaByDocumento(cleanValue);
    } else if (lookupType === 'telefone') {
      pessoa = await findPessoaByTelefone(cleanValue);
    }

    // ── Se não encontrou na TB_PESSOA → mandar para o balcão ──
    if (!pessoa) {
      return res.status(404).json({
        error: 'Cadastro não encontrado! Por favor, dirija-se ao balcão de credenciamento para realizar seu cadastro.'
      });
    }

    const p = normalizeRowKeys(pessoa);

    // Extrair tipo/perfil: prioridade 1: CAMPO_2, prioridade 2: Observação, prioridade 3: Default
    const perfil = formatPerfil(extractPerfilFromPessoa(p));
    const empresa = isPerfilSemEmpresa(perfil) ? '' : (p.CAMPO_1 || '').trim();

    // Buscar descrição do tipo de ingresso (como fallback ou referência)
    let tipoIngressoDesc = '';
    try {
      const tingRows = await queryFirebird(
        'SELECT TING_DESCRICAO FROM TB_TIPO_INGRESSO WHERE TING_ID = ?',
        [ingTipoIngresso]
      );
      if (tingRows && tingRows.length > 0) {
        tipoIngressoDesc = (tingRows[0].TING_DESCRICAO || tingRows[0].ting_descricao || '').trim();
      }
    } catch (e) {
      console.warn('⚠️ Não foi possível buscar TB_TIPO_INGRESSO:', e.message);
    }

    /* 
    // 3) Opcional: Verificar se já tem check-in hoje (Removido a pedido do usuário para permitir múltiplas entradas)
    const checkSql = `
      SELECT FIRST 1
        i.ING_ID,
        i.ING_DT_ENTRADA,
        t.TING_DESCRICAO
      FROM TB_INGRESSO i
      LEFT JOIN TB_TIPO_INGRESSO t ON t.TING_ID = i.ING_TIPO_INGRESSO
      WHERE i.ING_PESSOA = ?
        AND i.ING_EMPRESA = ?
        AND i.ING_STATUS <> 'D'
        AND CAST(i.ING_DT_ENTRADA AS DATE) = CURRENT_DATE
      ORDER BY i.ING_ID DESC
    `;
    const existingCheckin = await queryFirebird(checkSql, [p.PES_ID, ingEmpresa]);

    if (existingCheckin && existingCheckin.length > 0) {
      // Se quiser apenas avisar mas permitir novo registro, pode comentar o return abaixo
      // ...
    }
    */

    // 4) Registrar novo ingresso na TB_INGRESSO
    const nextId = await getNextIngressoId();

    const insertSql = `
      INSERT INTO TB_INGRESSO (
        ING_ID,
        ING_EMPRESA,
        ING_PESSOA,
        ING_TIPO_INGRESSO,
        ING_DT_LANCAMENTO,
        ING_DT_EMISSAO,
        ING_DT_EVENTO,
        ING_DT_ENTRADA,
        ING_STATUS,
        ING_VALOR,
        ING_GERAR_FINANCEIRO
      ) VALUES (
        ?, ?, ?, ?,
        CURRENT_TIMESTAMP,
        CURRENT_DATE,
        CURRENT_DATE,
        CURRENT_TIMESTAMP,
        'A',
        0,
        'N'
      )
    `;
    await executeFirebird(insertSql, [nextId, ingEmpresa, p.PES_ID, ingTipoIngresso]);

    console.log(`✅ Check-in realizado: ${p.PES_RSOCIAL_NOME} (PES_ID: ${p.PES_ID}, ING_ID: ${nextId}, Empresa: ${ingEmpresa})`);

    return res.json({
      success: true,
      already_checked_in: false,
      nome: p.PES_RSOCIAL_NOME,
      documento: p.PES_CNPJ_CPF,
      tipo: perfil,
      tipo_ingresso: perfil || tipoIngressoDesc,
      ...(empresa ? { empresa } : {}),
      cidade: p.CID_NOME ? p.CID_NOME.trim() : '',
      telefone: (p.PES_CELULAR || p.PES_TELEFONE || '').trim(),
      ingresso_id: nextId
    });

  } catch (err) {
    console.error('Erro no check-in:', err);
    return res.status(500).json({ error: 'Erro ao processar check-in: ' + err.message });
  }
});

/* const PORT = HTTP_PORT;

function startServers() {
  const logStartup = (protocol, port) => {
    console.log(`\nServidor rodando em ${protocol}://localhost:${port}`);
    console.log(`Health check: ${protocol}://localhost:${port}/api/health`);
    console.log(`Totem: ${protocol}://localhost:${port}/index.html`);
    console.log(`Empresa: ${process.env.ING_EMPRESA || 1}`);
    console.log(`Tipo Ingresso: ${process.env.ING_TIPO_INGRESSO || 1}`);
    console.log(`Conectando ao Firebird em ${fbOptions.host}:${fbOptions.port}...`);
  };

  http.createServer(app).listen(HTTP_PORT, () => {
    logStartup('http', HTTP_PORT);
  });

  if (HTTPS_KEY_PATH && HTTPS_CERT_PATH) {
    const keyExists = fs.existsSync(HTTPS_KEY_PATH);
    const certExists = fs.existsSync(HTTPS_CERT_PATH);

    if (!keyExists || !certExists) {
      console.warn('HTTPS nao iniciado. Verifique HTTPS_KEY_PATH e HTTPS_CERT_PATH.');
      return;
    }

    const httpsOptions = {
      key: fs.readFileSync(HTTPS_KEY_PATH),
      cert: fs.readFileSync(HTTPS_CERT_PATH)
    };

    if (HTTPS_CA_PATH && fs.existsSync(HTTPS_CA_PATH)) {
      httpsOptions.ca = fs.readFileSync(HTTPS_CA_PATH);
    }

    https.createServer(httpsOptions, app).listen(HTTPS_PORT, () => {
      logStartup('https', HTTPS_PORT);
    });
    return;
  }

  console.log('HTTPS desativado. Configure HTTPS_KEY_PATH e HTTPS_CERT_PATH para habilitar acesso seguro no navegador Android.');
}

startServers(); */

// ─── GET /api/tipos-ingresso ──────────────────────────────────────────────────
// Lista os tipos de ingresso disponíveis
app.get('/api/tipos-ingresso', async (req, res) => {
  try {
    const rows = await queryFirebird('SELECT TING_ID, TING_DESCRICAO FROM TB_TIPO_INGRESSO ORDER BY TING_ID', []);
    const tipos = (rows || []).map(r => ({
      id: r.TING_ID || r.ting_id,
      descricao: (r.TING_DESCRICAO || r.ting_descricao || '').trim()
    }));
    res.json(tipos);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar tipos de ingresso: ' + err.message });
  }
});

// ─── GET /api/ingresso-colunas ────────────────────────────────────────────────
// Diagnóstico: lista as colunas da TB_INGRESSO para verificação
app.get('/api/ingresso-colunas', async (req, res) => {
  try {
    const sql = `
      SELECT rf.RDB$FIELD_NAME AS COLUNA,
             f.RDB$FIELD_TYPE AS TIPO,
             rf.RDB$NULL_FLAG AS NOT_NULL
      FROM RDB$RELATION_FIELDS rf
      JOIN RDB$FIELDS f ON f.RDB$FIELD_NAME = rf.RDB$FIELD_SOURCE
      WHERE rf.RDB$RELATION_NAME = 'TB_INGRESSO'
      ORDER BY rf.RDB$FIELD_POSITION
    `;
    const rows = await queryFirebird(sql, []);
    const colunas = (rows || []).map(r => ({
      nome: (r.COLUNA || r.coluna || '').trim(),
      tipo: r.TIPO || r.tipo,
      obrigatorio: (r.NOT_NULL || r.not_null) === 1
    }));
    res.json(colunas);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar colunas: ' + err.message });
  }
});

// ─── Serve frontend estático (Legacy) ───────────────────────────────────────────

// ─── SaaS Routes ──────────────────────────────────────────────────────────────
const authRoutes = require('./src/saas/routes/authRoutes');
const adminRoutes = require('./src/saas/routes/adminRoutes');
const publicRoutes = require('./src/saas/routes/publicRoutes');
const totemRoutes = require('./src/saas/routes/totemRoutes');

registerSaasEventListeners();
app.use(express.static(path.join(__dirname, '..', 'frontend')));
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/public', publicRoutes);
app.use('/api/v1/totem', totemRoutes);

app.get('/api/health', async (req, res) => {
  let firebird = {
    status: 'ok',
    message: 'Conexao com Firebird estabelecida com sucesso.'
  };
  let databaseSchema = {
    status: 'ok'
  };

  try {
    await queryFirebird('SELECT 1 FROM RDB$DATABASE', []);
  } catch (error) {
    firebird = {
      status: 'error',
      message: `Falha na conexao com Firebird: ${error.message}`
    };
  }

  try {
    databaseSchema = await getDatabaseSchemaHealth();
  } catch (error) {
    databaseSchema = {
      status: 'error',
      message: error.message
    };
  }

  const isHealthy = firebird.status === 'ok' && databaseSchema.status === 'ok';

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'ok' : 'error',
    services: {
      firebird,
      databaseSchema
    }
  });
});

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/api/health-legacy-disabled', async (req, res) => {
  try {
    console.log('Health recebido:', {
      endpoint: '/api/health',
      method: req.method,
      origin: req.headers.origin || null
    });
    await queryFirebird('SELECT 1 FROM RDB$DATABASE', []);
    res.json({ status: 'ok', message: 'Conexão com Firebird estabelecida com sucesso!' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Falha na conexão com Firebird: ' + err.message });
  }
});

// ─── Start server ─────────────────────────────────────────────────────────────
const HTTP_PORT = Number(process.env.SERVER_PORT || 3002);
const HTTPS_PORT = Number(process.env.HTTPS_PORT || 3443);
const HTTPS_KEY_PATH = process.env.HTTPS_KEY_PATH || '';
const HTTPS_CERT_PATH = process.env.HTTPS_CERT_PATH || '';
const HTTPS_CA_PATH = process.env.HTTPS_CA_PATH || '';
const SERVER_HOST = process.env.SERVER_HOST || '0.0.0.0';

function startServers() {
  const logStartup = (label, protocol, port) => {
    const localUrl = `${protocol}://localhost:${port}`;
    const networkUrls = getNetworkIpv4Addresses().map((address) => `${protocol}://${address}:${port}`);

    console.log(`\n${label} iniciado:`);
    console.log(`- Local: ${localUrl}`);
    for (const networkUrl of networkUrls) {
      console.log(`- Rede: ${networkUrl}`);
    }
    console.log(`- Health: ${localUrl}/api/health`);
    console.log(`- Empresa: ${process.env.ING_EMPRESA || 1}`);
    console.log(`- Tipo Ingresso: ${process.env.ING_TIPO_INGRESSO || 1}`);
    console.log(`- Firebird: ${fbOptions.host}:${fbOptions.port}`);
  };

  http.createServer(app).listen(HTTP_PORT, SERVER_HOST, () => {
    logStartup('Backend', 'http', HTTP_PORT);
  });

  if (!HTTPS_KEY_PATH || !HTTPS_CERT_PATH) {
    console.log('HTTPS desativado. Configure HTTPS_KEY_PATH e HTTPS_CERT_PATH para habilitar acesso seguro no navegador Android.');
    return;
  }

  const keyExists = fs.existsSync(HTTPS_KEY_PATH);
  const certExists = fs.existsSync(HTTPS_CERT_PATH);

  if (!keyExists || !certExists) {
    console.warn('HTTPS nao iniciado. Verifique HTTPS_KEY_PATH e HTTPS_CERT_PATH.');
    return;
  }

  const httpsOptions = {
    key: fs.readFileSync(HTTPS_KEY_PATH),
    cert: fs.readFileSync(HTTPS_CERT_PATH)
  };

  if (HTTPS_CA_PATH && fs.existsSync(HTTPS_CA_PATH)) {
    httpsOptions.ca = fs.readFileSync(HTTPS_CA_PATH);
  }

  https.createServer(httpsOptions, app).listen(HTTPS_PORT, SERVER_HOST, () => {
    logStartup('Backend HTTPS', 'https', HTTPS_PORT);
  });
}

app.use(notFoundHandler);
app.use(errorHandler);

async function bootstrapApplication() {
  const schemaHealth = await assertDatabaseSchemaIsReady();
  console.log(`[DatabaseSchema] OK - ${schemaHealth.requiredColumns} colunas criticas validadas.`);
  await initializeLicenseModule();
  startServers();
}

bootstrapApplication().catch((error) => {
  if (error?.code === 'DATABASE_SCHEMA_OUTDATED' && error?.details) {
    console.error('[DatabaseSchema]', JSON.stringify(error.details, null, 2));
  }
  console.error('[BootstrapError]', error);
  process.exit(1);
});

/* Legacy duplicate startup log removed
(function logServerStartup(protocol, port) {
  console.log(`\n🚀 Servidor rodando em http://localhost:${PORT}`);
  console.log(`📋 Health check: http://localhost:${PORT}/api/health`);
  console.log(`📱 Totem: http://localhost:${PORT}/index.html`);
  console.log(`🏢 Empresa: ${process.env.ING_EMPRESA || 1}`);
  console.log(`🎫 Tipo Ingresso: ${process.env.ING_TIPO_INGRESSO || 1}`);
  console.log(`🔥 Conectando ao Firebird em ${fbOptions.host}:${fbOptions.port}...`);
});
*/
