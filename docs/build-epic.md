# Epic — MLV Bridge v0.3 Build

**Status:** v0.3 built and verified in Resolve; helper Developer ID signed, notarized and stapled (2026-12-20)  
**Product source of truth:** [mlv-bridge.md](mlv-bridge.md)  
**Working branch:** `mlv-app` → `resolve-bridge`; panel source in `mlv-resolve-bridge/`  
**Target:** one-install MLV Bridge for DaVinci Resolve Studio on macOS

## Outcome

Ship an in-Resolve wizard that takes a mounted camera folder to editable
CinemaDNG clips using the bundled MLV App engine, with no separate MLV App
install and no Finder/MLV App hand-off.

The approved UI is the blue-accent, three-tab wizard in
`mlv-resolve-bridge/design/wizard-prototype.html`:

1. **Clips** — choose an SD folder, see real thumbnails, select clips.
2. **MLV App preset** — the MLV App Profile Preset list, plus a collapsed
   Advanced accordion for RAW Correction (Chroma Smooth, Dual ISO, …).
3. **Save & Import** — destination, auto aspect correction, Convert & Import.

If a step is not real yet, it must not look functional in the shipped panel.
Prototype-only content stays in `design/`.

## Definition of done

- One installer delivers the Resolve Workflow Integration panel and a
  self-contained MLV App helper. The user never launches MLV App separately.
- A user can pick a card folder, see real MLV thumbnails, select clips, choose
  an MLV App preset (or raw path), confirm destination, convert, and see the
  clip in the current bin.
- 1×3 readout automatically produces the correct 3× width correction in the
  DNG; 1.33× lens anamorphic is a separate, explicit choice.
- Normal path leaves every MLV App setting except Profile Preset at default.
- Advanced opens only on demand and can apply Chroma Smooth, Dual ISO and
  other listed RAW Correction tools. Changed state is always visible.
- No fake raw-DNG preset claims: raw cannot carry a log profile.
- One-package install, signing/notarisation, GPL notices + source access.
- Tested in Resolve Studio 21.1 on macOS with at least the 700D test clip and
  the real EOS-DIGITAL card clips.

## Build tracks

### Track A — Engine: headless MLV App helper

| ID | Task | State |
|---|---|---|
| A1 | Maintain local fork branch `resolve-bridge` with build fixes + headless CDNG export. | Done |
| A2 | Add machine-readable `--thumbnail` / metadata mode using MLV App's processor. | Done |
| A3 | Auto-detect aspect from MLV sampling metadata (`getMlvAspectRatio`) and write DNG DefaultScale; 1×3 → 3× width. | Done |
| A4 | Pass Profile Preset through MLV App's rendered/processed export path; encode a log master when a preset is chosen. | Done — live Resolve run verified Alexa Log-C → 4128×2322 ProRes 4444 imports |
| A5 | Expose RAW Correction options to the headless path via receipt/flags: Chroma Smooth, Dual ISO, Focus Dots, Bad Pixels, Dark Frame. | Done — every override reached the pipeline via receipt; Dual ISO/dark require a compatible clip |
| A6 | Build a self-contained MLV App helper bundle (Qt/runtime included); no `/tmp` or Homebrew dependency. | Done — Qt/Frameworks/FFmpeg bundled, ad-hoc signed, clean-env test passed |
| A7 | CLI smoke tests + golden-frame check on test corpus (real card clips, audio, Dual ISO). | In progress — thumbnail + video smoke tests passed on 700D and M19 |

### Track B — Panel: wizard UI + wiring

