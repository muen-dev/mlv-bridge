# Third-party notices — MLV Bridge

## MLV App

MLV Bridge includes a rebuilt, unmodified-UI fork of MLV App as a headless
helper in `engine/MLV App.app`.

- Project: MLV App — https://github.com/ilia3101/MLV-App
- Source fork: https://github.com/muen-dev/MLV-App/tree/resolve-bridge
- Headless additions: commit `c77970a` (thumbnail + auto readout stretch) plus
  commit `57fb4f2` (processed ProRes export with Profile Preset).
- License: GNU General Public License v3.0 (full text in
  `LICENSE-MLV-App.txt`).

### Bundled components inside the helper

- MLV App and its bundled runtime libraries, GPL-3.0.
- Qt 6.8.3 frameworks and plugins (LGPL-3.0 / GPL-3.0 depending on component).
- FFmpeg (from MLV App's macOS ARM bundle).
- Additional runtime dylibs copied by `macdeployqt` (OpenSSL, libomp,
  libunwind, libc++).
- `WorkflowIntegration.node` from Blackmagic Design's DaVinci Resolve
  Workflow Integration SDK, used under its SDK terms.
