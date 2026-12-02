class PrinterProvider {
  async listAvailablePrinters() {
    return [];
  }

  async testConnection() {
    throw new Error('Provider de impressao nao suporta teste de conexao nesta etapa.');
  }

  async printTest() {
    throw new Error('Provider de impressao nao suporta teste nesta etapa.');
  }

  async printLabel() {
    throw new Error('Provider de impressao nao suporta impressao nesta etapa.');
  }
}

module.exports = PrinterProvider;
