# PRD / Epic — MLV Bridge

**Status:** v0.3 wizard built and verified in Resolve; helper Developer ID signed, notarized and stapled (2026-12-20)  
**Date:** 2026-12-19  
**Working name:** MLV Bridge  
**Primary environment:** macOS + DaVinci Resolve Studio 21.1  
**Engine:** MLV App (local build, branch `resolve-bridge`)

> **Owner design direction — 2026-12-19**
>
> The dialog is a **1–2–3 wizard with a vertical tab rail on the left**.
>
> - **1 · Clips** — choose a folder on the SD card, generate thumbnails, then
>   select which clips to use.
> - **2 · MLV App preset** — choose from **MLV App → Profiles → Profile
>   Preset**, using MLV App's own list: Standard, Tonemapped, Film, Alexa
>   Log-C, Cineon Log, Sony S-Log3, Linear, sRGB, Rec. 709, Davinci
>   WG/Intermediate, Fuji F-Log, Canon Log, Panasonic V-Log. Leave every other
>   MLV App setting at its default. An **Advanced** accordion, collapsed by
>   default, holds power-user RAW Correction tools — including **Chroma Smooth**
>   (Off / 2×2 / 3×3 / 5×5) and **Dual ISO** — plus a saved `.marxml` recipe
>   and other overrides. Every advanced control stays off/default unless the
>   user opens the accordion and changes it.
> - **3 · Save & Import** — choose the save folder and import into Resolve.
>
> The bridge must apply the correct aspect ratio automatically, based on the
> MLV readout metadata. For example, **1×3 readout → 3× horizontal stretch**
> (a 1376×2322 clip becomes 4128×2322 / 16:9). A 1.33× anamorphic adapter is a
> separate lens-squeeze override because it is not stored in the MLV metadata.
>
> The tab rail stays fixed on the left while the active step occupies the
> right-hand pane. The three steps remain visible throughout; the active tab is
> unambiguous and Back/Next sit in a stable footer.

## 1. One-line promise

Plug in a Magic Lantern camera card, open MLV Bridge in Resolve, and get your
MLV clips converted to raw CinemaDNG and sitting in the Media Pool without
leaving the edit.

## 2. Why this exists

Magic Lantern records raw video as `.MLV` files. DaVinci Resolve cannot import
them directly. The current manual workflow is:

1. Find the `.MLV` files on the card.
2. Open MLV App, choose each clip, choose CinemaDNG export settings and a
   destination.
3. Wait for MLV App to write a DNG sequence folder per clip.
4. Switch to Resolve, find those folders, import each sequence, and check that
   it arrived as one clip.
5. Realise you need to do it again for the next card or clip.

It works, but it is repetitive, easy to get wrong, and splits attention between
two apps. MLV App is excellent at the raw conversion and Resolve is excellent
at editing. The missing product is the hand-off between them.

Resolve has no public API for adding an import codec, so MLV Bridge does the
practical version: a focused Workflow Integration panel that orchestrates
MLV App's conversion and Resolve's media import.

## 3. Product vision

**Make MLV feel like a first-class source format in Resolve.**

- One place to start: **Workspace → Workflow Integrations → MLV Bridge**.
- The card is the first thing the panel understands, not a folder the user has
  to decode.
- The output is real raw CinemaDNG, processed by the MLV App pipeline people
  already trust.
- The result is already in the current bin, ready to drop on a timeline.

This is not a new editor and not a replacement for MLV App. It removes the
manual relay between the camera card, MLV App and Resolve.

## 4. Users and jobs

### Primary user — Magic Lantern shooter/editor

Shoots raw video on a Canon body running Magic Lantern, often on a tight
budget. Uses Resolve for editing. Wants the card-to-timeline path to be quick,
reliable and free of file-management homework.

### Secondary user — returning MLV App user

Already has MLV App and a CDNG workflow. Wants the same result with fewer
manual steps and more confidence that every clip made it in.

### Jobs to be done

| When… | I want to… | So that… |
|---|---|---|
| I mount a card with MLV files | see the clips in Resolve without hunting through folders | I can start working immediately |
| I have several clips | choose the clips, MLV App preset and destination once | the whole batch runs without repeating dialogs |
| Conversion is running | see which clip and frame it is on | I know whether it is working, stuck or finished |
| A clip finishes | see it arrive in the current bin as one named sequence | I can drag it to a timeline and edit |
| Something fails | know exactly which clip failed and why | I can retry or fix it without guessing |

## 5. Goals and success criteria

### Product goals

1. Remove the manual MLV App → Finder → Resolve relay for normal ingestion.
2. Make the card-to-bin path understandable in one glance.
3. Never silently lose, misname or fake an import.
4. Keep MLV App's conversion quality and raw output intact.
5. Leave the user inside Resolve and ready to edit.

### Success criteria for v1

- After the card is mounted, a user can get all card clips into the current bin
  through the panel in **no more than three deliberate actions** (open panel,
  accept destination, start conversion) on the normal path.
