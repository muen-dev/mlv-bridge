# MLV Bridge wizard prototype

Open `wizard-prototype.html` in a browser. It is a self-contained, offline
interactive design mock for the v0.3 three-tab wizard.

Useful starting URLs (served from this folder):

- `wizard-prototype.html` — Step 1, clips and thumbnails
- `wizard-prototype.html?step=2` — Step 2, MLV App Profile Preset
- `wizard-prototype.html?step=2&advanced=1` — Advanced / RAW Correction open
- `wizard-prototype.html?step=3` — Step 3, save & import + auto-aspect

What is interactive:

- left vertical tab rail, Back / Next, gated steps
- clip selection, Select all / Clear
- all MLV App Profile Preset rows, with target descriptions
- Advanced accordion: raw correction, Chroma Smooth, Dual ISO, more RAW tools,
  recipe, Reset Advanced, changed indicator
- lens-adapter override on Step 3
- mock Convert & Import → progress → completion screens

The four thumbnail tiles use frames from the converted M19 footage as sample
content (two extra sample tiles were added to show a fuller grid). The
conversion at the end is simulated. Nothing is uploaded and Resolve is not
touched by this prototype.

`live-preview/` is the working wizard renderer copied under a mock Electron
bridge. It uses the real M19 thumbnail metadata from the new MLV App
`--thumbnail` path and stubs folder/convert dialogs, so the actual panel UI can
be reviewed in a browser before the Resolve install is replaced.
