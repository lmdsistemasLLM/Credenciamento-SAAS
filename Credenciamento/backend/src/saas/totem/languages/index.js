const tsplProvider = require('./tsplProvider');
const zplProvider = require('./zplProvider');
const eplProvider = require('./eplProvider');
const escposProvider = require('./escposProvider');
const driverProvider = require('./driverProvider');

const providers = new Map([
  ['TSPL', tsplProvider],
  ['ZPL', zplProvider],
  ['EPL', eplProvider],
  ['ESC/POS', escposProvider],
  ['DRIVER', driverProvider]
]);

function normalizeLanguage(value) {
  return String(value || 'AUTO').trim().toUpperCase() || 'AUTO';
}

// Mesmas regras de shared/printing/detectPrinterLanguage.js (usado no painel).
function detectLanguage(config = {}) {
  const identity = [config.printerName, config.driverName, config.printerModel].filter(Boolean).join(' ').toLowerCase();
  if (/ppla/.test(identity)) return { language: null, method: 'inconclusive' };
  if (/lp ?2844|tlp ?2844|lp ?2824|tlp ?2824|\bepl2?\b|pplb/.test(identity)) return { language: 'EPL', method: 'printer-name' };
  if (/zdesigner|zebra|\bzpl|pplz|gc420|gk420|gx420|zd2|zd4|zd6|zt2|zt4/.test(identity)) return { language: 'ZPL', method: 'printer-name' };
  if (/epson|tm-?t\d|bematech|daruma|esc.?pos|pos-?58|pos-?80|elgin i[789]|elgin vox|receipt|cupom/.test(identity)) return { language: 'ESC/POS', method: 'printer-name' };
  if (/\btsc\b|tspl|tdp-|ttp-|te2\d\d|elgin|godex|gprinter|gainscha|xprinter|argox|rongta|knup|tanca/.test(identity)) return { language: 'TSPL', method: 'printer-name' };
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
