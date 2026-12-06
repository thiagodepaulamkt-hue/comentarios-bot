' Liga o robo sem janela preta. Com --fundo nao abre o painel (usado ao iniciar o Windows).
Set fso = CreateObject("Scripting.FileSystemObject")
raiz = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
argumento = ""
If WScript.Arguments.Count > 0 Then argumento = " " & WScript.Arguments(0)
CreateObject("WScript.Shell").Run "cmd /c """"" & raiz & "\Comentarios.bat""" & argumento & """", 0, False