- With 5 target users in a first-use test, **all 5 complete the normal ingest
  without assistance** and can say where the DNG files went and which bin they
  entered.
- **Zero silent failures** across the validation set: each selected clip either
  becomes one complete imported sequence or produces a named error.
- A user never needs to open MLV App, Finder or the Scripts fallback during the
  normal card workflow.
- No files are written to, moved from or deleted from the camera card.
- Panel feedback starts within one second and progress advances while frames
  are being written.
- Core conversion behaves no slower than MLV App's manual CDNG export of the
  same clip.

These are targets to measure; only prototype-level verification exists so far
(section 15).

## 6. Non-goals

- A full NLE, competing with Resolve or FilmCraft.
- Replacing MLV App's raw engine, debayer, focus-pixel or Dual ISO processing.
- Grading or baking looks into DNG. Colour work stays in Resolve.
- A third-party Resolve codec/importer SDK plugin — Resolve does not expose an
  import-codec plugin API.
- Cloud conversion, uploads, accounts, AI features or telemetry.
- Proxy/ProRes editing workflows in the first release.
- Windows/Linux and non-Resolve editors in the first release.
- A general file manager, media asset manager or backup utility.

## 7. Product principles

1. **Card is read-only.** Conversion reads from the card and writes only to the
   chosen destination.
2. **One obvious job.** The panel is for getting MLV into the bin, not for
   configuring every MLV App feature.
3. **Show the truth.** The UI reflects the output folder, the clip being written
   and whether Resolve really returned an imported item.
4. **Few choices up front.** Normal path is card → destination → convert.
   Recipes and converter location are optional/advanced.
5. **Local and quiet.** No network. No new project, timeline or account without
   consent.
6. **Resolve-native manners.** Looks like a pro tool in Resolve's dark room;
   never hides a blocking problem in a spinner.

## 8. Primary flows — three-tab wizard

The wizard uses a **vertical tab rail on the left**. The rail stays locked in
place while the active step renders in the right-hand content pane. A single
footer holds Back and Next; the final action is Convert & Import.

### A. Normal card ingest

1. Card is mounted. User opens Workspace → Workflow Integrations → MLV Bridge.
   **1 · Clips** is active.
2. User chooses the folder on the card that contains the MLV files. If a card
   is detected, the native folder picker starts at its `DCIM` folder.
3. The folder's clips appear as a **thumbnail grid**. All valid clips are
   ticked by default; the user can untick clips. Next becomes available when
   at least one clip is selected.
4. **Next → 2 · MLV App preset.** The pane mirrors MLV App's Profiles panel:
   a **Profile Preset** list with MLV App's names and order. The user picks one.
   Everything else in MLV App stays at its default.
5. **Next → 3 · Save & Import.** User confirms save folder and sees the
   auto-detected aspect correction for the selection.
6. User presses **Convert & Import**.
7. Panel shows clip x of y, filename and frame progress.
8. Each finished clip appears in the current Media Pool bin.
9. Panel reports "Imported N of N clips"; **Go to Edit page** is offered.
10. User edits the imported clip(s) in Resolve.

### B. Manual clip selection

1. User opens the panel with no card mounted, or cannot reach the card path in
   the folder picker.
2. **Choose individual clips…** opens the native multi-file picker for `.mlv`
   files from anywhere; thumbnails are generated for that selection.
3. User continues from step 4 above.

### C. Advanced controls (power users)

1. On step 2, below the Profile Preset, an **Advanced** accordion is collapsed
   by default.
2. The first group inside it is **RAW Correction**, mirroring the MLV App
   panel: Enable RAW Correction, Dark-Frame Subtraction, Fix Focus Dots, Fix
   Bad Pixels, Chroma Smooth and Dual ISO, with MLV App's defaults and choices.
   Chroma Smooth offers Off / 2×2 / 3×3 / 5×5. Dual ISO is off by default.
3. Other advanced groups hold an MLV App `.marxml` recipe, further processing
   overrides, output details and converter path.
4. If an advanced option is changed, a quiet "Advanced settings changed" note
   stays visible even when the accordion is closed, with a reset affordance.
5. With no advanced changes, MLV App runs only with the chosen Profile Preset
   and its defaults for everything else.

### D. Recovery from a failure

1. A clip fails conversion or import.
2. Panel keeps the selection and shows the clip name plus a readable reason.
3. Other clips may continue. Successful clips report separately.
4. User can go Back to fix clip selection, the preset or retry. Advanced
   overrides remain available under their accordion.

### E. Wizard navigation

- The rail lists all three steps for the whole task, even when a later step is
  not yet reachable.
- The active step has the only filled accent marker; completed steps show a
  quiet check state; unavailable steps are visibly disabled.
- **Next** is the primary action on steps 1–2. **Convert & Import** replaces it
  on step 3.
- Back is available on steps 2–3. Tabs for steps already validly reached may be
  clicked directly.
