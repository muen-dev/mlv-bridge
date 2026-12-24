# Third-party notices — MLV Bridge

## MLV App

MLV Bridge includes a rebuilt, unmodified-UI fork of MLV App as a headless
helper: `engine/MLV App.app` on macOS and `engine/MLVApp/MLVApp.exe` on
Windows.

- Project: MLV App — https://github.com/ilia3101/MLV-App
- Source fork: https://github.com/muen-dev/MLV-App/tree/resolve-bridge
- Headless additions: commit `c77970a` (thumbnail + auto readout stretch) plus
  commit `57fb4f2` (processed ProRes export with Profile Preset).
- Windows helper: the same fork on branch `resolve-bridge-windows`, built
  with Qt 5.15.2 and MinGW 8.1.
- License: GNU General Public License v3.0 (full text in
  `LICENSE-MLV-App.txt`).

### Bundled components inside the helper

- MLV App and its bundled runtime libraries, GPL-3.0.
- Qt 6.8.3 frameworks and plugins on macOS; Qt 5.15.2 runtime and plugins on
  Windows (LGPL-3.0 / GPL-3.0 depending on component).
- FFmpeg from MLV App's bundled macOS ARM and Windows x64 packages.
- Additional runtime dylibs copied by `macdeployqt` (OpenSSL, libomp,
  libunwind, libc++).
- `WorkflowIntegration.node` from Blackmagic Design's DaVinci Resolve
  Workflow Integration SDK (macOS universal and Windows x86-64), used under
  its SDK terms.

## App icon

The MLV Bridge app icon is a modified version of “DaVinci Resolve Studio.png”
by Blackmagic Design, sourced from Wikimedia Commons:

- https://commons.wikimedia.org/wiki/File:DaVinci_Resolve_Studio.png
- License: Creative Commons Attribution-ShareAlike 4.0 International
  (CC BY-SA 4.0) — https://creativecommons.org/licenses/by-sa/4.0/

Changes: the three droplets were removed, the navy interior was reconstructed
from the surrounding tile, and the center was replaced with a reshaped M
outline based on a user-supplied vector outline. Its seven enclosed parts are
filled with one continuous angular gradient: green at the top, gold at
lower-left, red at lower-right. The image was resized into the macOS icon set.
It also uses the supplied rounded-square wireframe outline. See
`assets/ICON_LICENSE.md` for the full attribution.
DaVinci Resolve is a trademark of Blackmagic Design; this project is not
affiliated with or endorsed by Blackmagic Design.
