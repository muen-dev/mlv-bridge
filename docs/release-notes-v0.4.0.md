# MLV Bridge v0.4.0

Adds a real Cancel action to the conversion flow, gives the in-Resolve
Electron panel the MLV Bridge icon and name, and adds a Windows x64 build.

## What’s new

- **Cancel conversion** on the progress screen. It stops the active MLV App
  process, waits for it to exit (SIGKILL fallback after three seconds), removes
  the interrupted clip's partial output, and keeps clips already imported.
- A cancelled run returns to a clear summary with its imported count; your next
  conversion starts from a clean state.
- The macOS Dock icon now uses the MLV Bridge app icon instead of Electron's
  default.
- **Windows x64 build (public beta):** a native Windows MLV App helper bundled
  with the Windows Resolve Workflow Integration addon, a Windows setup `.exe`,
  drive-letter card detection, and Windows-safe paths in the Electron panel.
  The Windows helper includes the same headless thumbnail, raw CinemaDNG,
  ProRes profile export and DNG stretch functions.

## Install

### macOS

1. Open `MLV-Bridge-v0.4.0.dmg`.
2. Run `install.command`.
3. Approve the macOS administrator prompt and restart DaVinci Resolve.
4. Open **Workspace → Workflow Integrations → MLV Bridge**.

The bundled MLV App helper is an Apple silicon (arm64) build. It is Developer
ID signed, notarized by Apple and stapled. The DMG is also Developer ID signed
and notarized. The installer script installs the panel, the helper and the
Scripts-menu fallback.

### Windows (public beta)

1. Close DaVinci Resolve.
2. Run `MLV-Bridge-v0.4.0-Windows-Setup.exe`.
3. Restart DaVinci Resolve.
4. Open **Workspace → Workflow Integrations → MLV Bridge**.

The Windows helper is built with Qt 5.15.2 and MinGW 8.1 from the
`resolve-bridge-windows` branch of the MLV App fork. The Electron panel is the
same source as macOS, with Windows native-node lookup, drive-letter card
detection and Windows-friendly path handling.

The Windows installer is **unsigned**, so SmartScreen may show an unknown
publisher warning; verify the SHA-256 before running. Windows is a **public
beta**: helper CLI, panel module, installer signing status and packaging are
build-tested, but a live Windows Resolve install is still to be verified.

## Notes

- MLV App is GPL-3.0; source is at
  <https://github.com/muen-dev/MLV-App>, branches `resolve-bridge` (macOS) and
  `resolve-bridge-windows` (Windows).
- DaVinci Resolve is a trademark of Blackmagic Design. This project is not
  affiliated with or endorsed by Blackmagic Design.
- See `README.md` for requirements, the raw-DNG limitation, and usage.