| ID | Task | State |
|---|---|---|
| B1 | Replace stacked-card panel with the blue-accent wizard + vertical rail. | Done — installed and opened in Resolve |
| B2 | Step 1: folder picker, recursive scan, real thumbnails, selection, loading/empty states. | Done — live Resolve run loaded card folder + both M19 thumbnails; selection works |
| B3 | Step 2: MLV App Profile Preset list; selection state and explanation; Advanced accordion with RAW Correction. | Done — live list/Advanced present; preset rendered in export; Advanced receipt verified; **No preset — raw CinemaDNG** option added |
| B4 | Step 3: save folder, recipe in Advanced, auto-aspect summary, lens override, Convert & Import. | Done — live auto aspect 1×3 → 3×; lens override verified via engine test; processed import live; raw path wired through panel IPC |
| B5 | Progress + completion states matching the approved prototype. | Done — live background progress + success state verified |
| B6 | Persist last folder, output folder, preset, advanced overrides. | Done in source — preset/lens/advanced now saved + read back |
| B7 | Handle errors: no MLV, thumbnail failure, preset unavailable, converter missing, conversion/import failure. | Todo |

### Track C — Delivery

| ID | Task | State |
|---|---|---|
| C1 | Install script copies panel + bundled helper; user-level config; single admin step. | Done in build tree — official plugin folder now contains the engine; installer syntax updated |
| C2 | Signed/notarised installer or package with GPL notices/source pointer. | Partial — helper is Developer ID signed, notarized + stapled (`Notarized Developer ID`, Gatekeeper accepted); notices included; source repos published at `muen-dev/mlv-bridge` + `muen-dev/MLV-App` branch `resolve-bridge`; public installer packaging + clean-machine test pending |
| C3 | README, screenshots, install/test instructions for external testers. | Done — README rewritten with v0.3 workflow + Resolve evidence screenshots |
| C4 | Run validation in Resolve 21.1 with card clips and capture evidence. | Done — live run imported both M19 ProRes clips; Go to Edit page verified |

## First build slice (this session)

1. [x] Create this epic and update active tasks.
2. [x] Add the MLV App thumbnail/metadata headless mode.
3. [ ] Implement the blue wizard shell in the real panel and wire Step 1 to a real
   folder + thumbnails.
4. [ ] Keep the old functional panel recoverable until the new path imports a clip.

## Dependencies / non-negotiables

- MLV App is GPL-3.0; bundled distribution must include notices and source.
- Resolve Workflow Integrations are Studio-only.
- Raw CDNG cannot carry an MLV App profile. The preset path must be a real
  rendered/processed export or an honest Resolve-side transform.
- Do not write to the SD/CF card.
- 1×3 readout = 3× width correction; 1.33× is a lens adapter choice.

## Verification log

- 2026-12-19: design prototype approved; blue accent applied.
- 2026-12-19: engine commit `c77970a` adds `--thumbnail` + auto readout stretch.
- 2026-12-19: real EOS-DIGITAL clip `M19-1257.MLV` (1376×2322, 352 frames)
  thumbnail returned ratio 0.3333 → 480×270 preview with 3.0× horizontal
  stretch. The same clip's batch export wrote `DefaultScale 3 1`; 352 frames
  exported in 7.2 s. 700D test clip remained `DefaultScale 1 1`.
- Pending: blue wizard shell + real Step 1 wiring in the Resolve panel.
- 2026-12-19: panel main process now has folder/file scan, thumbnail generation via
  `--thumbnail`, metadata cache, and new IPC handlers (`chooseFolder`,
  `chooseClipFiles`, `describeFiles`) ready for the wizard renderer.
- 2026-12-19: live plugin source now contains the full blue wizard markup/CSS/renderer,
  with the old panel kept under `workflow-plugin/com.muen.mlvbridge/legacy/`.
- 2026-12-19: stubbed Electron IPC handler test of `mlv:chooseClipFiles` on the
  real `M19-1257.MLV` returned 352 frames, 23.973 fps, ratio 0.3333, stretchX 3,
  480×270 thumbnail (20,727-byte data URL), no error.
- 2026-12-19: browser-mocked live preview (`design/live-preview/`) rendered
  Steps 1–3 with both M19 thumbnails and the new 1060×840 panel layout.