- While a job runs, navigation and clip selection are locked; progress and
  results own the content pane.

## 9. Scope and requirements

Priorities: **P0 = required for the first design-ready usable release**,
**P1 = next hardening/round**, **P2 = later**.

### A. Entry and install

| ID | Requirement | Priority |
|---|---|---|
| A1 | A **Workflow Integration** entry appears under Workspace → Workflow Integrations → MLV Bridge in Resolve Studio. | P0 |
| A2 | A Scripts-menu fallback is available for users who cannot install the system plugin. | P0 (exists) |
| A3 | Installation is one command or one package; the Workflow Integration step asks for admin approval once. | P0 |
| A4 | The distributed app does not depend on a developer workspace, `/tmp` Qt install, Python environment or manually started service. | P0 |

### B. Clips and card discovery

| ID | Requirement | Priority |
|---|---|---|
| B1 | Step 1 starts by choosing a folder on the SD card. The native folder picker opens at a detected card's `DCIM` folder when available. | P0 |
| B2 | After a folder is chosen, recursively list the valid `.mlv` files inside it. | P0 |
| B3 | Generate and show a thumbnail per clip as a grid; each tile includes a checkbox, filename and small folder context. | P0 |
| B4 | Start with all valid clips selected; the user can tick/untick clips individually. | P0 |
| B5 | Manual multi-file picker remains as an escape hatch and produces the same thumbnail grid. | P0 |
| B6 | Show clear states for an empty folder, no MLV files, or a clip whose thumbnail fails to generate. | P0 |
| B7 | Never write to or delete from the camera card. Folder scan is read-only. | P0 |
| B8 | Handle many clips and long filenames without breaking layout; thumbnail grid scrolls independently. | P0 |
| B9 | Refresh the folder listing after a card is mounted/removed while the panel is open. | P1 |
| B10 | Recognise spanned MLV sets (`.M00`, `.M01`…) as one clip without showing every part. | P1 |

### C. Destination and storage

| ID | Requirement | Priority |
|---|---|---|
| C1 | Default to `~/Movies/MLV Bridge`; let the user pick another folder. | P0 |
| C2 | Show the full destination path and persist the last used destination. | P0 |
| C3 | Create the chosen folder if needed; fail before conversion if it is not writable. | P0 |
| C4 | Show the current bin name / where the clips will be imported. | P0 (design target) |
| C5 | Estimate output size and check free space before a large job. | P1 |
| C6 | Explain that DNG files stay on disk and Resolve references them. | P0 |
| C7 | Offer Uncompressed vs Lossless CinemaDNG. | P1 |

### D. MLV App preset (Step 2) and recipe

| ID | Requirement | Priority |
|---|---|---|
| D1 | Optional MLV App `.marxml` recipe; Choose and Clear controls; persist last recipe. | P0 |
| D2 | No recipe means MLV App defaults, not a silently substituted custom look. | P0 |
| D3 | Show a short explanation of what a recipe changes, and distinguish it from Resolve grading. | P0 |
| D4 | Validate the recipe path and report a readable error before starting. | P0 |
| D5 | Step 2 mirrors MLV App's **Profile Preset** dropdown in list and order: Select Preset…, Standard, Tonemapped, Film, Alexa Log-C, Cineon Log, Sony S-Log3, Linear, sRGB, Rec.709, Davinci WG/Intermediate, Fuji F-Log, Canon Log, Panasonic V-Log. | P0 |
| D6 | Normal path changes **only** this preset. Every other MLV App control (transfer function, gamut, gamma, tone mapping, creative sliders, raw corrections) stays at its MLV App default. | P0 |
| D7 | Preset handling is honest: rendered outputs/thumbnails can use the MLV App profile; raw CDNG cannot carry it. If a preset needs rendered pixels, use MLV App's processed pipeline and tell Resolve the matching input color space/gamma. Never present raw DNG as if a preset had been baked into it. | P0 |
| D8 | Copy names the selected preset as a color-space transform / footage-matching target, not a creative look. Use MLV App's own preset names (e.g. “Alexa Log-C”, optionally with an “ARRI LogC3” alias). | P0 |
| D9 | An **Advanced** accordion sits below the preset list, collapsed by default. Its first group is **RAW Correction**, mirroring MLV App: Enable RAW Correction, Dark-Frame Subtraction, Fix Focus Dots, Fix Bad Pixels, Chroma Smooth, Dual ISO (plus the other MLV App raw controls it needs). Further groups hold an optional `.marxml` recipe, extra MLV App processing controls, converter path and output details. An advanced-changed state is visible even while collapsed. | P0 |
| D10 | Remember the last selected preset for the next run. | P0 |
| D11 | Advanced RAW Correction uses MLV App's own labels and choices. Chroma Smooth offers Off, 2×2, 3×3, 5×5; the default is Off. Dual ISO follows MLV App's choices and stays Off unless enabled. | P0 |
| D12 | Advanced controls are applied through MLV App's actual pipeline. Unsupported/incompatible combinations (for example Dual ISO on a clip that does not support it) are explained, not silently changed. | P0 |
| D13 | A Reset Advanced control restores MLV App defaults for every advanced option without changing the chosen Profile Preset. | P0 |
| D14 | If an advanced option is active, the collapsed accordion shows a quiet "changed" summary so the user cannot forget it is on. | P0 |

