const PrinterLanguageProvider = require('./printerLanguageProvider');

const clean = (value) => String(value || '').replace(/[\^~\r\n]/g, ' ').trim();

class ZplProvider extends PrinterLanguageProvider {
  constructor() { super('ZPL'); }
  buildLabel(label, config = {}) {
    const density = Math.min(30, Math.max(0, Number(config.density || 8) * 2));
    const fields = (label.visibleFields || []).slice(0, 3);
    const lines = ['^XA', `^MD${density}`, '^LH20,20', `^FO20,20^A0N,28,28^FD${clean(label.event)}^FS`];
    fields.forEach((field, index) => lines.push(`^FO20,${65 + index * 38}^A0N,24,24^FD${clean(field.label)}: ${clean(field.value)}^FS`));
    if (label.activeQrcodeValue) lines.push(`^FO620,25^BQN,2,5^FDLA,${clean(label.activeQrcodeValue)}^FS`);
    if (label.diagnostic) {
      lines.push('^FO2,2^GB795,315,2^FS');
      lines.push(`^FO20,260^BCN,35,N,N,N^FD${clean(label.barcodeValue || '7891234567895')}^FS`);
    }
    lines.push(`^PQ${Number(config.copies || 1)}`, '^XZ');
    return lines.join('\r\n');
  }
}

module.exports = new ZplProvider();
