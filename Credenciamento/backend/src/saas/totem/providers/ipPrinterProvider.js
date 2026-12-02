const net = require('node:net');
const PrinterProvider = require('./printerProvider');
const { buildTsplMinimalTestPayload } = require('../labelBuilder');

function buildTsplTestLabel() {
  return buildTsplMinimalTestPayload();
}

function normalizeSocketError(error, { host, port }) {
  const errorCode = String(error?.code || '').toUpperCase();
  const address = `${host}:${port}`;

  if (errorCode === 'ECONNREFUSED') {
    const nextError = new Error(`Conexao recusada pela impressora ${address}. Verifique IP, porta e se a impressora esta ligada.`);
    nextError.code = errorCode;
    return nextError;
  }

  if (errorCode === 'EHOSTUNREACH' || errorCode === 'ENETUNREACH') {
    const nextError = new Error(`Nao foi possivel alcancar a impressora ${address}. Verifique rede, gateway e firewall.`);
    nextError.code = errorCode;
    return nextError;
  }

  if (errorCode === 'ETIMEDOUT') {
    const nextError = new Error(`Timeout ao conectar na impressora ${address}.`);
    nextError.code = errorCode;
    return nextError;
  }

  if (!error?.message) {
    const nextError = new Error(`Falha ao enviar dados para a impressora ${address}.`);
    nextError.code = errorCode || 'PRINTER_SOCKET_ERROR';
    return nextError;
  }

  error.code = errorCode || error.code || 'PRINTER_SOCKET_ERROR';
  return error;
}

function validatePrinterSocketConfig(config = {}) {
  const host = String(config.ip || '').trim();
  const port = Number(config.port || 9100);

  if (!host) {
    const error = new Error('IP da impressora nao configurado.');
    error.code = 'TOTEM_PRINTER_IP_MISSING';
    throw error;
  }

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    const error = new Error('Porta da impressora invalida.');
    error.code = 'TOTEM_PRINTER_PORT_INVALID';
    throw error;
  }

  return {
    host,
    port
  };
}

function validateRawTransport(config = {}) {
  const transportMode = String(config.transportMode || 'raw').trim().toLowerCase();

  if (transportMode !== 'raw') {
    const error = new Error('Impressoras IP/rede exigem modo de envio RAW.');
    error.code = 'TOTEM_PRINTER_TRANSPORT_UNSUPPORTED';
    throw error;
  }
}

function writeToSocket(host, port, payload) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let settled = false;

    const finish = (error = null) => {
      if (settled) {
        return;
      }

      settled = true;
      socket.destroy();

      if (error) {
        reject(normalizeSocketError(error, { host, port }));
        return;
      }

      resolve();
    };

    socket.setTimeout(5000);

    socket.once('connect', () => {
      const payloadBuffer = Buffer.isBuffer(payload)
        ? payload
        : Buffer.from(String(payload || ''), 'utf8');
      socket.write(payloadBuffer, (error) => {
        if (error) {
          finish(error);
          return;
        }

        socket.end();
      });
    });

    socket.once('timeout', () => {
      const error = new Error(`Timeout ao conectar na impressora ${host}:${port}.`);
      error.code = 'ETIMEDOUT';
      finish(error);
    });

    socket.once('error', (error) => {
      finish(error);
    });

    socket.once('close', (hadError) => {
      if (!hadError) {
        finish();
      }
    });

    socket.connect(port, host);
  });
}

function connectToSocket(host, port) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let settled = false;

    const finish = (error = null) => {
      if (settled) {
        return;
      }

      settled = true;
      socket.destroy();

      if (error) {
        reject(normalizeSocketError(error, { host, port }));
        return;
      }

      resolve();
    };

    socket.setTimeout(5000);

    socket.once('connect', () => {
      socket.end();
    });

    socket.once('timeout', () => {
      const error = new Error(`Timeout ao conectar na impressora ${host}:${port}.`);
      error.code = 'ETIMEDOUT';
      finish(error);
    });

    socket.once('error', (error) => {
      finish(error);
    });

    socket.once('close', (hadError) => {
      if (!hadError) {
        finish();
      }
    });

    socket.connect(port, host);
  });
}

class IpPrinterProvider extends PrinterProvider {
  supports(config = {}) {
    return String(config.connectionType || '').toLowerCase() === 'ip';
  }

  async testConnection(config = {}) {
    if (!this.supports(config)) {
      const error = new Error('A configuracao atual nao usa impressora por IP.');
      error.code = 'TOTEM_PRINTER_CONNECTION_UNSUPPORTED';
      throw error;
    }

    const { host, port } = validatePrinterSocketConfig(config);
    await connectToSocket(host, port);

    return {
      success: true,
      provider: 'ip',
      host,
      port,
      message: `Conexao realizada com sucesso em ${host}:${port}.`
    };
  }

  async printTest(config = {}) {
    if (!this.supports(config)) {
      const error = new Error('A configuracao atual nao usa impressora por IP.');
      error.code = 'TOTEM_PRINTER_CONNECTION_UNSUPPORTED';
      throw error;
    }

    validateRawTransport(config);
    const { host, port } = validatePrinterSocketConfig(config);

    const payload = buildTsplTestLabel(config);
    await writeToSocket(host, port, payload);

    return {
      success: true,
      provider: 'ip',
      host,
      port,
      message: 'Etiqueta de teste enviada para a impressora de rede.'
    };
  }

  async printLabel(config = {}, labelPayload = '') {
    if (!this.supports(config)) {
      const error = new Error('A configuracao atual nao usa impressora por IP.');
      error.code = 'TOTEM_PRINTER_CONNECTION_UNSUPPORTED';
      throw error;
    }

    validateRawTransport(config);
    const { host, port } = validatePrinterSocketConfig(config);

    await writeToSocket(host, port, labelPayload);

    return {
      success: true,
      provider: 'ip',
      host,
      port
    };
  }
}

module.exports = new IpPrinterProvider();
