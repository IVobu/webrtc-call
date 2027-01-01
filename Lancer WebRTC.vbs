' LANCEUR UNIQUE WebRTC Call (double-clic direct : plus rapide qu'un .bat, aucun terminal).
' Options facultatives : --auto --turn --background --no-tunnel --temporary --no-browser
Option Explicit
Dim sh, fso, root, cmd, i, a
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(WScript.ScriptFullName)
cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File """ & root & "\launcher\Launcher.ps1"""
For i = 0 To WScript.Arguments.Count - 1
  a = LCase(WScript.Arguments(i))
  If a = "--auto" Then cmd = cmd & " -Auto"
  If a = "--turn" Then cmd = cmd & " -Turn"
  If a = "--background" Then cmd = cmd & " -Background"
  If a = "--no-tunnel" Then cmd = cmd & " -NoTunnel"
  If a = "--temporary" Then cmd = cmd & " -Temporary"
  If a = "--no-browser" Then cmd = cmd & " -NoBrowser"
Next
sh.CurrentDirectory = root
sh.Run cmd, 0, False
