# MLV Bridge v0.4.0

Adds a real Cancel action to the conversion flow and gives the in-Resolve
Electron panel the MLV Bridge icon and name.

## What’s new

- **Cancel conversion** on the progress screen. It stops the active MLV App
  process, waits for it to exit (SIGKILL fallback after three seconds), removes
  the interrupted clip's partial output, and keeps clips already imported.
- A cancelled run returns to a clear summary with its imported count; your next
  conversion starts from a clean state.
- The macOS Dock icon now uses the MLV Bridge app icon instead of Electron's
  default.

## Install

1. Open `MLV-Bridge-v0.4.0.dmg`.
2. Run `install.command`.
3. Approve the macOS administrator prompt and restart DaVinci Resolve.
4. Open **Workspace → Workflow Integrations → MLV Bridge**.

The bundled MLV App helper is an Apple silicon (arm64) build. It is Developer
ID signed, notarized by Apple and stapled. The DMG is also Developer ID signed
and notarized. The installer script installs the panel, the helper and the
Scripts-menu fallback.

## Notes

- MLV App is GPL-3.0; source is at
  <https://github.com/muen-dev/MLV-App>, branch `resolve-bridge`.
- DaVinci Resolve is a trademark of Blackmagic Design. This project is not
  affiliated with or endorsed by Blackmagic Design.
- See `README.md` for requirements, the raw-DNG limitation, and usage.
