' USCIS Case Status Checker - Silent Launcher
' This script starts the server without showing a command prompt window

Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

' Get the directory where this script is located
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)

' Run the batch file minimized (1 = normal, 0 = hidden, 7 = minimized)
WshShell.Run chr(34) & scriptDir & "\start.bat" & chr(34), 7, False
