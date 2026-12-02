require('dotenv').config();
const Firebird = require('node-firebird');

const fbOptions = {
  host: process.env.HOST || '127.0.0.1',
  port: 3050,
  database: process.env.DATABASE,
  user: process.env.FB_USER || 'SYSDBA',
  password: process.env.FB_PASSWORD || 'masterkey',
  lowercase_keys: false
};

Firebird.attach(fbOptions, (err, db) => {
  if (err) {
    console.error('Erro ao conectar:', err.message);
    process.exit(1);
  }
  const sql = `
    SELECT FIRST 5 PES_RSOCIAL_NOME, PES_CNPJ_CPF, PES_CELULAR
    FROM TB_PESSOA
    WHERE PES_STATUS = 'A'
    ORDER BY PES_ID DESC
  `;
  db.query(sql, [], (err, rows) => {
    db.detach();
    if (err) {
      console.error('Erro na query:', err.message);
      process.exit(1);
    }
    console.log('Alguns registros para teste:');
    rows.forEach(r => {
      console.log(`Nome: ${r.PES_RSOCIAL_NOME.trim()} | Doc: ${r.PES_CNPJ_CPF.trim()} | Cel: ${r.PES_CELULAR ? r.PES_CELULAR.trim() : 'N/A'}`);
    });
  });
});