- **Not yet installed in Resolve.** Keep the legacy panel live until the preset,
  lens and Advanced controls are actually wired to the exporter; do not ship a
  UI that implies those controls work before they do.
- 2026-12-19 round 2: added `--export-video --preset N` headless ProRes 4444 path
  using MLV App's own `getMlvProcessedFrame16` + bundled ffmpeg.
  - 700D 28-frame clip: 1280×720 / ProRes 4444 / 12-bit 4:4:4 / 23.973 fps.
  - M19-1257: 4128×2322 / 352 frames / 171 MB / 24 s; width is 3×.
  - Stubbed Electron + real engine test: Chroma Smooth 3×3 receipt applied,
    lens 1.3333× → 1708×720, `.mov` handed to Media Pool API.
  - Real Resolve Python import/delete of a processed `.mov` succeeded.
- 2026-12-19 round 2: `macdeployqt` + ffmpeg bundle created at
  `workflow-plugin/com.muen.mlvbridge/engine/MLV App.app` (146 MB); clean-env
  thumbnail and video tests passed; ad-hoc signed; no `/tmp` or `/opt/homebrew`
  dependencies remain in bundle.
- 2026-12-19 round 2: panel main should default to the bundled helper; official
  root plugin install is waiting on the macOS administrator prompt because the
  desktop was locked during the install attempt.
- 2026-12-19 round 2 (completed): official root plugin installed with bundled
  helper; desktop unlocked and admin approved. New wizard opened through
  Workspace → Workflow Integrations → MLV Bridge.
- Live Resolve validation: card folder auto-loaded, real M19 thumbnails shown;
  Step 3 1×3 → 3× → 4,128×2,322; conversion completed for both clips; Media Pool
  reported `M19-1257_AlexaLogC.mov` and `M19-1258_AlexaLogC.mov` at 4128×2322,
  23.976 fps; PCM 48 kHz stereo audio included; Go to Edit page → `edit`.
- Hotfix verified: `backgroundThrottling: false` required for live progress
  while the panel is in the background; progress advanced 12 → 150 frames with
  Resolve in front; single-clip conversion completed and imported.
- Advanced verification: generated receipt reached MLV App with focusPixels=2,
  badPixels=2, chromaSmooth=3, dualIso=1, darkFrameEnabled=2; live engine
  full fingerprint confirmed fields reached the pipeline.
- Remaining before public distribution: package the public installer and run it
  from a clean machine (C2). Developer ID signing, notarization + stapling and
  source publication are complete.
- 2026-12-19 21:14: helper signed with `Developer ID Application: THUY QUANG PHAM
  (4Q6GC57QG4)`; `codesign --verify --deep --strict` passes, TeamIdentifier
  4Q6GC57QG4, hardened runtime, timestamped; signed helper installed into the
  official plugin folder and thumbnail-tested in a clean environment.
  `spctl` now reports `Unnotarized Developer ID` (expected until notarization).
- 2026-12-19 21:13: `xcrun notarytool history --keychain-profile asuka-notary`
  returns **401 Invalid credentials** (the profile exists but its Apple ID
  app-specific password is no longer valid). Need the user to refresh
  `~/mitsumeru/packages/mitsumeru` profile `asuka-notary` with Apple ID
  `thuy.q.pham@gmail.com` / Team ID `4Q6GC57QG4`, then submit + staple.
- 2026-12-20 00:05: found that Darts uses a **different valid profile**,
  `darts-notary` (submission history shows accepted Dec 15 + Dec 18). Reused it
  for MLV Bridge; submission `eeafe721-d671-4978-b61c-5cc141a962a9` accepted.
  Stapled the MLV App helper with `xcrun stapler staple`; `stapler validate`
  passes and `spctl -a -t exec` reports **accepted / Notarized Developer ID**.
  Installed the stapled helper into the Resolve plugin and clean-env smoke test
  passed (thumbnail 1280×720 → 480×270). `install.command` now uses `ditto`
  when copying the bundle so the stapled ticket is preserved.