### E. Conversion and import

| ID | Requirement | Priority |
|---|---|---|
| E1 | Primary action is disabled unless there is at least one clip, a valid destination and a found MLV App converter. | P0 |
| E2 | Convert selected clips sequentially through MLV App's headless batch mode; one folder per clip. | P0 |
| E3 | Output is an uncompressed CinemaDNG sequence named `<clip>/<clip>_NNNNNN.dng`; audio is written beside it when present. | P0 |
| E4 | After a successful conversion, import the clip folder into the current Media Pool bin as one sequence. | P0 |
| E5 | Success is reported only after Resolve returns the created MediaPoolItem; never infer from files alone. | P0 |
| E6 | Show per-clip progress using frames written / total frames, plus batch position (x of y). | P0 |
| E7 | Completion summary gives imported count/total, per-clip failures and where the DNGs were saved. | P0 |
| E8 | Provide **Go to Edit page** when at least one clip imported. | P0 (exists) |
| E9 | Do not auto-create a timeline in the first release. | P0 |
| E10 | Cancel the current job/queue and cleanly remove its incomplete output. | P1 |
| E11 | Retry a failed clip; resume an interrupted multi-clip batch without duplicate imports. | P1 |
| E12 | If the target output already exists, make overwrite/replace behaviour explicit. | P1 |
| E13 | Auto-apply aspect correction from MLV readout metadata before Resolve import. 1×3 readout → 3× horizontal stretch (1376×2322 becomes 4128×2322 / 16:9); 5D3 5×3 and Dual ISO/other modes follow MLV App's detection ranges. | P0 |
| E14 | Show the detected readout squeeze and resulting stretched dimensions in Step 3, with a manual override for an anamorphic lens factor (e.g. 1.33×, 1.5×, 2×). Metadata cannot know which adapter lens was attached. | P0 |
| E15 | For 1×3 readout, do not substitute 1.33×: 1.33× is an anamorphic adapter factor; the 1×3 sensor readout needs 3× width. Both controls can exist independently. | P0 |
| E16 | Never derive a clip's aspect from the project/timeline aspect. Its natural geometry comes only from recorded raster × readout metadata (plus any explicit lens-adapter factor). A 16:9, 4:3 or Academy timeline must show the same clip with the same natural proportions and fit/crop it — never stretch it to fill. | P0 |
| E17 | Offer an optional **Bake readout stretch into DNG** in raw mode (default off). It must write the widened square-pixel DNG raster itself so Resolve needs no Clip Attributes. Show caveats before use: ~3× file size and slower; slight softening from horizontal interpolation; no longer true one-sample-per-photosite raw; horizontal integer readout/lens factors only (reject Dual ISO and fractional lenses). 70D 3×3 ratio-1 clips need no bake. | P1 |

### F. Feedback, recovery and trust

| ID | Requirement | Priority |
|---|---|---|
| F1 | Panel remains responsive while conversion runs; controls that could start a second job are disabled. | P0 |
| F2 | Missing MLV App: show a locate action; accepting a valid `.app` or executable persists it. | P0 (exists) |
| F3 | Name the failed clip and a human-readable cause for conversion, import, path and recipe errors. | P0 |
| F4 | Error text is not conveyed by colour alone; success and failure are explicit. | P0 |
| F5 | All interactive controls are reachable by keyboard and have usable accessible names/focus. | P0 |
| F6 | Panel state survives a restart (converter, output folder, recipe). | P0 |
| F7 | Closing the panel during conversion gives an explicit outcome; never leave a half-imported clip looking successful. | P1 |
| F8 | No network requests, telemetry or external accounts. | P0 |

### G. Platform and distribution

| ID | Requirement | Priority |
|---|---|---|
| G1 | macOS first; Resolve Studio 21.1 tested. | P0 |
| G2 | Panel uses current Resolve Electron sandbox model (`contextIsolation`, no `nodeIntegration`, preload bridge). | P0 (exists) |
| G3 | Keep a Scripts-menu fallback for setups where Workflow Integrations are unavailable. | P0 (exists) |
| G4 | Decide repository, licence and release packaging before external alpha. | P0 |
| G5 | Windows/Linux and free-Resolve support. | P2 |

### H. Wizard shell (Step 1–3)

