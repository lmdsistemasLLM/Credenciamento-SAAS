Set shell = CreateObject("WScript.Shell")
installDir = shell.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\LMD Sistemas\Printer Helper"
shell.CurrentDirectory = installDir
shell.Run Chr(34) & installDir & "\LMDPrinterHelper.exe" & Chr(34), 0, False
