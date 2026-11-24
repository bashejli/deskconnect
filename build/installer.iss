#define MyAppName "DeskConnect"
#ifndef AppVersion
  #define AppVersion "0.1.0"
#endif

[Setup]
AppId={{B7E4C1D2-6A3F-4E58-9C21-5D0F8A7B3E19}
AppName={#MyAppName}
AppVersion={#AppVersion}
AppPublisher=DeskConnect
DefaultDirName={localappdata}\Programs\DeskConnect
DefaultGroupName=DeskConnect
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=dist
OutputBaseFilename=DeskConnect-Setup
Compression=lzma2
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
WizardStyle=modern
UninstallDisplayIcon={app}\DeskConnect.exe
AppMutex=DeskConnectAgentTray

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "autostart"; Description: "Start DeskConnect with Windows"; GroupDescription: "Options:"
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Options:"; Flags: unchecked

[Files]
Source: "dist\DeskConnect\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\DeskConnect"; Filename: "{app}\DeskConnect.exe"
Name: "{autodesktop}\DeskConnect"; Filename: "{app}\DeskConnect.exe"; Tasks: desktopicon

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "DeskConnect"; ValueData: """{app}\DeskConnect.exe"" --autostart"; Tasks: autostart; Flags: uninsdeletevalue

[Run]
Filename: "{app}\DeskConnect.exe"; Description: "Launch DeskConnect"; Flags: nowait postinstall skipifsilent