| ID | Requirement | Priority |
|---|---|---|
| H1 | Wizard has a persistent **vertical tab rail on the left** with steps 1 · Clips, 2 · MLV App preset, 3 · Save & Import, in that order. | P0 |
| H2 | Active tab is unambiguous; completed and unavailable tabs have distinct, labelled states (not colour alone). | P0 |
| H3 | Active step content occupies the right pane; Back and Next sit in a fixed footer. Step 3's primary action is Convert & Import. | P0 |
| H4 | Next from step 1 requires at least one selected clip. Next from step 2 requires a selected Profile Preset (a remembered preset from a previous run counts). | P0 |
| H5 | Previously completed steps can be revisited by tab; unreachable steps cannot. | P0 |
| H6 | During conversion, navigation and clip selection lock and the progress/result lives in the right pane. | P0 |
| H7 | Keyboard order follows rail → content → footer; focus is visible throughout. | P0 |

## 10. States to design

The current panel is a functional placeholder. The design pass should cover
these states explicitly, with final copy.

| Step / state | What the user needs to understand | Key action |
|---|---|---|
| Step 1 · no folder chosen | Start by choosing the folder on the SD card; card folders should be easy to reach. | Choose folder… |
| Step 1 · reading folder / thumbnails | Clips are being found and thumbnails generated; progress is visible. | Wait |
| Step 1 · thumbnails ready | Which clips are in the folder, which are selected, how many. | Untick / tick, Next |
| Step 1 · empty or unreadable | No MLV files here, folder unreadable, or thumbnails failed. | Choose another folder |
| Step 1 · many clips | Thumbnail grid scrolls; selection count remains visible. | Continue |
| Step 2 · no preset chosen | Must choose a Profile Preset from the MLV App list before continuing. | Choose preset |
| Step 2 · preset selected | Which MLV App preset is active, that it is a color-space transform, not a look. | Next |
| Step 2 · preset unavailable | A preset exists in MLV App but this build cannot export it; say why. | Choose another |
| Step 2 · Advanced closed | There are optional power-user controls; the normal path needs only the Profile Preset. | Open Advanced |
| Step 2 · Advanced open, untouched | RAW Correction, recipe and output controls are there but every MLV App default is unchanged. | Use a control |
| Step 2 · Chroma Smooth on | Active mode (2×2 / 3×3 / 5×5) and that it is a RAW Correction, not the preset. | Change / reset |
| Step 2 · Dual ISO on / unavailable | Whether Dual ISO is active for the batch, and if not, why it cannot apply. | Adjust / review |
| Step 2 · Advanced changed | Extra settings are active even though the accordion is closed. | Review or reset |
| Step 3 · ready | Save folder, selected preset summary, auto-aspect result, what will happen. | Convert & Import |
| Step 3 · destination changed | New path is shown and remembered. | Change folder… |
| Step 3 · converter missing / moved | What is missing and how to locate MLV App. | Locate MLV App… |
| Rail · active / complete / unavailable | Where I am, what is done, what I can reach. | Click tab / Next |
| Converting | Clip position, filename, frame progress, navigation locked. | Wait / Cancel later |
| All imported | Count, destination, success, next step. | Go to Edit page |
| Partial success | Exactly which imported and which failed, with retry path. | Retry (P1) / Back |
| Conversion or import error | Named clip, readable cause, no false success. | Back / retry |
| No project open / Resolve busy | Cannot import yet; keep clips and explain. | Try again |
| Closing / interrupted | What happened to the job and any half-written output. | Return / retry |

The first state-complete design pass should cover at least: Step 1 thumbnails
ready, Step 2 with a preset active, Step 3 ready with auto-aspect visible,
converting, all imported and partial failure.

## 11. Design brief — the next step

### Layout contract

```text
┌──────────────────┬─────────────────────────────────────────┐
│  MLV BRIDGE      │  2 · MLV App preset                     │
│                  │                                         │
│  ● 1  Clips      │  Profile Preset                         │
│    3 selected    │  ┌───────────────────────────────────┐  │
│                  │  │ Alexa Log-C                     ▾ │  │
│  ○ 2  MLV preset │  └───────────────────────────────────┘  │
│                  │  ARRI Wide Gamut 3 / LogC3 target       │
│                  │                                         │
│  ○ 3  Save       │  ▸ Advanced                             │
│       & Import   │                                         │
│                  │  [ Back ]                    [ Next ]   │
└──────────────────┴─────────────────────────────────────────┘
```

- The **vertical tab rail** is the primary navigation and stays fixed on the
  left. Brand mark at top, three steps beneath, optional compact job status at
  the bottom.
- The right pane contains only the active step. The footer is stable across
  steps so Next never moves.
- This is one wizard, not a nested sidebar + tabs + accordion. Keep the left
  rail as the only step navigation.

### What to design

The **Workflow Integration panel** is the product surface. The Scripts-menu
fallback can remain utilitarian and shares the same language.

Design these things:

1. **Left rail and wizard contract.** Rail width, spacing, active/complete/
   unavailable states, label wording, tab order, and how a compact job summary
   appears at the bottom if needed. Use semantic tab semantics for the rail.