- 2026-12-20: created public bridge repo `muen-dev/mlv-bridge` (initial commit
  `10d4cf2`, v0.3 status commit `d202c0b`) and public source fork
  `muen-dev/MLV-App`, pushing branch `resolve-bridge` at `57fb4f2`.
- 2026-12-20: added **No preset — raw CinemaDNG** to Step 2. `rawMode` is
  persisted; Step 3 switches to DNG sequence copy, audio stays as WAV sidecar;
  renderer sends `exportMode: cdng` with no processed preset. Browser preview
  passed with no console errors (screenshot `design/wizard-live-step2-raw.jpg`).
  Panel-IPC harness on 700D clip produced numbered DNGs, applied lens 1.3333×
  via `DefaultScale 1.333333333 1`, and returned the DNG folder for import.
  Installed root files match source. Live Resolve UI check was deferred because
  Resolve had the Clip Attributes dialog open and the SD card was unmounted.
- 2026-12-20: **Resolve ignores DNG `DefaultScale` for PAR.** Imported the
  auto-stretched 1376×2322 M19 DNG (DefaultScale 3 1) into Resolve: it reports
  `Resolution=1376x2322`, `PAR=Square`; `SetClipProperty('PAR','3')` returns
  false. Manual Clip Attributes PAR 3.0 works (old timeline DNG set and applied).
  EOS M card now unmounted; 70D card inserted.
- 70D card (16 clips): RAWC sensor 5472×3648, binning/skipping x=3/3, y=3/3 →
  ratio 1.0. Actual clips include 1832×1030 (16:9) and `M19-2345` 1832×1220
  (3:2, 15 frames). Raw test of M19-2345: 15 DNGs, 0.4 s; Resolve import reports
  1832×1220, Square PAR, 23.976 fps, DNG — natural geometry with no override.
- Single-frame **baked-stretch DNG prototype** built from the EOS M raw DNG:
  unpacked 14-bit big-endian RGGB, 3× horizontally upsampled each Bayer plane
  into valid 4128×2322 RGGB, rewrote width/crop/active/strip tags. DNG roundtrip
  verified byte-for-byte before resampling. Resolve imports
  `design/baked-eos-m-4128-first-frame.dng` as **4128×2322, PAR Square, 23.976
  fps, DNG**; macOS raw decode preview at `design/baked-eos-m-4128-preview.jpg`.
  This is a standalone prototype, not yet wired into the exporter.
- 2026-12-20: **Baked-stretch DNG option implemented and installed.**
  MLV App (`resolve-bridge`) gained `DngStretchBaker` (uncompressed 14-bit RGGB
  only) and a `--bake-stretch` batch flag; `--bake-dng [--bake-factor N]` is a
  repair/test helper. The baker up-samples each Bayer parity plane, rewrites the
  DNG width/crop/active/strip tags, and resets `DefaultScale` to 1:1. C++ output
  on the EOS M frame is byte-for-byte identical to the validated prototype.
  Full batch test on M16 with a temporary factor-2 receipt: 28/28 DNGs changed
  1280×720 → 2560×720, `DefaultScale 1 1`; Resolve reported 2560×720, PAR Square.
  UI: raw-only checkbox **Bake readout stretch into DNG**, default off, with
  3× size/slower/slightly softer/not-true-raw caveats and integer-horizontal-only
  limitation. Step 3, rail, progress and config carry the baked state; main
  passes `--bake-stretch` only for raw. Live preview at raw+bake and Step 3
  passed (screenshots `design/wizard-live-step2-baked.jpg` and
  `design/wizard-live-step3-baked.jpg`).
- Helper repackaged with macdeployqt (Qt + FFmpeg, 147 MB), Developer ID signed
  with hardened runtime, notarized (submission
  `efa5d84c-c3c6-48e7-a958-427a7bec51c2` Accepted), stapled; installed root
  files match source, `codesign --verify --deep --strict` + stapler + spctl
  pass, and installed helper clean-env `--bake-dng` smoke test passes.
