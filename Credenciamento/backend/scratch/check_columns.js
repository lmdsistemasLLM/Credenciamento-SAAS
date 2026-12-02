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
    SELECT rf.RDB$FIELD_NAME AS COLUNA
    FROM RDB$RELATION_FIELDS rf
    WHERE rf.RDB$RELATION_NAME = 'TB_PESSOA'
    ORDER BY rf.RDB$FIELD_POSITION
  `;
  db.query(sql, [], (err, rows) => {
    db.detach();
    if (err) {
      console.error('Erro na query:', err.message);
      process.exit(1);
    }
    console.log('Colunas da TB_PESSOA:');
    console.log(rows.map(r => r.COLUNA.trim()).join(', '));
  });
});