2. **Step 1 · thumbnail grid.** Choose-folder entry, loading/generating
   placeholders, thumbnail tile proportions, checkbox/selected state, filename,
   source folder context, selected count, select-all/none or equivalent.
   Remember the chosen folder and start the folder picker at the card's DCIM
   when one is mounted.
3. **Step 2 · MLV App Profile Preset, on its own.** Reproduce the familiar
   MLV App panel: one **Profile Preset** list/dropdown with the exact labels
   and order from the screenshot (Select Preset…, Standard, Tonemapped, Film,
   Alexa Log-C, Cineon Log, Sony S-Log3, Linear, sRGB, Rec.709, Davinci
   WG/Intermediate, Fuji F-Log, Canon Log, Panasonic V-Log). No alternative
   card grid and no extra normal-path controls. Add one short line describing
   what the chosen preset targets (for Alexa Log-C: ARRI Wide Gamut 3 / LogC3).
4. **Advanced accordion.** Directly below the preset, collapsed by default,
   labelled *Advanced*. Its first group is **RAW Correction**, laid out in MLV
   App's own language: Enable RAW Correction, Dark-Frame Subtraction, Fix Focus
   Dots, Fix Bad Pixels, **Chroma Smooth** (Off / 2×2 / 3×3 / 5×5) and
   **Dual ISO**. Chroma Smooth and Dual ISO are the two power tools most likely
   to matter to this audience, so make them easy to find without opening a
   nested settings tree. Further groups hold an optional `.marxml` recipe,
   output details and converter path. Show a quiet "Advanced settings changed"
   indicator and Reset Advanced when any option is active while collapsed.
   With no advanced changes, everything except the Profile Preset remains MLV
   App's default.
5. **Step 3 · Save & Import.** Destination summary/change, summary of selected
   clips, selected preset, and the auto-detected aspect result. Primary action
   is Convert & Import. Keep rare controls out of the normal path but reachable.
6. **Aspect correction block.** Show the detected readout mode, the applied
   stretch and resulting dimensions. For example:
   `1×3 readout → 3× width → 4128×2322 (16:9)`.
   A lens adapter choice (1.33×, 1.5×, 1.75×, 2×) sits separately as an
   override; it is not the same as sensor readout correction.
7. **Progress and result language.** The right pane should feel alive during
   conversion, honest during errors and quietly confident when finished.
8. **Destination, bin and persistence.** Make clear where DNGs or processed
   masters go, that files remain on disk, and that the clips enter the current
   bin. Show the bin name if Resolve exposes it.
9. **Copy and terminology.** MLV App calls `.marxml` files “receipts”; the
   current panel says recipes. Pick one user-facing word and explain it once.
   Preserve MLV App's actual preset names over inventing new ones.
10. **Error and recovery states.** One bad clip among several, missing
   converter, missing card, folder not writable, unsupported preset, retry.
11. **Accessibility and keyboard path.** Visible focus, meaningful button
    names, non-colour error cues, logical tab order, and graceful keyboard use.
12. **Visual language.** Dark + amber is the starting palette, not a brand
    mandate. It should feel at home in Resolve Studio without pretending to be
    Resolve. This is a focused utility, not a dashboard.

### Constraints

- Electron window. Two-column wizard needs more width than the current
  single-column 640 px prototype; roughly 820–920 px wide × about 760–820 px
  tall is the working range.
- No network fonts or dependencies. System typography.
- Native macOS file pickers for choosing the SD folder, individual clips,
  destination and MLV App; a recipe picker lives inside Advanced.
- Thumbnail generation is asynchronous; design skeleton/loading and per-tile
  failure without freezing the grid.
- Conversion may take seconds to minutes; the panel stays responsive and
  progress is visible.
- Paths and filenames may be long and contain spaces; wrap or truncate while
  keeping the full value available.
- The primary action remains one button on each step. The normal path is
  folder → preset → save & import.
- Existing prototype styles and markup are in
  `mlv-resolve-bridge/workflow-plugin/com.muen.mlvbridge/`. Treat the current
  stacked-card UI as reference, not as the target layout.

### Useful design deliverables

- State map for the wizard with final copy.
- High-fidelity comps for the six priority states.
- Interaction notes for tab navigation, progress, errors and success.
- Token/component handoff notes (spacing, type scale, colours, focus states).
- A clickable prototype or adjusted HTML/CSS if useful.

### Open design questions

1. **Tab label for step 2.** “MLV App preset”, “Preset”, or “Profiles”?
2. **Default preset.** Remember the last preset (you often use Alexa Log-C)
   or start on a neutral/default choice? Should “Select Preset…” appear as a
   placeholder or should the list start at Standard?
3. **Naming ARRI LogC3.** MLV App labels it “Alexa Log-C”. Keep that label
   exactly, or show `ARRI LogC3 (Alexa Log-C)`?
4. **Thumbnail preview and preset.** Thumbnails should probably reflect the
   chosen MLV App preset so you see the same monitoring image as MLV App.
   Confirm this is desired.
