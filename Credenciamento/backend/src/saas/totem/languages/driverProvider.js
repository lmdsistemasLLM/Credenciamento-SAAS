const PrinterLanguageProvider = require('./printerLanguageProvider');

// "DRIVER": a etiqueta vai como imagem pelo driver do Windows, entao funciona em
// qualquer impressora (A4, jato de tinta, termica de cupom ou de etiqueta).
// O desenho e feito pelo robo de impressao a partir do renderSpec; o conteudo
// RAW abaixo e so um marcador.
class DriverProvider extends PrinterLanguageProvider {
  constructor() { super('DRIVER'); }
  buildLabel() {
    return Buffer.from('LMD-DRIVER-IMAGE\r\n', 'ascii');
  }
}

module.exports = new DriverProvider();
