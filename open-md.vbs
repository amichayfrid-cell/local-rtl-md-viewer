Option Explicit
Dim fso, shell, scriptDir, launchJs, arg, cmd
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
launchJs = scriptDir & "\launch.mjs"

If WScript.Arguments.Count > 0 Then
  arg = WScript.Arguments(0)
  cmd = "node """ & launchJs & """ """ & arg & """"
Else
  cmd = "node """ & launchJs & """"
End If

' Run hidden (0), do not wait (False)
shell.Run cmd, 0, False
