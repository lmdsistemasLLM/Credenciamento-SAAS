class PrinterLanguageProvider {
  constructor(language) {
    this.language = language;
  }

  buildLabel() {
    throw new Error(`Provider ${this.language} nao implementa geracao de etiqueta.`);
  }
}

module.exports = PrinterLanguageProvider;