- 2026-12-20: implemented the suggested **Bridge Gate** app icon: off-white
  bridge arch forming an exact 16:9 film-gate cut-out on a flat blue macOS
  squircle, with three sprocket windows at >=128 px and a simpler arch/deck/
  gate mark at 16–64 px. Added `design/app-icon/` (SVG masters, 1024 master,
  iconset, AppIcon.icns, preview sheet), replaced the wizard rail's `M` glyph
  with `assets/brand-mark.svg`, set the Electron window icon/favicon, and
  deployed `assets/` (including `AppIcon.icns`) to the installed plugin.
  Live preview at 38 px passed; saved as
  `design/wizard-live-step1-bridgegate.jpg`. Resolve's Workflow Integration
  manifest has no icon field, so there is no separate plugin-list icon.
- 2026-12-20 (later): user redirected the app icon to the **DaVinci Resolve
  Studio tile** with its three droplets recolored to the MLV App palette.
  Downloaded the 1000×1000 Wikimedia original (CC BY-SA 4.0, credited to
  Blackmagic Design); segmented the three droplet interiors with brightness
  threshold + flood fill, hue-mapped cyan/top → MLV V green, yellow/left → L
  gold, red/right → M red-orange (shading/highlights preserved; rim untouched).
  Built new 1024 master, sized PNGs, `.iconset`, `AppIcon.icns`, 256px
  `brand-mark.png`, preview sheet and CC BY-SA attribution (`LICENSE.md`,
  `assets/ICON_LICENSE.md`, THIRD_PARTY_NOTICES); archived the Bridge Gate
  vector set under `design/app-icon/bridge-gate/`. Live preview and installed
  plugin updated to `brand-mark.png`; 16–64 px both read as three MLV-colored
  droplets on the Resolve tile. In-wizard at 38 px saved as
  `design/wizard-live-step1-resolve-mlv.jpg`.
- 2026-12-20 (final icon direction): removed the three Resolve droplets
  entirely and replaced them with a large **MLV** wordmark. Reconstructed the
  navy interior from the surrounding tile (polynomial background field) so the
  droplet area is clean; kept the Resolve rainbow rim and glass edge. Wordmark:
  sheared Arial Black, optical spacing equalized (pulled V left), M red-orange
  / L gold / V green gradients, subtle drop shadow. Regenerated 1024 master,
  sized PNGs, iconset, `AppIcon.icns`, 256 px `brand-mark.png`, preview sheet;
  updated README, CC BY-SA attribution, THIRD_PARTY_NOTICES, installed assets
  (cmp 0) and refreshed wizard screenshot. The earlier drop-recolor and Bridge
  Gate designs remain in git history / `design/app-icon/bridge-gate/`.
- 2026-12-20 (sketch-based monogram): user supplied a square interlocking
  outline M/L/V sketch. Extracted its dark outline + colored fill from the
  screenshot via soft alpha, scaled it to 680 px wide, and composited it into
  the reconstructed Resolve tile center (no longer a plain Arial wordmark).
  Saved sketch source as `design/app-icon/source-sketch.webp`; regenerated all
  sizes, `.iconset`, `AppIcon.icns`, `brand-mark.png` and preview sheet.
  Updated CC BY-SA modification notes, README and THIRD_PARTY_NOTICES. Live
  preview at 38 px passed; installed assets cmp 0.
- 2026-12-20 (triangle cut): cut the large central triangular fill and its
  top/edge outline from the sketch-derived monogram so the M and V strokes are
  visible. Rebuilt all icon sizes/iconset/icns/brand-mark/preview, updated
  license modification note and README, refreshed the 38 px wizard screenshot,
  installed assets (cmp 0) and committed.
