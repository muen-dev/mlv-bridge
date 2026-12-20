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

## App icon

The MLV Bridge app icon is a modified version of “DaVinci Resolve Studio.png”
by Blackmagic Design, sourced from Wikimedia Commons:

- https://commons.wikimedia.org/wiki/File:DaVinci_Resolve_Studio.png
- License: Creative Commons Attribution-ShareAlike 4.0 International
  (CC BY-SA 4.0) — https://creativecommons.org/licenses/by-sa/4.0/

Changes: the three droplets were removed, the navy interior was reconstructed
from the surrounding tile, and the center was replaced with a reshaped M
outline based on a user-supplied sketch. Its seven enclosed parts are grouped
into two glossy objects: one outer, two-legged Λ form with a gold → orange →
red gradient, plus a green center V, both with white rim highlights and
subtle inner shadows. The image was resized into the macOS icon set. See
`assets/ICON_LICENSE.md` for the full attribution.
DaVinci Resolve is a trademark of Blackmagic Design; this project is not
affiliated with or endorsed by Blackmagic Design.
