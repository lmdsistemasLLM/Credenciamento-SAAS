const PrinterLanguageProvider = require('./printerLanguageProvider');

const clean = (value) => String(value || '').replace(/["\r\n]/g, ' ').trim();

class EplProvider extends PrinterLanguageProvider {
  constructor() { super('EPL'); }
  buildLabel(label, config = {}) {
    const fields = (label.visibleFields || []).slice(0, 3);
    const lines = ['N', `D${Math.min(15, Math.max(1, Number(config.density || 8)))}`, `A20,20,0,3,1,1,N,"${clean(label.event)}"`];
    fields.forEach((field, index) => lines.push(`A20,${65 + index * 38},0,2,1,1,N,"${clean(field.label)}: ${clean(field.value)}"`));
    if (label.activeQrcodeValue) lines.push(`b620,25,Q,m2,s5,eL,"${clean(label.activeQrcodeValue)}"`);
    if (label.diagnostic) {
      lines.push('X2,2,2,795,315');
      lines.push(`B20,260,0,1,2,4,35,N,"${clean(label.barcodeValue || '7891234567895')}"`);
    }
    lines.push(`P${Number(config.copies || 1)}`);
    return lines.join('\r\n');
  }
}

module.exports = new EplProvider();
