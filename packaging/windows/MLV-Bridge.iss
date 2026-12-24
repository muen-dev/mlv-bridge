#ifndef MyAppVersion
#define MyAppVersion "0.4.0"
#endif

#define MyAppName "MLV Bridge"
#define MyAppPublisher "muen-dev"
#define MyAppURL "https://github.com/muen-dev/mlv-bridge"

[Setup]
AppId={{7FA1D747-C0D4-4F8C-9E31-1B234F0A72E1}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}/issues
AppUpdatesURL={#MyAppURL}/releases
DefaultDirName={commonappdata}\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins\com.muen.mlvbridge
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableReadyPage=no
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\..\dist
OutputBaseFilename=MLV-Bridge-v{#MyAppVersion}-Windows-Setup
SetupIconFile=..\..\workflow-plugin\com.muen.mlvbridge\assets\MLV-Bridge.ico
UninstallDisplayIcon={app}\assets\MLV-Bridge.ico
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
LicenseFile=..\..\LICENSE
CloseApplications=yes
RestartApplications=no
VersionInfoVersion={#MyAppVersion}.0
VersionInfoProductName={#MyAppName}
VersionInfoDescription={#MyAppName} for DaVinci Resolve

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Files]
Source: "..\..\dist\windows-plugin\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Code]
procedure CurStepChanged(CurStep: TSetupStep);
begin
  if (CurStep = ssPostInstall) and not WizardSilent then
    MsgBox('MLV Bridge is installed.' + #13#10#13#10 +
      'Close and reopen DaVinci Resolve, then choose Workspace > Workflow Integrations > MLV Bridge.' + #13#10#13#10 +
      'DaVinci Resolve Studio is required for Workflow Integrations.', mbInformation, MB_OK);
end;
