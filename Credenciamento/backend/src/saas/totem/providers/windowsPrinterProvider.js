const { execFile } = require('child_process');
const PrinterProvider = require('./printerProvider');

function runPowerShell(command) {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-Command', command],
      {
        windowsHide: true,
        timeout: 5000
      },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(stderr || error.message || 'Falha ao consultar impressoras do Windows.'));
          return;
        }

        resolve(stdout);
      }
    );
  });
}

class WindowsPrinterProvider extends PrinterProvider {
  async listAvailablePrinters() {
    if (process.platform !== 'win32') {
      return {
        supported: false,
        printers: [],
        strategy: 'windows-host-only'
      };
    }

    try {
      const stdout = await runPowerShell("Get-Printer | Select-Object Name,DriverName,PortName | ConvertTo-Json");
      const parsed = stdout.trim() ? JSON.parse(stdout) : [];
      const printers = Array.isArray(parsed) ? parsed : [parsed];

      return {
        supported: true,
        strategy: 'windows-host',
        printers: printers
          .filter(Boolean)
          .map((printer) => ({
            name: printer.Name || '',
            driverName: printer.DriverName || '',
            portName: printer.PortName || ''
          }))
      };
    } catch (error) {
      return {
        supported: false,
        strategy: 'windows-host',
        printers: [],
        message: error.message
      };
    }
  }
}

module.exports = new WindowsPrinterProvider();