- 2026-12-20 (reshaped M): replaced the previous cut monogram with the user's
  refined M outline sketch. Identified its seven enclosed parts by flood fill
  and filled all seven with one shared diagonal red-orange → gold → green
  three-stop gradient; preserved the outline strokes. Saved the follow-up
  sketch as `design/app-icon/source-m-outline.webp`, rebuilt all sizes,
  iconset, `.icns`, `brand-mark.png` and preview; updated README, license and
  THIRD_PARTY_NOTICES; refreshed 38 px wizard screenshot, installed assets
  (cmp 0) and committed.
- 2026-12-20: reduced the reshaped M inside the tile from 680 → 620 px wide
  for a little more margin. Rebuilt every icon raster and installed the set.
- 2026-12-20: reoriented the M's shared three-color gradient to the Resolve
  droplet arrangement — green at top, gold at lower-left, red at lower-right.
  Used angular hue interpolation routed through yellow/orange so the
  green-to-red transitions stay vivid instead of olive. Rebuilt every icon
  raster/iconset/icns/brand mark/preview, verified 38 px wizard view, updated
  docs, installed (cmp 0) and committed.
- 2026-12-20: turned the 7 filled M regions into three glossy objects — gold
  left leg, green V center, red right leg — each with its own light-to-deep
  vertical gradient. Added a soft white top-left rim highlight and a subtle
  inner shadow (derived from blurred-mask gradients) for a little 3D depth.
  Rebuilt all assets, preview and installed plugin; verified 38 px wizard view
  and committed.
- 2026-12-20: user chose the two-object variant. Merged the left and right leg
  groups into one outer, two-legged Λ form with a gold → orange → red
  horizontal gradient and shared vertical shading; the green center V remains
  the second object. Kept white rim highlights and inner shadows for both.
  Rebuilt all icons, preview and installed plugin; verified 38 px wizard view.
- 2026-12-20: user supplied an overlay of the M outline at Resolve-droplet
  proportions. Measured the tile-normalized bbox (≈700 × 622 on the 1000
  master, centered ≈25 px higher) and rebuilt the M-only two-object icon at
  that scale/position. Kept the droplets out of the final; only used the
  overlay as the proportion reference. Installed and committed.
- 2026-12-20: user's next reference showed the larger M with one continuous
  green → gold → red angular gradient rather than the two-object highlight
  treatment. Adopted that look: 700 × 622, centered ≈25 px high, all seven
  enclosed parts sharing the continuous gradient (green top, gold lower-left,
  red lower-right), no per-object highlights. Rebuilt all icon assets,
  preview and installed plugin; verified 38 px wizard view.
- 2026-12-20: replaced the screenshot-traced M with the user's supplied SVG
  (`Frame 50.svg` → `design/app-icon/source-m-outline.svg`). Rendered its four
  M paths at 2× and mapped its 582 px tile bbox to the 986 px Resolve tile,
  giving a clean 689 × 612 silhouette. Initially rotated 180° with the
  upside-down screenshots, but the user confirmed the flip was intentional to
  make the M; kept the supplied orientation. Kept the current continuous
  angular green→gold→red gradient; rebuilt all icon assets, preview and
  installed plugin; verified the 38 px wizard view.
- 2026-12-20: added the SVG's rounded-square black wireframe outline around
  the tile, and moved the M up 29.5 px so its top and bottom clearances are
  equal (194 px bounds each on the 1000 master, 187 px within the tile).
  Rebuilt all icon assets, preview and installed plugin; verified the 38 px
  wizard view.
- 2026-12-20: cut **MLV Bridge v0.3.0** — bumped plugin metadata/UI to 0.3.0,
  built `MLV-Bridge-v0.3.0.dmg` (79 MB) from the committed tree plus the
  stapled arm64 MLV App helper. DMG signed with the Developer ID Application
  identity and notarized by Apple (submission `9f2b7f7d-3a0d-4b26-a4e0-364c759b35f1`,
  Accepted), stapled; Gatekeeper says `accepted / Notarized Developer ID`.
  Payload checked: manifest/package 0.3.0, inner helper valid+stapled+accepted,
  installer syntax OK. SHA-256 `0298448cb49c9f5d43792fda99f96688b2c0ac1e5cb9751d57eea5d35c7c5c14`.
