param(
  [Parameter(Mandatory = $true)][string]$PrinterName,
  [Parameter(Mandatory = $true)][string]$DataFile
)

$ErrorActionPreference = "Stop"

$normalizedPrinterName = $PrinterName.Trim().Normalize([Text.NormalizationForm]::FormC)
$printer = Get-Printer |
  Where-Object {
    $_.Name.Trim().Normalize([Text.NormalizationForm]::FormC) -ceq $normalizedPrinterName
  } |
  Select-Object -First 1

if (-not $printer) {
  $printer = Get-Printer |
    Where-Object {
      $_.Name.Trim().Normalize([Text.NormalizationForm]::FormC).Equals(
        $normalizedPrinterName,
        [StringComparison]::OrdinalIgnoreCase
      )
    } |
    Select-Object -First 1
}

if (-not $printer) {
  throw "Printer not found: $PrinterName"
}

$PrinterName = $printer.Name

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public static class LmdRawPrinter {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOCINFO {
    [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;
    [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;
    [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;
  }

  [DllImport("winspool.drv", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool OpenPrinter(string name, out IntPtr handle, IntPtr defaults);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool ClosePrinter(IntPtr handle);
  [DllImport("winspool.drv", SetLastError = true, CharSet = CharSet.Unicode)] static extern int StartDocPrinter(IntPtr handle, int level, [In] DOCINFO info);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndDocPrinter(IntPtr handle);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool StartPagePrinter(IntPtr handle);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndPagePrinter(IntPtr handle);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool WritePrinter(IntPtr handle, byte[] bytes, int count, out int written);

  public static int Send(string printerName, byte[] bytes, out int bytesWritten) {
    bytesWritten = 0;
    IntPtr handle;
    if (!OpenPrinter(printerName, out handle, IntPtr.Zero)) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
    bool documentStarted = false;
    bool pageStarted = false;
    try {
      var info = new DOCINFO { pDocName = "LMD Totem", pDataType = "RAW" };
      int spoolJobId = StartDocPrinter(handle, 1, info);
      if (spoolJobId == 0) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
      documentStarted = true;
      if (!StartPagePrinter(handle)) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
      pageStarted = true;

      int written;
      if (!WritePrinter(handle, bytes, bytes.Length, out written) || written != bytes.Length) {
        throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
      }
      bytesWritten = written;

      bool endPageOk = EndPagePrinter(handle);
      pageStarted = false;
      bool endDocOk = EndDocPrinter(handle);
      documentStarted = false;
      if (!endPageOk || !endDocOk) {
        throw new InvalidOperationException("Falha ao finalizar o trabalho de impressao RAW.");
      }

      return spoolJobId;
    } finally {
      if (pageStarted) EndPagePrinter(handle);
      if (documentStarted) EndDocPrinter(handle);
      ClosePrinter(handle);
    }
  }
}
"@

$bytesWritten = 0
$spoolJobId = [LmdRawPrinter]::Send($PrinterName, [System.IO.File]::ReadAllBytes($DataFile), [ref]$bytesWritten)
Start-Sleep -Milliseconds 300
[pscustomobject]@{
  printerName = $PrinterName
  bytesSent = $bytesWritten
  exitCode = 0
  stderr = ""
  spoolAccepted = $true
  spoolJobId = $spoolJobId
} | ConvertTo-Json -Compress
