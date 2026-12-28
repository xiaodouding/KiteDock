Option Explicit
Dim sh, fs, script, ps, q, rc
Set sh = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
script = fs.BuildPath(fs.GetParentFolderName(WScript.ScriptFullName), "Wizard.ps1")
ps = sh.ExpandEnvironmentStrings("%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe")
q = Chr(34)
rc = sh.Run(q & ps & q & " -NoProfile -NonInteractive -WindowStyle Hidden -File " & q & script & q, 0, True)
If rc <> 0 Then sh.Popup "KiteDock setup failed. Run Check from the package.", 15, "KiteDock", 48
