const tsplProvider = require('./tsplProvider');
const zplProvider = require('./zplProvider');
const eplProvider = require('./eplProvider');
const escposProvider = require('./escposProvider');

const providers = new Map([
  ['TSPL', tsplProvider],
  ['ZPL', zplProvider],
  ['EPL', eplProvider],
  ['ESC/POS', escposProvider]
]);

function normalizeLanguage(value) {
  return String(value || 'AUTO').trim().toUpperCase() || 'AUTO';
}

function detectLanguage(config = {}) {
  const identity = String(config.printerName || '').toLowerCase();
  if (/zebra|zpl/.test(identity)) return { language: 'ZPL', method: 'printer-name' };
  if (/epson|bematech|daruma|esc.?pos/.test(identity)) return { language: 'ESC/POS', method: 'printer-name' };
  if (/elgin|tsc|godex|argox|tspl/.test(identity)) return { language: 'TSPL', method: 'printer-name' };
  if (/epl/.test(identity)) return { language: 'EPL', method: 'printer-name' };
  return { language: null, method: 'inconclusive' };
}

function resolve(config = {}) {
  const configured = normalizeLanguage(config.printerLanguage || config.model);
  const detection = configured === 'AUTO'
    ? detectLanguage(config)
    : { language: configured, method: 'configured' };
  return {
    ...detection,
    provider: detection.language ? providers.get(detection.language) || null : null
  };
}

module.exports = { providers, normalizeLanguage, detectLanguage, resolve };
