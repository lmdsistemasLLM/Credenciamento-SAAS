const Firebird = require('node-firebird');
require('dotenv').config();

const options = {
  host: process.env.HOST || 'localhost',
  port: parseInt(process.env.PORT) || 3050,
  database: process.env.DATABASE || 'C:\\DATAGOO CLIENTES\\Clientes Firebird 3\\Dados\\sicredi\\DADOS.FDB',
  user: process.env.FB_USER || 'SYSDBA',
  password: process.env.FB_PASSWORD || 'masterkey',
  lowercase_keys: false,
  role: null,
  pageSize: 4096
};

console.log('--- TESTE DE CONEXÃO FIREBIRD ---');
console.log('Conectando em:', options.database);

Firebird.attach(options, function(err, db) {
  if (err) {
    console.error('❌ ERRO AO CONECTAR:', err.message);
    process.exit(1);
  }

  console.log('✅ CONECTADO COM SUCESSO!');

  // Testando busca de cidades
  const sql = 'SELECT FIRST 10 DISTINCT PES_CIDADE FROM TB_PESSOA WHERE PES_CIDADE IS NOT NULL';
  db.query(sql, [], function(err, result) {
    if (err) {
      console.error('❌ ERRO NA CONSULTA:', err.message);
    } else {
      console.log('📊 RESULTADO (Primeiras 10 cidades):');
      console.table(result);
      if (result.length === 0) {
        console.log('⚠️ A tabela TB_PESSOA parece estar vazia ou não tem cidades preenchidas.');
      }
    }
    db.detach();
    console.log('--- TESTE FINALIZADO ---');
  });
});
