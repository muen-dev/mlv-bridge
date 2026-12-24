# MLV Bridge for DaVinci Resolve

An in-Resolve, three-step wizard that turns Magic Lantern `.MLV` clips into
processed, edit-ready ProRes 4444 masters using MLV App's own engine, then
imports them into the current Media Pool bin.

**Latest release:** [v0.4.0](https://github.com/muen-dev/mlv-bridge/releases/tag/v0.4.0) —
[macOS DMG](https://github.com/muen-dev/mlv-bridge/releases/download/v0.4.0/MLV-Bridge-v0.4.0.dmg)
(signed and notarized) or
[Windows installer](https://github.com/muen-dev/mlv-bridge/releases/download/v0.4.0/MLV-Bridge-v0.4.0-Windows-Setup.exe)
(x64, public beta). See [release notes](docs/release-notes-v0.4.0.md).

MLV App is bundled inside MLV Bridge. Users install **one package** and never
install or launch the MLV App app separately.

![MLV Bridge wizard running in Resolve](design/resolve-wizard-step1.webp)

## What it does

1. **Clips** — pick a folder on the card (or individual MLV files), let MLV App
   render real thumbnails, then select the clips.
2. **MLV App preset** — choose from MLV App's Profile Preset list. The default
   is **Alexa Log-C / ARRI Wide Gamut 3 / LogC3**. Advanced contains the RAW
   Correction overrides (Chroma Smooth, Dual ISO, focus pixels, bad pixels,
   dark frame) and an optional `.marxml` recipe. Choose **No preset — raw
   CinemaDNG** instead when you want to load raw sensor data into Resolve.
3. **Save & Import** — choose the output folder, see the auto-detected aspect
   correction, optionally add a lens-adapter squeeze, then **Convert & Import**.

The result is a `.mov` named like
`<output>/<clip>/<clip>_AlexaLogC.mov`: ProRes 4444, 12-bit 4:4:4, with audio
muxed when the MLV has audio. Resolve imports the movie file into the current
bin. **Go to Edit page** hands off to the Edit page.

The raw path writes `<output>/<clip>/<clip>_NNNNNN.dng` (plus `.wav` when
present) and imports that DNG sequence folder instead. It applies the same
automatic readout stretch and optional lens/RAW-Correction receipt, but no
Profile Preset is baked in.

The auto aspect rule is from MLV metadata: a 1×3 readout becomes a 3× width
correction (for example 1376×2322 → 4128×2322). A 1.33× lens adapter is a
separate optional choice, not inferred from metadata.

**Resolve raw-DNG limitation (verified 2026-12-20):** Resolve ignores the DNG
`DefaultScale` pixel-aspect tag. Raw EOS M 1×3 clips still import with
`PAR = Square` and need Clip Attributes → Pixel Aspect Ratio → 3.0 unless the
stretch is baked into the DNG pixels. 70D 3×3 clips (sampling ratio 1.0, e.g.
1832×1220) need no correction and import naturally. A single-frame baked EOS M
prototype at `design/baked-eos-m-4128-first-frame.dng` (4128×2322, valid RGGB,
`PAR = Square` in Resolve) works; see `design/baked-eos-m-4128-preview.jpg`.
That path is now built into the helper and exposed only for raw mode as
**Bake readout stretch into DNG** in Step 2 (default off).

When enabled, the exporter widens the Bayer mosaic itself (for EOS M 1×3:
1376×2322 → 4128×2322, 14-bit RGGB, `DefaultScale 1 1`, Resolve `PAR Square`)
and writes the normal DNG sequence. Caveats shown in the wizard: about **3×
file size** and slower; horizontal linear interpolation makes it **slightly
softer**; it is no longer true one-sample-per-photosite raw. It supports
horizontal integer readout/lens factors only — Dual ISO and fractional
lenses are rejected. 70D 3×3 clips have ratio 1.0, so there is nothing to
bake and they remain ordinary square-pixel DNGs.

## Install

### Download the release (recommended)

1. Download [MLV-Bridge-v0.4.0.dmg](https://github.com/muen-dev/mlv-bridge/releases/download/v0.4.0/MLV-Bridge-v0.4.0.dmg)
   (checksum: [`SHA256SUMS.txt`](https://github.com/muen-dev/mlv-bridge/releases/download/v0.4.0/SHA256SUMS.txt)).
2. Open the DMG and run `install.command`.
3. Approve the administrator prompt once and restart DaVinci Resolve.

The DMG and its bundled MLV App helper are Developer ID signed (THUY QUANG
PHAM, team 4Q6GC57QG4), notarized by Apple, and stapled. Gatekeeper reports
`accepted` / `Notarized Developer ID`.

### Windows (public beta)

1. Close DaVinci Resolve and download
   [MLV-Bridge-v0.4.0-Windows-Setup.exe](https://github.com/muen-dev/mlv-bridge/releases/download/v0.4.0/MLV-Bridge-v0.4.0-Windows-Setup.exe).
2. Run the installer. It places the panel and bundled helper in
   `%PROGRAMDATA%\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins\com.muen.mlvbridge`.
3. Restart Resolve and open **Workspace → Workflow Integrations → MLV Bridge**.

The Windows installer is not code-signed yet, so SmartScreen may warn about an
unknown publisher. Check `SHA256SUMS.txt` before running it. The Windows build
is currently a **public beta**: the MLV App helper’s headless CLI, the panel
module and the installer are build-tested, but it has not yet been exercised
inside a live Windows Resolve session. DaVinci Resolve Studio is required.

The Windows helper is the MLV App fork built on branch
`resolve-bridge-windows` with Qt 5.15.2 + MinGW 8.1. Windows card detection
scans drive letters for `DCIM` folders. The panel source is shared with macOS;
the Windows SDK addon is in `workflow-plugin/windows-sdk/` and is verified as
Blackmagic-signed during the Windows build. The Windows workflow also verifies
that the setup `.exe` silently installs the correct plugin folder and that the
installed helper runs `--batch --help`.

### From source

From this folder run:

```sh
./install.command
```

It installs:

- the Resolve Workflow Integration panel;
- the bundled MLV App helper at
  `workflow-plugin/com.muen.mlvbridge/engine/MLV App.app`;
- the Scripts-menu fallback (`MLV Bridge.py`).

macOS asks for one administrator approval for the panel folder. Restart Resolve,
then open **Workspace → Workflow Integrations → MLV Bridge**.

No separate MLV App install is required. For development, `MLV_APP_BIN` or a
`mlv_app` entry in `~/Library/Application Support/MLV Bridge/config.json` can
override the bundled helper.

The built helper bundle is not committed to this Git repository: it is the
`muen-dev/MLV-App` fork branch `resolve-bridge` built and packaged with
`macdeployqt`, FFmpeg, Developer ID signing, notarization and stapling. The
checked-in panel source and installer are the wrapper. The helper is included
in the notarized release DMG; for a source build, place it at
`workflow-plugin/com.muen.mlvbridge/engine/MLV App.app` (ignored by Git) before
running `install.command`.

## Requirements

- Apple silicon (arm64) macOS, or Windows 10/11 x64
- Resolve Studio for the Workflow Integration panel (the original Mac build was
  tested on Resolve Studio 21.1.0.14; the rebuilt Mac and Windows packages have
  not yet been re-run in live Resolve)
- An open Resolve project with a current bin
- Workflow Integrations are Studio-only; the macOS Scripts-menu fallback still
  uses the same bundled Mac MLV App helper but writes raw CinemaDNG

## Current limits / release notes

- **Windows is a public beta.** The helper and installer build successfully in
  GitHub Actions, but this release has not been tested in a live Windows Resolve
  session or on Windows camera hardware. The Windows installer is unsigned.
- Step 2 offers both **Profile Preset → processed ProRes 4444** and **No preset
  — raw CinemaDNG**. The Scripts-menu fallback and headless CLI still expose the
  raw path separately.
- Conversion is sequential. **Cancel conversion** stops the active MLV App
  process (with a SIGKILL fallback), removes the interrupted clip's partial
  output, and keeps clips that were already imported. Progress updates while the
  panel is in the background.
- Outputs are re-exported; resume/append is not wired into the wizard.
- The bundled helper is self-contained, Developer ID signed (THUY QUANG PHAM,
  team 4Q6GC57QG4) with hardened runtime/timestamp, notarized by Apple, and
  stapled; helper submission `efa5d84c-c3c6-48e7-a958-427a7bec51c2` was
  accepted. Release DMGs are Developer ID signed and notarized/stapled too.
- MLV App is GPL-3.0. See `workflow-plugin/com.muen.mlvbridge/LICENSE-MLV-App.txt`
  and `THIRD_PARTY_NOTICES.md`; the `resolve-bridge` source fork must be
  published with any external distribution.
- Card auto-detection uses `/Volumes` on macOS. If a card is mounted after the
  panel opens, reopen the panel or use **Change folder… / Choose files instead…**.
- `Go to Edit page` requires Resolve to be running with a project loaded.

## Scripts-menu fallback and headless CLI

`MLV Bridge.py` adds **MLV Bridge** under **Workspace → Scripts** and still
exports raw numbered CinemaDNG sequences. It uses the same bundled helper when
installed by `install.command`.

Headless MLV App helper commands used by the panel:

```sh
MLV\ App --thumbnail --input clip.MLV --output thumb.jpg --width 480 --profile 3
MLV\ App --batch --input clip.MLV --output /path/out --export-video --preset 3
MLV\ App --batch --input clip.MLV --output /path/out [--receipt file.marxml]
MLV\ App --batch --input clip.MLV --output /path/out --bake-stretch [--receipt file.marxml]
MLV\ App --bake-dng frame.dng --bake-factor 3
```

- `--thumbnail` prints `[THUMB] FILE width=… height=… frames=… ratio=…`.
- `--export-video --preset N` runs MLV App's processed frame pipeline and
  encodes ProRes 4444 through the bundled FFmpeg. Profile Preset index 3 is
  Alexa Log-C; 0–12 follow MLV App's list.
- Batch mode without `--export-video` writes raw CinemaDNG.
- `--bake-stretch` bakes an integer horizontal readout/lens factor into an
  uncompressed 14-bit RGGB DNG. It is rejected for vertical stretch, Dual ISO
  or non-integer factors. `--bake-dng` applies the same baker to one existing
  DNG (a repair/test helper).
- `--preset` only affects processed video export. A raw DNG cannot carry a
  Profile Preset; that limitation is why the wizard uses the processed path.

## Verification

Live Resolve run on 2026-12-19:

- The new wizard opened inside Resolve with the bundled helper.
- Card folder `EOS_DIGITAL/DCIM/100CANON` produced real M19 thumbnails.
- Both `M19-1257.MLV` (352 frames) and `M19-1258.MLV` (317 frames) converted
  with Alexa Log-C to 4128×2322 ProRes 4444, 12-bit 4:4:4, 23.973 fps.
- Both movies imported into the current bin. Media Pool reported resolution
  4128×2322 at 23.976 fps.
- Background progress was verified while Resolve was in front; **Go to Edit
  page** switched Resolve's page to `edit`.

![Wizard Step 3 inside Resolve](design/resolve-wizard-step3.webp)

![Wizard completion inside Resolve](design/resolve-wizard-success.webp)

The original browser design mock remains at
`design/wizard-prototype.html`. The working renderer can be previewed without
Resolve at `design/live-preview/index.html`.

Raw option preview: [Step 2 — no preset / raw CinemaDNG](design/wizard-live-step2-raw.jpg).
Optional bake preview: [Step 2 — bake checked with caveats](design/wizard-live-step2-baked.jpg) ·
[Step 3 — baked output summary](design/wizard-live-step3-baked.jpg).
Cancelled-state preview: [Conversion cancelled](design/wizard-live-cancel-state.jpg).

## License

Original MLV Bridge code and scripts are copyright © 2026 THUY QUANG PHAM and
are licensed under the **GNU General Public License v3.0 or later**
(`GPL-3.0-or-later`). See [LICENSE](LICENSE).

The bundled MLV App helper is GPL-3.0; its source is at
<https://github.com/muen-dev/MLV-App/tree/resolve-bridge>. The app icon is
CC BY-SA 4.0. `WorkflowIntegration.node` is a Blackmagic Design SDK file and
remains under its own SDK terms; these third-party components are not
relicensed by the project license. See
[THIRD_PARTY_NOTICES.md](workflow-plugin/com.muen.mlvbridge/THIRD_PARTY_NOTICES.md)
and [design/app-icon/LICENSE.md](design/app-icon/LICENSE.md).

## Source and design docs

- MLV App source fork: https://github.com/muen-dev/MLV-App/tree/resolve-bridge
- Product requirements: [docs/PRD.md](docs/PRD.md)
- Build epic and verification log: [docs/build-epic.md](docs/build-epic.md)