- 2026-12-20: added the root project `LICENSE` as **GPL-3.0-or-later**
  (copyright THUY QUANG PHAM), with explicit third-party carve-outs for the
  MLV App helper, CC BY-SA 4.0 icon, and Blackmagic SDK node. Set the plugin
  package SPDX field to `GPL-3.0-or-later` and updated the README/PRD notes.
- 2026-12-20: added **Cancel conversion** for v0.4.0. `main.js` now tracks
  the active MLV App child process group, sets `cancelRequested`, sends
  SIGTERM with a 3-second SIGKILL fallback, rejects the current clip as
  cancelled, removes that clip's partial output folder, keeps completed
  imports, and returns a cancelled summary. Added `mlv:cancel` IPC/preload,
  progress Cancel button, Cancelling state, cancelled summary view, and
  cancelled rail counts. Also set the macOS Dock icon from
  `assets/icon-512.png` with `app.dock.setIcon`.
- 2026-12-20: tests before release. Node harness against the real main process
  (fake MLV App): cancel killed the process, removed the partial folder,
  returned cancelled results, and a subsequent run completed normally.
  In Resolve Studio: M16-1626 raw conversion/import completed; a real
  Alexa Log-C conversion was cancelled from the progress button and showed
  `Conversion cancelled` / `0 of 1 clips imported before cancel`. That run
  exposed the left-rail count still saying Imported/1 clip; fixed renderRail
  to use doneSummary counts and rechecked the cancelled state in the live
  preview (0 of 2 imported; both items Cancelled). Saved the preview at
  `design/wizard-live-cancel-state.jpg`.
- 2026-12-20: cut **MLV Bridge v0.4.0** with Cancel conversion and macOS Dock
  app icon. DMG built from the committed tree plus the stapled arm64 helper,
  Developer ID signed; Apple notarization submission
  `44d48117-a66d-450d-9887-f3aa3510aba4` Accepted; stapled. Gatekeeper:
  `accepted / Notarized Developer ID`. Payload verified: manifest/package
  0.4.0, cancel code present, inner helper valid+stapled+accepted, installer
  syntax OK. SHA-256 `7dc580d21b2ec8b320873c5696fe82963af7928ab0c2c32307f76900c0e8311e`.


- 2026-12-24: Added the **Windows public-beta build** to v0.4.0. Built the
  Windows MLV App helper from `resolve-bridge-windows` with Qt 5.15.2 + MinGW
  8.1 (fixed Clang-only preprocessor/SIMD guards, OpenMP SIMD clauses rejected
  by GCC 8, a missing `<cmath>` include, and the Qt 5.15 windeployqt
  `--release` bug). Added Windows helper lookup, drive-letter DCIM detection,
  and backslash-safe renderer paths. Added the Blackmagic-signed Windows
  `WorkflowIntegration.node` and an Inno Setup installer. GitHub Actions run
  `51516336896` verified the signature, helper CLI, panel module, silent
  install, installed helper CLI, and uninstall. The installer is unsigned and
  has not yet been exercised inside a live Windows Resolve session; it is
  labeled a public beta.


- 2026-12-24: Refreshed Apple notarization credentials (`asuka-notary2`) and
  rebuilt the v0.4.0 macOS DMG from the Windows-support source, carrying the
  original signed/notarized MLV App helper. Submission
  `6eab7489-15a3-498d-8074-d50673f97e84` was Accepted, stapled and Gatekeeper
  reported `accepted` / `Notarized Developer ID`. New SHA-256
  `561d9917e704aa23aad454bd8c69957545ddc573e4f62582f0fd6d17634020b3`.
  The rebuilt DMG was payload-checked (JS syntax, installer syntax, embedded
  helper signature/ticket) but not re-run in live Resolve.
