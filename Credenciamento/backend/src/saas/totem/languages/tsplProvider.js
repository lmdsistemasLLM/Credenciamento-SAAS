const PrinterLanguageProvider = require('./printerLanguageProvider');
const { buildTsplLabelPayload } = require('../labelBuilder');

class TsplProvider extends PrinterLanguageProvider {
  constructor() { super('TSPL'); }
  buildLabel(labelModel, config) { return buildTsplLabelPayload(labelModel, config); }
}

module.exports = new TsplProvider();