5. **Auto-aspect visibility.** Should the 3× correction be prominent on Step 3,
   or summarised and editable behind an expander?
6. **Lens squeeze placement.** One per-session override inside Advanced, per
   clip on Step 1 tiles, or both?
7. **Advanced scope.** Chroma Smooth and Dual ISO are in. Do Fix Focus Dots,
   Fix Bad Pixels, Dark Frame and Vertical Stripes ship in the same group, or
   under a further "More RAW Correction" disclosure? Do these advanced
   settings apply to the whole batch, or per clip?
8. **“Recipe” vs “receipt”.** Which word will MLV users understand?
9. **Result hand-off.** Is “Go to Edit page” enough, or should the panel also
   offer “New timeline from these clips” later?
10. **Brand tone.** MLV Bridge is a working name. The panel should have a small
    identity without becoming a separate brand system.

## 12. Current prototype — what exists

Implemented and tested locally:

- An Electron Workflow Integration panel registered in Resolve Studio 21.1.
- Card scan for `.MLV` under `/Volumes/<card>/DCIM`, with preselect; manual
  multi-file chooser works from anywhere.
- Output folder picker, persisted settings and optional `.marxml` recipe.
- Headless MLV App CinemaDNG exporter in a local branch `resolve-bridge`.
- Per-clip progress in the panel (frames written / total frames).
- Import into the current Media Pool bin as one DNG sequence per clip.
- Success summary with count, destination, per-clip errors and Go to Edit page.
- Scripts-menu Python fallback with Convert MLV and Import CDNG commands.
- Installer for panel + fallback.

The working UI shown in `mlv-resolve-bridge/workflow-panel-success.webp` is a
functional first pass. Treat its layout, copy and styling as a baseline to
critique and redesign.

## 13. Technical architecture and constraints

```text
Resolve Studio
  └─ Workflow Integration panel (Electron: HTML/CSS/JS)
       ├─ preload.js — contextBridge + IPC only
       ├─ main.js — card scan, conversion jobs, Resolve API calls
       ├─ WorkflowIntegration.node — Resolve's scripting bridge
       └─ spawn MLV App --batch
             ├─ reads .MLV from card / disk
             ├─ writes <output>/<clip>/<clip>_NNNNNN.dng (+ .wav if present)
             └─ [BATCH] log lines drive progress
       └─ AddItemListToMediaPool([{ media: clipFolder }])
             └─ current bin gets one sequence clip per finished folder
```

### Key facts and decisions

- **No import-codec plugin.** Resolve's public CodecPlugin SDK is encode-only.
  OpenFX runs after a clip is decoded. Workflow Integration + scripting is the
  supported automation route.
- **Electron is still supported.** Resolve 21.1 launched both the pre-existing
  AI Generator Minimal plugin and MLV Bridge. Since 19.0.2, plugins must respect
  Electron sandboxing/context isolation; legacy `nodeIntegration: true` patterns
  are the likely source of "Electron plugins are blocked" reports.
- **Workflow Integrations are Studio-only.** Free Resolve needs the
  Scripts-menu fallback, which has not been exhaustively tested on free.
- **One-install bundle — decision 2026-12-19.** MLV Bridge ships with a
  self-contained MLV App helper built from our `resolve-bridge` fork. Users
  install MLV Bridge once and never install or launch the MLV App UI
  separately. The panel is not a wrapper around MLV App's GUI: it spawns the
  bundled headless helper as a subprocess. The helper must be bundled with its
  Qt/runtime dependencies, signed/notarised, and shipped with GPL notices and
  source access. During development the installer still points at the
  workspace build; packaging this bundle is P0 before alpha.
- **MLV App is GPL-3.0.** It is used as a separate executable through
  `--batch`. This keeps MLV App's raw pipeline authoritative. The MLV Bridge
  code itself is GPL-3.0-or-later (decided 2026-12-20); third-party notices and
  the CC BY-SA 4.0 icon remain separately licensed.
- **No MLVFS on macOS.** Magic-Lantern-Tools' Windows auto-ingest/MLVFS approach
  inspired the card scan; MLVFS's Mac path depends on old FUSE support.
- **No codec work in the bridge.** Raw CDNG generation remains in MLV App;
  grading and editorial stay in Resolve.
- **Local only.** No server, cloud, login or network calls.
- **Output is kept.** DNG folders live on ordinary disk; Resolve references
  them. Moving or deleting output will make Resolve offline.

### Source assets

- Bridge docs and installer: `mlv-resolve-bridge/`
- Panel source: `mlv-resolve-bridge/workflow-plugin/com.muen.mlvbridge/`
- Local MLV App branch: `mlv-app/` (`resolve-bridge`), headless exporter in
  `src/batch/HeadlessCdngExport.cpp` and `src/batch/BatchRunner.cpp`
- Installed plugin path:
  `/Library/Application Support/Blackmagic Design/DaVinci Resolve/Workflow Integration Plugins/com.muen.mlvbridge`
