# MLV Bridge v0.3.0

First public release of MLV Bridge for DaVinci Resolve Studio.

## Highlights

- In-Resolve, three-step wizard: select MLV clips → choose an MLV App preset →
  save and import into the current Media Pool bin.
- Processed exports: MLV App profile presets, ProRes 4444 12-bit 4:4:4 with
  audio when present.
- Raw path: numbered CinemaDNG sequences, including an optional bake of
  horizontal readout stretch into the DNG pixels for Resolve.
- Automatic MLV readout aspect detection and optional lens-adapter squeeze.
- Reshaped M icon with Resolve-matched proportions and the SVG wireframe.

## Install

1. Open `MLV-Bridge-v0.3.0.dmg`.
2. Run `install.command`.
3. Approve the macOS administrator prompt and restart DaVinci Resolve.
4. Open **Workspace → Workflow Integrations → MLV Bridge**.

The bundled MLV App helper is an Apple silicon (arm64) build. It is
Developer ID signed, notarized by Apple and stapled. The DMG is also Developer
ID signed and notarized. The installer script installs the panel, the helper
and the Scripts-menu fallback.

## Notes

- MLV App is GPL-3.0; source is at
  <https://github.com/muen-dev/MLV-App>, branch `resolve-bridge`.
- DaVinci Resolve is a trademark of Blackmagic Design. This project is not
  affiliated with or endorsed by Blackmagic Design.
- See `README.md` for requirements, the raw-DNG limitation, and usage.
