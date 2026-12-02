const PrinterLanguageProvider = require('./printerLanguageProvider');

class EscPosProvider extends PrinterLanguageProvider {
  constructor() { super('ESC/POS'); }
  buildLabel(label, config = {}) {
    const fields = (label.visibleFields || []).slice(0, 3);
    const text = [label.event, ...fields.map((field) => `${field.label}: ${field.value}`), label.activeQrcodeValue || '', '', ''].join('\n');
    return Buffer.concat([
      Buffer.from([0x1b, 0x40]),
      Buffer.from(text, 'utf8'),
      Buffer.from([0x1d, 0x56, 0x00])
    ]);
  }
}

module.exports = new EscPosProvider();