- Python fallback installed under the user's Resolve `Fusion/Scripts/Utility/`

## 14. Known gaps and risks

| Risk / gap | Impact | Next move |
|---|---|---|
| MLV App `resolve-bridge` is local and unmerged; based partly on an old unmerged batch PR. | Upstream drift, maintenance. | Keep changes small; separate build-fix commits; upstream or maintain a fork deliberately. |
| Current MLV App build relies on temporary Qt installed under `/tmp`. | Panel breaks after reboot or on another machine. | Build a self-contained app/bundle and verify on a clean Mac. |
| Only uncompressed CDNG is exposed. | Large disk use; user expectation may differ from their MLV App preset. | Add lossless option and size/free-space guidance. |
| Only one 28-frame 700D clip has been verified. | Hidden failures with real camera files (audio, spanned, Dual ISO, 60 fps, huge clips). | Build a validation matrix; test the real 1376×2322 card clips. |
| Spanned MLV sets (`.M00`/`.M01`) are not treated as one clip. | Long recordings may appear as pieces or be missed. | Include in P1 input support; design list representation. |
| No cancel/retry/resume. | Bad job or disk-full can strand user. | Add task control and clear recovery design. |
| Overwrite behaviour is unspoken. | Re-running a job silently rewrites same-named DNG folders. | Decide explicit replace/keep-both rules. |
| No automated tests / CI for the headless branch. | Regression risk. | Add small golden-clip check and CLI smoke test. |
| Workflow Integrations require Resolve Studio. | Free-resolve users cannot use primary surface. | Test/position Python fallback; later simplify install. |
| Shared asset `WorkflowIntegration.node` from Resolve SDK. | Redistribution/licensing unknown. | Confirm SDK terms before publishing a build. |

## 15. Evidence so far

Environment: macOS 26.5, DaVinci Resolve Studio 21.1.0.14, MLV App built from
current master plus local headless commits.

- **Bridge test clip:** 28-frame, 1280×720, 23.976 fps 700D MLV
  (`M16-1626.MLV`).
- **Export:** 28 valid 14-bit uncompressed Bayer RGGB DNGs, one sequence folder,
  read correctly by Resolve at 23.976 fps and displayed on a test timeline.
- **Panel end-to-end:** opened from Resolve's Workflow Integrations menu,
  manually chose the clip, pointed at an output folder, showed progress,
  reported "Imported 1 clip into the current bin", and Resolve listed the clip
  in the current bin.
- **Exercise with card:** the Scripts-menu bridge converted and imported a card
  clip before the panel work (user-confirmed).
- **Electron compatibility:** existing AI Generator Minimal workflow plugin
  launched a window under Resolve 21.1; MLV Bridge does the same.
- **Not yet verified:** panel card preselect on a live card, real 1376×2322
  clips, audio-bearing clips, spanned clips, Dual ISO, free Resolve, new-machine
  installation, cancellation and failure recovery.

## 16. Milestones

| Milestone | Outcome | State |
|---|---|---|
| M0 — proof | MLV App headless CDNG exporter; Resolve imports output correctly. | Done |
| M0.2 — panel proof | Workflow Integration panel converts and imports a clip end to end. | Done |
| M1 — design | State-complete UX/UI direction for the panel and copy deck. | **Next** |
| M2 — alpha hardening | Self-contained package; tested input matrix; clear errors; cancel/retry decisions implemented; upstreamable CLI. | Queued |
| M3 — beta | Installer polish, docs, feedback from MLV shooters, possible Windows/Linux or free-Resolve path. | Later |

## 17. Definition of done for the design pass

- A chosen panel structure, not just a restyle: hierarchy, flow and primary
  action are settled.
- High-fidelity comps for the six priority states and enough error-state designs
  for implementation.
- Final UI copy for headings, hints, buttons, progress and error messages.
- A state map/handoff that a developer can implement without guessing.
- Accessibility notes: focus, keyboard order, names, contrast and non-colour
  cues.
- Decision on "recipe" vs "receipt", and how destination/current bin are shown.
- A short list of design follow-ups for P1 features, clearly outside the first
  implementation.

## 18. Change log

- **2026-12-19 — v0.1:** Scripts-menu MLV Bridge, MLV App headless exporter,
  first successful 700D CDNG → Resolve import.
- **2026-12-19 — v0.2:** Workflow Integration Electron panel, card scan, frame
  progress, installer; Resolve 21.1 test.
- **2026-12-19 — PRD:** Design-ready scope for M1 UX/UI pass.
- **2026-12-19 — v0.3 design direction:** three-tab wizard with a vertical rail
  on the left; Step 1 folder → thumbnails → clip selection; Step 2 mirrors MLV
  App's Profile Preset list, with other MLV App settings at defaults and an
  Advanced accordion for power users (RAW Correction, including Chroma Smooth
  and Dual ISO); Step 3 save folder → import; automatic sensor-readout stretch
  plus a separate lens-squeeze override.
