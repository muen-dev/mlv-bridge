"use strict";

(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (value) =>
    String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[ch]);

  const CHECK_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  const CANCEL_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';

  const PRESETS = [
    { name: "Select Preset…", placeholder: true, space: "", copy: "Choose a Profile Preset to set the color target." },
    { name: "Standard", space: "MLV App display profile", copy: "MLV App’s standard display look. Not a log or footage-matching target." },
    { name: "Tonemapped", space: "MLV App display profile", copy: "Soft highlight roll-off for direct viewing. Not a log or footage-matching target." },
    { name: "Film", space: "MLV App display profile", copy: "A filmic display profile for direct viewing. Not a log or footage-matching target." },
    { name: "Alexa Log-C", space: "ARRI Wide Gamut 3 / LogC3", copy: "Matches an ARRI Color Space timeline in Resolve. Use it when the MLV clips need to sit beside ARRI log footage." },
    { name: "Cineon Log", space: "Alexa Wide Gamut / Cineon", copy: "A Cineon-style log target. Pair it with a matching timeline transform in Resolve." },
    { name: "Sony S-Log3", space: "S-Gamut3.Cine / S-Log3", copy: "Matches a Sony S-Log3 workflow in Resolve when the timeline is set to the same color space." },
    { name: "Linear", space: "Linear · Rec.709 primaries", copy: "Scene-linear output with no display curve. A specialist starting point." },
    { name: "sRGB", space: "sRGB", copy: "A display-referred sRGB target. For direct viewing, not log matching." },
    { name: "Rec. 709", space: "Rec.709", copy: "A display-referred Rec.709 target. For direct viewing, not log matching." },
    { name: "Davinci WG/Intermediate", space: "DaVinci Wide Gamut / Intermediate", copy: "Matches Resolve’s Color Managed working space. Useful when DaVinci Wide Gamut is the hub for all your cameras." },
    { name: "Fuji F-Log", space: "Rec.2020 / F-Log", copy: "Matches a Fuji F-Log timeline in Resolve." },
    { name: "Canon Log", space: "Canon Cinema Gamut / Canon Log", copy: "Matches a Canon Log workflow in Resolve." },
    { name: "Panasonic V-Log", space: "V-Gamut / V-Log", copy: "Matches a Panasonic V-Log timeline in Resolve." },
  ];

  const state = {
    step: 1,
    view: "form",
    clips: [],
    selected: new Set(),
    folder: "",
    manual: false,
    scanning: false,
    presetName: "Alexa Log-C",
    rawMode: false,
    bakeStretch: false,
    outputDir: "",
    receipt: "",
    converter: "",
    advancedOpen: false,
    moreRawOpen: false,
    rawCorrection: true,
    chroma: "off",
    dualIso: false,
    focusDots: "Off",
    badPixels: "Off",
    darkFrame: "Off",
    lens: "1",
    progress: 0,
    progressItems: [],
    progressIndex: 0,
    converting: false,
    cancelRequested: false,
    previewBusy: false,
    previewToken: 0,
    doneSummary: null,
    lastErrors: [],
    platform: "",
  };

  let toastTimer = null;
  function toast(text) {
    const node = $("toast");
    node.textContent = text;
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { node.hidden = true; }, 2800);
  }

  function validClips() {
    return state.clips.filter((clip) => clip && !clip.error);
  }

  function selectedClips() {
    return state.clips.filter((clip) => state.selected.has(clip.path) && !clip.error);
  }

  function presetFor(name) {
    return PRESETS.find((preset) => preset.name === name) || null;
  }

  function currentPreset() {
    return presetFor(state.presetName) || PRESETS[4];
  }

  function formatDuration(clip) {
    if (!clip || !clip.fps || !clip.frames) return "duration unknown";
    return `${(clip.frames / clip.fps).toFixed(1)} s`;
  }

  function factorText(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "";
    return String(Number(n.toFixed(2)));
  }

  function readoutText(clip) {
    if (!clip) return "—";
    if (Number(clip.stretchX) > 1.01) return "1×3";
    if (Number(clip.stretchY) > 1.01) return `${factorText(clip.ratio)}×`;
    if (Number(clip.ratio) > 0) return `${factorText(clip.ratio)}×`;
    return "—";
  }

  function stretchText(clip) {
    if (!clip) return "—";
    if (Number(clip.stretchX) > 1.01) return `${factorText(clip.stretchX)}× width`;
    if (Number(clip.stretchY) > 1.01) return `${factorText(clip.stretchY)}× height`;
    return "None";
  }

  function bakeSelectionInfo() {
    const clips = selectedClips();
    const lens = Number(state.lens) || 1;
    if (!clips.length) return { eligible: false, anyStretch: false, reason: "Choose clips first." };
    let anyStretch = false;
    for (const clip of clips) {
      let factor = Number(clip.stretchX) || 1;
      const sy = Number(clip.stretchY) || 1;
      if (sy > 1.01) {
        return {
          eligible: false,
          anyStretch,
          reason: "Bake unavailable — this readout needs vertical stretch; the baker supports horizontal stretch only.",
        };
      }
      // Thumbnail metadata is normalized to stretchX=3, stretchY=1 for 1×3.
      // Also tolerate a raw 0.3333 ratio from an older cache entry.
      if (sy > 0.001 && sy < 0.99) factor *= Math.round(1 / sy);
      factor *= lens;
      const rounded = Math.round(factor);
      if (rounded < 1 || Math.abs(factor - rounded) > 0.01) {
        return {
          eligible: false,
          anyStretch,
          reason: `Bake unavailable — integer horizontal factor only; this selection with ${factorText(lens)}× lens gives ${factorText(factor)}×.`,
        };
      }
      if (rounded > 1) anyStretch = true;
    }
    return {
      eligible: true,
      anyStretch,
      reason: anyStretch
        ? "Square-pixel DNG · no Clip Attributes step"
        : "These clips already have square-pixel readout; nothing to bake.",
    };
  }

  function ratioBadge(clip) {
    if (!clip || clip.error) return "No preview";
    if (Number(clip.stretchX) > 1.01) return `1×3 → ${factorText(clip.stretchX)}×`;
    if (Number(clip.stretchY) > 1.01) return `auto → ${factorText(clip.stretchY)}×`;
    return "1×1 → none";
  }

  function folderLabel() {
    if (!state.folder) return "";
    const normalized = String(state.folder).replace(/\\/g, "/");
    const parts = normalized.split("/").filter(Boolean);
    if (normalized.startsWith("/Volumes/") && parts.length >= 2) return parts[1];
    if (/^[A-Za-z]:\//.test(normalized)) return normalized.slice(0, 2);
    return parts[parts.length - 1] || state.folder;
  }

  function dirname(filePath) {
    const value = String(filePath);
    const at = Math.max(value.lastIndexOf("/"), value.lastIndexOf("\\"));
    return at > 0 ? value.slice(0, at) : value;
  }

  // ---------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------

  function renderClipGrid() {
    const grid = $("clipGrid");
    if (state.clips.length === 0) {
      grid.innerHTML = "";
      return;
    }
    grid.innerHTML = state.clips.map((clip, index) => {
      const valid = !clip.error;
      const selected = valid && state.selected.has(clip.path);
      const thumb = valid
        ? `<img class="clip-thumb" src="${clip.thumbnail}" alt="" draggable="false">`
        : `<div class="clip-thumb clip-thumb-error">No preview</div>`;
      const meta = valid
        ? `${clip.frames} frames · ${formatDuration(clip)}`
        : "Preview unavailable";
      return `
        <label class="clip-tile ${selected ? "is-selected" : ""} ${valid ? "" : "is-error"}" data-clip-index="${index}" title="${valid ? "" : esc(clip.error)}">
          <input type="checkbox" data-clip-input="${index}" ${selected ? "checked" : ""} ${valid ? "" : "disabled"} aria-label="Select ${esc(clip.name)}" style="position:absolute;opacity:0;pointer-events:none">
          <span class="clip-check" aria-hidden="true">${CHECK_SVG}</span>
          <span class="clip-ratio">${esc(valid ? ratioBadge(clip) : "Preview failed")}</span>
          ${thumb}
          <span class="clip-info" style="display:block">
            <span class="clip-name" style="display:block">${esc(clip.name)}</span>
            <span class="clip-meta" style="display:block">${esc(meta)}</span>
          </span>
        </label>`;
    }).join("");
  }

  function renderSource() {
    const valid = validClips();
    const failed = state.clips.length - valid.length;
    const count = state.clips.length;

    $("folderPath").textContent = state.folder || "No folder chosen yet";
    $("folderPath").title = state.folder || "";
    $("sourceLabel").textContent = state.manual ? "Selected files" : "Card folder";
    $("changeFolder").textContent = state.folder ? "Change folder…" : "Choose folder…";
    $("changeFolder").disabled = state.scanning;
    $("chooseFiles").disabled = state.scanning;

    let meta;
    if (state.scanning) {
      meta = "Scanning for MLV clips and making thumbnails…";
    } else if (!state.folder && count === 0) {
      meta = "Choose a card folder or individual .MLV files";
    } else if (count === 0) {
      meta = "No MLV clips found here";
    } else if (state.manual) {
      meta = `${count} clip${count === 1 ? "" : "s"} chosen manually${failed ? ` · ${failed} preview error${failed === 1 ? "" : "s"}` : ""}`;
    } else {
      meta = `${folderLabel() || "Folder"} · ${count} MLV clip${count === 1 ? "" : "s"} found${failed ? ` · ${failed} preview error${failed === 1 ? "" : "s"}` : ""}`;
    }
    if (state.previewBusy) meta += " · updating previews…";
    $("sourceMeta").textContent = meta;
  }

  function renderClipCounts() {
    const valid = validClips().length;
    $("clipSelectionSummary").textContent = `${state.selected.size} of ${valid} selected`;

    let emptyMessage = "";
    if (!state.scanning) {
      if (state.clips.length === 0 && state.folder) emptyMessage = "No .MLV clips were found in that folder. Choose another folder or pick individual files.";
      else if (state.clips.length === 0) emptyMessage = "No folder chosen yet. Choose a folder on your card to see its clips as thumbnails.";
      else if (validClips().length === 0) emptyMessage = "MLV clips were found, but no thumbnails could be generated. Check MLV App and try again.";
      else if (state.selected.size === 0) emptyMessage = "No clips selected. Pick at least one clip to continue.";
    }
    $("emptySelection").textContent = emptyMessage;
    $("emptySelection").hidden = !emptyMessage;

    const note = $("readoutNote");
    const chosen = selectedClips();
    if (chosen.length === 0) {
      note.parentElement.style.display = "none";
    } else {
      note.parentElement.style.display = "";
      const first = chosen[0];
      const allSame = chosen.every(
        (clip) => clip.stretchX === first.stretchX && clip.stretchY === first.stretchY
      );
      note.innerHTML = allSame
        ? `<strong>Auto aspect</strong> · ${esc(readoutText(first))} readout → ${esc(stretchText(first))} stretch. Detected per clip from MLV metadata; lens adapter can be added on step 3.`
        : `<strong>Auto aspect</strong> · Detected per clip from MLV metadata. The summary on step 3 shows the first clip.`;
    }
  }

  function renderPresetList() {
    const list = $("presetList");
    const rawRow = `
      <button class="preset-row preset-row-raw ${state.rawMode ? "is-selected" : ""}" type="button" role="option" aria-selected="${state.rawMode}" data-raw-option="true">
        <span class="raw-label"><span class="raw-chip">RAW</span>No preset — raw CinemaDNG</span>
        <svg class="row-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>
      </button>
      <div class="preset-rule"></div>`;
    list.innerHTML = rawRow + PRESETS.filter((preset) => !preset.placeholder).map((preset) => {
      const selected = !state.rawMode && preset.name === state.presetName;
      return `
        <button class="preset-row ${selected ? "is-selected" : ""} ${preset.placeholder ? "is-placeholder" : ""}" type="button" role="option" aria-selected="${selected}" data-preset="${esc(preset.name)}">
          <span>${esc(preset.name)}</span>
          <svg class="row-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>
        </button>`;
    }).join("");
  }

  function renderPresetDetails() {
    const preset = currentPreset();
    const target = state.rawMode
      ? {
          name: "Raw CinemaDNG",
          space: "No Profile Preset",
          copy: state.bakeStretch
            ? "MLV App writes square-pixel CinemaDNGs with the readout stretch baked into the pixels. Resolve sees 4128×2322, PAR Square — no Clip Attributes step. Color interpretation stays in Resolve."
            : "MLV App writes the sensor frames as numbered CinemaDNG sequences. Resolve ignores the DNG pixel-aspect tag, so 1×3 clips need Clip Attributes → PAR 3.0 — or enable Bake stretch below.",
        }
      : preset;
    $("targetTitle").textContent = state.rawMode
      ? target.name
      : preset.placeholder ? "No preset yet" : preset.name;
    $("targetSpace").textContent = target.space;
    $("targetCopy").textContent = target.copy;
    $("railPresetCaption").textContent = state.rawMode
      ? state.bakeStretch ? "Raw · baked" : "Raw CinemaDNG"
      : preset.placeholder ? "Choose a preset" : preset.name;
    $("step3Preset").textContent = state.rawMode
      ? state.bakeStretch ? "Raw CinemaDNG · baked" : "Raw CinemaDNG"
      : preset.placeholder ? "No preset" : preset.name;
    $("step3PresetSpace").textContent = state.rawMode
      ? state.bakeStretch ? "Square-pixel 14-bit RGGB" : "No profile — raw sensor frames"
      : preset.space;
    $("profileSummaryKey").textContent = state.rawMode ? "Output" : "Profile Preset";
    $("targetNote").textContent = state.rawMode
      ? "Raw path: no Profile Preset is baked. Interpret the DNGs in Resolve Color Management."
      : "This is a color-space transform for matching footage, not a creative look.";
    document.querySelector(".default-note").textContent = state.rawMode
      ? state.bakeStretch
        ? "Raw path · baked stretch: square-pixel DNGs are larger and slightly softer; color interpretation is left to Resolve."
        : "Raw path: MLV App writes numbered CinemaDNGs; color interpretation is left to Resolve."
      : "No advanced changes? MLV App runs with only this Profile Preset and its defaults for everything else.";
  }

  function renderBakeOption() {
    const box = $("bakeBox");
    box.hidden = !state.rawMode;
    if (!state.rawMode) return;
    const info = bakeSelectionInfo();
    const checkbox = $("bakeStretchCheckbox");
    checkbox.checked = Boolean(state.bakeStretch);
    checkbox.disabled = !info.eligible || !info.anyStretch;
    box.classList.toggle("is-disabled", checkbox.disabled);
    $("bakeEligibility").textContent = info.reason;
    const clips = selectedClips();
    const first = clips[0];
    if (!first) {
      $("bakeDims").textContent = "4K-class raster";
      return;
    }
    const lens = Number(state.lens) || 1;
    const allSame = clips.every((clip) =>
      clip.width === first.width && clip.height === first.height &&
      clip.stretchX === first.stretchX && clip.stretchY === first.stretchY
    );
    const outW = Math.round(first.width * first.stretchX * lens);
    const outH = Math.round(first.height * first.stretchY);
    $("bakeDims").textContent = allSame ? `${outW.toLocaleString()} × ${outH.toLocaleString()}` : "Per-clip raster";
  }

  function advancedChanged() {
    return !state.rawCorrection || state.chroma !== "off" || state.dualIso ||
      state.focusDots !== "Off" || state.badPixels !== "Off" || state.darkFrame !== "Off" ||
      Boolean(state.receipt);
  }

  function advancedSummary() {
    const bits = [];
    if (!state.rawCorrection) bits.push("RAW Correction off");
    if (state.chroma !== "off") bits.push(`Chroma Smooth ${state.chroma.replace("x", "×")}`);
    if (state.dualIso) bits.push("Dual ISO");
    if (state.focusDots !== "Off") bits.push("Focus Dots");
    if (state.badPixels !== "Off") bits.push("Bad Pixels");
    if (state.darkFrame !== "Off") bits.push("Dark Frame");
    if (state.receipt) bits.push("Recipe");
    return bits;
  }

  function renderAdvanced() {
    const changed = advancedChanged();
    const summaries = advancedSummary();
    $("advancedToggle").setAttribute("aria-expanded", String(state.advancedOpen));
    $("advancedPanel").hidden = !state.advancedOpen;
    $("advancedBadge").hidden = !changed;
    $("advancedHint").textContent = changed ? summaries.join(" · ") : "RAW Correction, recipe, converter";
    $("advancedHint").style.color = changed ? "#9cc1ff" : "";
    $("advancedSummarySmall").textContent = changed ? summaries.join(" · ") : "No changes";
    $("advancedSummarySmall").style.color = changed ? "var(--accent)" : "";
    $("rawCorrectionEnabled").checked = state.rawCorrection;
    $("dualIsoSwitch").setAttribute("aria-checked", String(state.dualIso));
    $("chromaGroup").querySelectorAll("button").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.chroma === state.chroma);
    });
    $("moreRawToggle").setAttribute("aria-expanded", String(state.moreRawOpen));
    $("moreRawPanel").hidden = !state.moreRawOpen;
    $("focusDotsSelect").value = state.focusDots;
    $("badPixelsSelect").value = state.badPixels;
    $("darkFrameSelect").value = state.darkFrame;
    $("recipeName").textContent = state.receipt ? state.receipt.split(/[\\/]/).pop() : "None — MLV App defaults";
    $("converterLine").textContent = state.converter ? "Converter: MLV App · connected" : "Converter: MLV App not found";
  }

  function estimateSizeText(clips) {
    if (clips.length === 0) return "Choose clips to confirm the output.";
    if (state.rawMode) {
      if (state.bakeStretch) {
        return "Baked CinemaDNG sequences stay here — square pixels, about 3× larger and slightly softer. Audio is kept beside the DNGs.";
      }
      return "Raw CinemaDNG sequences stay here — Resolve imports each clip folder. Audio is kept beside the DNGs.";
    }
    return "Processed ProRes 4444 files stay here — Resolve imports them. Audio is included when present.";
  }

  function renderStepThree() {
    renderBakeOption();
    const clips = selectedClips();
    const first = clips[0];
    if (!first) {
      $("step3ClipCount").textContent = "No clips";
      $("step3FrameCount").textContent = "";
      $("aspectFlow").innerHTML = `
        <div class="aspect-step"><small>Readout</small><strong>—</strong></div>
        <span class="aspect-arrow" aria-hidden="true">→</span>
        <div class="aspect-step"><small>Stretch</small><strong>—</strong></div>
        <span class="aspect-arrow" aria-hidden="true">→</span>
        <div class="aspect-step"><small>In Resolve</small><strong>—</strong></div>`;
      $("aspectHelp").textContent = "Select clips first";
    } else {
      const frames = clips.reduce((sum, clip) => sum + clip.frames, 0);
      $("step3ClipCount").textContent = `${clips.length} clip${clips.length === 1 ? "" : "s"}`;
      $("step3FrameCount").textContent = `${frames} frames`;
      const allSame = clips.every(
        (clip) => clip.stretchX === first.stretchX && clip.stretchY === first.stretchY
      );
      if (allSame) {
        const lens = Number(state.lens) || 1;
        const outW = Math.round(first.width * first.stretchX * lens);
        const outH = Math.round(first.height * first.stretchY);
        $("aspectFlow").innerHTML = `
          <div class="aspect-step"><small>Readout</small><strong>${esc(readoutText(first))}</strong></div>
          <span class="aspect-arrow" aria-hidden="true">→</span>
          <div class="aspect-step"><small>Stretch</small><strong>${esc(stretchText(first))}</strong></div>
          <span class="aspect-arrow" aria-hidden="true">→</span>
          <div class="aspect-step"><small>In Resolve</small><strong>${outW.toLocaleString()} × ${outH.toLocaleString()}</strong></div>`;
        $("aspectHelp").textContent = lens === 1
          ? "Detected from MLV readout"
          : `Auto readout + ${factorText(lens)}× lens`;
      } else {
        $("aspectFlow").innerHTML = `
          <div class="aspect-step"><small>Readout</small><strong>Mixed</strong></div>
          <span class="aspect-arrow" aria-hidden="true">→</span>
          <div class="aspect-step"><small>Stretch</small><strong>Auto per clip</strong></div>
          <span class="aspect-arrow" aria-hidden="true">→</span>
          <div class="aspect-step"><small>In Resolve</small><strong>Per clip</strong></div>`;
        $("aspectHelp").textContent = "Auto per clip";
      }
    }
    if (first && state.rawMode && state.bakeStretch) {
      const bakeInfo = bakeSelectionInfo();
      if (bakeInfo.eligible && bakeInfo.anyStretch) {
        $("aspectHelp").textContent += " · baked into DNG pixels";
      } else if (!bakeInfo.eligible) {
        $("aspectHelp").textContent = "Bake unavailable — change selection/lens or turn Bake off";
      }
    }
    $("outputPath").textContent = state.outputDir || "No save folder chosen";
    $("outputPath").title = state.outputDir || "";
    $("saveHint").textContent = estimateSizeText(clips);
    $("audioSummary").textContent = state.rawMode
      ? "Keep .wav beside the DNGs"
      : "Audio included in the .mov when present";
  }

  function renderRail() {
    const preset = currentPreset();
    const needsPreset = !state.rawMode && preset.placeholder;
    const activeStep = state.view === "form" ? state.step : 3;
    const inFlow = state.view !== "form";
    document.querySelectorAll(".step-tab").forEach((tab) => {
      const step = Number(tab.dataset.step);
      tab.classList.toggle("is-active", step === activeStep);
      tab.classList.toggle("is-complete", step < activeStep);
      tab.setAttribute("aria-selected", String(step === activeStep));
      tab.disabled = inFlow ||
        (step > 1 && state.selected.size === 0) ||
        (step === 3 && needsPreset);
    });

    const total = validClips().length;
    const summary = state.doneSummary || {};
    const doneCancelled = state.view === "done" && Boolean(summary.cancelled);
    const resultImported = Number.isInteger(summary.importedCount)
      ? summary.importedCount
      : selectedClips().length;
    const resultTotal = Number.isInteger(summary.total) ? summary.total : total;
    $("railClipsCaption").textContent = state.view === "done"
      ? doneCancelled ? `${resultImported} of ${resultTotal} imported` : "Imported"
      : state.scanning
        ? "Scanning…"
        : `${state.selected.size} of ${total} selected`;
    $("railPresetCaption").textContent = state.rawMode
      ? state.bakeStretch ? "Raw · baked" : "Raw CinemaDNG"
      : preset.placeholder ? "Choose a preset" : preset.name;
    $("railSaveCaption").textContent = state.view === "done"
      ? doneCancelled
        ? resultImported
          ? `${resultImported} of ${resultTotal} imported`
          : "No clips imported"
        : `${resultImported} clip${resultImported === 1 ? "" : "s"} in bin`
      : state.view === "progress"
        ? state.cancelRequested ? "Cancelling…" : "Converting…"
        : state.selected.size
          ? `${state.selected.size} clip${state.selected.size === 1 ? "" : "s"} ready`
          : "Choose clips first";

    if (!state.converter) {
      $("railStatusTitle").textContent = "MLV App not found";
      $("railStatusSub").textContent = "Locate it in Advanced";
      document.querySelector(".status-dot").style.background = "var(--bad)";
    } else if (state.view === "progress") {
      $("railStatusTitle").textContent = state.cancelRequested ? "Stopping MLV App" : "MLV App working";
      $("railStatusSub").textContent = state.cancelRequested
        ? "Stopping the current clip…"
        : state.rawMode
          ? state.bakeStretch ? "Writing baked CinemaDNG" : "Writing CinemaDNG"
          : "Rendering with MLV App";
      document.querySelector(".status-dot").style.background = "";
    } else if (state.view === "done") {
      $("railStatusTitle").textContent = doneCancelled ? "Conversion cancelled" : "Import complete";
      $("railStatusSub").textContent = doneCancelled
        ? `${resultImported} of ${resultTotal} clip${resultTotal === 1 ? "" : "s"} imported`
        : `${resultImported} clip${resultImported === 1 ? "" : "s"} in Media Pool`;
      document.querySelector(".status-dot").style.background = "";
    } else {
      $("railStatusTitle").textContent = "MLV App ready";
      $("railStatusSub").textContent = state.platform === "win32" ? "Connected on this PC" : "Connected on this Mac";
      document.querySelector(".status-dot").style.background = "";
    }
  }

  function renderView() {
    const form = state.view === "form";
    ["page1", "page2", "page3"].forEach((id, index) => {
      const page = $(id);
      const active = form && state.step === index + 1;
      page.classList.toggle("is-active", active);
      page.hidden = !active;
    });
    $("progressView").classList.toggle("is-active", state.view === "progress");
    $("progressView").hidden = state.view !== "progress";
    $("doneView").classList.toggle("is-active", state.view === "done");
    $("doneView").hidden = state.view !== "done";
    $("wizardFooter").hidden = !form;
    if (!form) return;

    const back = $("backButton");
    const next = $("nextButton");
    back.style.visibility = state.step === 1 ? "hidden" : "visible";
    back.disabled = state.step === 1;
    if (state.step === 1) {
      next.textContent = "Next: MLV App preset";
      next.disabled = state.selected.size === 0 || state.scanning;
    } else if (state.step === 2) {
      next.textContent = "Next: Save & import";
      next.disabled = !state.rawMode && currentPreset().placeholder;
    } else {
      next.innerHTML = 'Convert &amp; Import <span aria-hidden="true">→</span>';
      next.disabled = state.selected.size === 0 ||
        (!state.rawMode && currentPreset().placeholder) ||
        (state.rawMode && state.bakeStretch && !bakeSelectionInfo().eligible) ||
        state.converting;
    }
    $("footerNote").textContent = state.step === 1
      ? "Your card is read-only. Files are written only to the save folder."
      : state.step === 2
        ? state.rawMode
          ? state.bakeStretch
            ? "Raw CinemaDNG · optional 3× stretch baked into the DNG pixels. Larger files, slightly softer."
            : "Raw CinemaDNG — no Profile Preset is applied. Resolve 1×3 needs PAR 3.0, or enable Bake stretch."
          : "Everything except the chosen Profile Preset remains at MLV App defaults."
        : "Runs locally. No files are uploaded; Resolve imports into the current bin.";
  }

  function renderProgress() {
    const items = state.progressItems;
    const current = items.find((item) => item.status === "working") || items.find((item) => item.status === "done") || items[0];
    if (current) {
      $("progressClip").textContent = current.name;
      $("progressSub").textContent = current.totalFrames
        ? `Clip ${current.index} of ${items.length} · ${current.framesDone} / ${current.totalFrames} frames`
        : `Clip ${current.index} of ${items.length} · ${current.framesDone} frames written`;
    }
    $("progressPct").textContent = `${Math.round(state.progress)}%`;
    $("progressFill").style.width = `${Math.min(100, state.progress)}%`;
    $("progressList").innerHTML = items.map((item) => {
      const suffix = item.status === "done"
        ? " · imported"
        : item.status === "working"
          ? state.cancelRequested ? " · stopping…" : " · converting"
          : item.status === "error"
            ? " · failed"
            : item.status === "cancelled"
              ? " · cancelled"
            : "";
      const style = item.status === "error" ? ' style="color:var(--bad)"' : "";
      return `<div class="progress-item ${item.status === "done" ? "is-done" : item.status === "working" ? "is-working" : ""}"${style}><span class="progress-dot"></span><span>${esc(item.name)}${suffix}</span></div>`;
    }).join("");
    const cancelButton = $("cancelConversion");
    cancelButton.hidden = !state.converting;
    cancelButton.disabled = state.cancelRequested;
    cancelButton.textContent = state.cancelRequested ? "Cancelling…" : "Cancel conversion";
    $("cancelHint").textContent = state.cancelRequested
      ? "Stopping MLV App and cleaning up the interrupted clip…"
      : "Stops the current clip; completed imports are kept.";
  }

  function renderAll() {
    renderSource();
    renderClipGrid();
    renderClipCounts();
    renderPresetList();
    renderPresetDetails();
    renderAdvanced();
    renderStepThree();
    renderRail();
    renderView();
    if (state.view === "progress") renderProgress();
  }

  // ---------------------------------------------------------------------
  // Navigation and state changes
  // ---------------------------------------------------------------------

  function goStep(step) {
    if (state.view !== "form") return;
    if (step > 1 && state.selected.size === 0) return;
    if (step > 2 && !state.rawMode && currentPreset().placeholder) return;
    state.step = Math.max(1, Math.min(3, step));
    $("contentScroll").scrollTop = 0;
    renderAll();
  }

  function resetToClipChoice() {
    state.step = 1;
    state.view = "form";
    state.progress = 0;
    state.converting = false;
    state.cancelRequested = false;
    $("contentScroll").scrollTop = 0;
    renderAll();
  }

  function replaceClips(result, manual) {
    const clips = Array.isArray(result && result.clips) ? result.clips : [];
    state.clips = clips;
    state.folder = (result && result.folder) || (clips[0] ? dirname(clips[0].path) : "");
    state.manual = Boolean(manual);
    state.selected = new Set(clips.filter((clip) => !clip.error).map((clip) => clip.path));
    state.scanning = false;
    state.previewBusy = false;
    state.step = 1;
    state.view = "form";
    state.progress = 0;
    state.cancelRequested = false;
    renderAll();
  }

  async function chooseFolder() {
    if (state.scanning) return;
    state.scanning = true;
    renderAll();
    try {
      const result = await window.mlvBridge.chooseFolder();
      if (!result || (!result.folder && (!result.clips || result.clips.length === 0))) {
        state.scanning = false;
        renderAll();
        return;
      }
      replaceClips(result, false);
      if (result.clips && result.clips.length === 0) {
        toast("No .MLV clips were found in that folder.");
      }
    } catch (error) {
      state.scanning = false;
      renderAll();
      toast(error && error.message ? error.message : String(error));
    }
  }

  async function chooseFiles() {
    if (state.scanning) return;
    state.scanning = true;
    renderAll();
    try {
      const result = await window.mlvBridge.chooseClipFiles();
      if (!result || !result.clips || result.clips.length === 0) {
        state.scanning = false;
        renderAll();
        return;
      }
      replaceClips(result, true);
    } catch (error) {
      state.scanning = false;
      renderAll();
      toast(error && error.message ? error.message : String(error));
    }
  }

  async function autoLoadCardClips(filePaths, presetName) {
    if (!Array.isArray(filePaths) || filePaths.length === 0) return;
    state.scanning = true;
    state.folder = dirname(filePaths[0]);
    state.manual = false;
    renderAll();
    try {
      const result = await window.mlvBridge.describeFiles(filePaths, presetName);
      replaceClips({ folder: state.folder, clips: result.clips || [] }, false);
    } catch (error) {
      state.scanning = false;
      renderAll();
      toast(error && error.message ? error.message : String(error));
    }
  }

  async function refreshPreviewsForPreset() {
    const valid = validClips();
    if (valid.length === 0) {
      renderRail();
      renderView();
      return;
    }
    const token = ++state.previewToken;
    const presetName = state.presetName;
    state.previewBusy = true;
    renderSource();
    try {
      const result = await window.mlvBridge.describeFiles(valid.map((clip) => clip.path), presetName);
      if (token !== state.previewToken || presetName !== state.presetName) return;
      const byPath = new Map((result.clips || []).map((clip) => [clip.path, clip]));
      const oldPaths = new Set(state.selected);
      state.clips = state.clips.map((clip) => byPath.get(clip.path) || clip);
      state.selected = new Set(
        state.clips.filter((clip) => !clip.error && oldPaths.has(clip.path)).map((clip) => clip.path)
      );
      state.previewBusy = false;
      renderClipGrid();
      renderClipCounts();
      renderSource();
      renderStepThree();
      renderRail();
    } catch (error) {
      if (token !== state.previewToken) return;
      state.previewBusy = false;
      renderSource();
      toast(error && error.message ? error.message : String(error));
    }
  }

  function selectPreset(name) {
    if (!presetFor(name) || presetFor(name).placeholder) {
      toast("Pick a Profile Preset to set the color target.");
      return;
    }
    const wasRaw = state.rawMode;
    state.rawMode = false;
    if (!wasRaw && state.presetName === name) return;
    state.presetName = name;
    renderPresetList();
    renderPresetDetails();
    renderStepThree();
    renderRail();
    renderView();
    refreshPreviewsForPreset();
  }

  function selectRaw() {
    if (state.rawMode) return;
    state.rawMode = true;
    renderPresetList();
    renderPresetDetails();
    renderStepThree();
    renderRail();
    renderView();
  }

  // ---------------------------------------------------------------------
  // Conversion
  // ---------------------------------------------------------------------

  function estimateProgressForCurrent() {
    const current = state.progressItems.find((item) => item.status === "working");
    if (!current) return state.progress;
    const total = state.progressItems.length;
    const fraction = current.totalFrames
      ? Math.min(1, current.framesDone / current.totalFrames)
      : 0;
    return Math.min(99, ((current.index - 1 + fraction) / total) * 100);
  }

  function handleProgress(payload) {
    if (!payload || !payload.type) return;
    if (state.view !== "progress") return;

    if (payload.type === "clip-start") {
      const item = state.progressItems[payload.index - 1];
      if (item) {
        if (item.status !== "done" && item.status !== "error") item.status = "working";
      }
      state.progress = estimateProgressForCurrent();
      renderProgress();
      return;
    }
    if (payload.type === "clip-progress") {
      const item = state.progressItems[payload.index - 1];
      if (item) {
        item.framesDone = payload.framesDone || 0;
        item.totalFrames = payload.totalFrames || item.totalFrames;
        if (item.status !== "done") item.status = "working";
      }
      state.progress = estimateProgressForCurrent();
      renderProgress();
      return;
    }
    if (payload.type === "clip-done") {
      const item = state.progressItems[payload.index - 1];
      if (item) {
        item.status = "done";
        item.framesDone = payload.frames || item.framesDone;
        item.totalFrames = payload.frames || item.totalFrames;
      }
      state.progress = Math.min(99, (payload.index / state.progressItems.length) * 100);
      renderProgress();
      return;
    }
    if (payload.type === "clip-error") {
      const item = state.progressItems[payload.index - 1];
      if (item) item.status = "error";
      state.lastErrors.push(`${payload.name}: ${payload.error}`);
      state.progress = Math.min(99, (payload.index / state.progressItems.length) * 100);
      renderProgress();
      return;
    }
    if (payload.type === "clip-cancelled") {
      const item = state.progressItems[payload.index - 1];
      if (item) item.status = "cancelled";
      renderProgress();
      return;
    }
    if (payload.type === "done") {
      state.progress = 100;
      renderProgress();
    }
  }

  function showDone(result) {
    const cancelled = Boolean(result.cancelled);
    const entries = Array.isArray(result.results) ? result.results : [];
    const imported = entries.filter((entry) => entry.imported);
    const failed = entries.filter((entry) => !entry.imported && !entry.cancelled);
    state.doneSummary = result;
    state.lastErrors = result.errors || [];
    state.view = "done";
    state.converting = false;
    state.cancelRequested = false;
    if (cancelled) {
      state.progressItems.forEach((item) => {
        if (item.status !== "done" && item.status !== "error") item.status = "cancelled";
      });
    }
    $("doneView").classList.toggle("is-cancelled", cancelled);
    $("doneEyebrow").textContent = cancelled ? "CONVERSION CANCELLED" : "IMPORT COMPLETE";
    $("doneHeading").textContent = cancelled ? "Conversion cancelled" : "Clips are in the bin";
    $("doneLede").textContent = cancelled
      ? imported.length
        ? "MLV App was stopped. Completed clips are already in your bin; the interrupted clip's partial output was removed."
        : "MLV App was stopped before a clip completed. The partial output from the interrupted clip was removed."
      : "The clips are imported into the current Media Pool bin. MLV App and Resolve did the hand-off without leaving the edit.";
    $("doneMark").innerHTML = cancelled ? CANCEL_SVG : CHECK_SVG;
    $("doneTitle").textContent = cancelled
      ? `${imported.length} of ${result.total} clips imported before cancel`
      : failed.length
        ? `${imported.length} of ${result.total} clips imported`
        : `${imported.length} clip${imported.length === 1 ? "" : "s"} imported`;
    $("doneList").innerHTML = entries.map((entry) => {
      if (entry.imported) {
        const clip = state.clips.find((candidate) => candidate.path.endsWith(`${entry.name}.MLV`) || candidate.path.endsWith(entry.name));
        return `<li><strong style="font-weight:590">${esc(entry.name)} <span>· ${entry.frames} frames</span></strong><span>${clip ? esc(formatDuration(clip)) : "imported"}</span></li>`;
      }
      if (entry.cancelled) {
        return `<li><strong style="font-weight:590">${esc(entry.name)}</strong><span>Cancelled</span></li>`;
      }
      return `<li><strong style="font-weight:590">${esc(entry.name)}</strong><span style="color:var(--bad)">${esc(entry.error || "Failed")}</span></li>`;
    }).join("");
    $("doneNext").textContent = cancelled
      ? "Nothing else was imported. Use Convert more to try again; completed clips remain in the bin."
      : "In Resolve, the imported clips now behave like any other media. Drop them on a timeline and start editing.";
    $("goEditPage").disabled = imported.length === 0;
    $("contentScroll").scrollTop = 0;
    renderRail();
    renderView();
  }

  async function startConversion() {
    if (state.converting || state.view !== "form") return;
    const clips = selectedClips();
    if (clips.length === 0) return;
    state.converting = true;
    state.cancelRequested = false;
    state.view = "progress";
    state.step = 3;
    state.progress = 0;
    state.lastErrors = [];
    state.progressItems = clips.map((clip, index) => ({
      name: clip.name,
      frames: clip.frames,
      totalFrames: clip.frames || 0,
      framesDone: 0,
      index: index + 1,
      status: "waiting",
    }));
    $("progressLede").textContent = state.rawMode
      ? state.bakeStretch
        ? "MLV App is writing and baking the CinemaDNG sequence. Resolve imports each clip folder as soon as its frames are complete."
        : "MLV App is writing the CinemaDNG sequence. Resolve imports each clip folder as soon as its frames are complete."
      : "MLV App is rendering through your Profile Preset. Resolve imports each clip as soon as its file is complete.";
    $("contentScroll").scrollTop = 0;
    renderRail();
    renderView();
    renderProgress();
    try {
      const advanced = {};
      if (!state.rawCorrection) advanced.rawCorrection = false;
      if (state.chroma !== "off") advanced.chroma = state.chroma;
      if (state.dualIso) advanced.dualIso = true;
      if (state.focusDots !== "Off") advanced.focusDots = state.focusDots;
      if (state.badPixels !== "Off") advanced.badPixels = state.badPixels;
      if (state.darkFrame !== "Off") advanced.darkFrame = state.darkFrame;
      const result = await window.mlvBridge.convert({
        files: clips.map((clip) => clip.path),
        outputDir: state.outputDir,
        receipt: state.receipt || null,
        exportMode: state.rawMode ? "cdng" : "video",
        preset: state.rawMode ? null : state.presetName,
        lens: state.lens,
        advanced,
        bakeStretch: state.rawMode && state.bakeStretch,
      });
      state.converting = false;
      if (result && result.cancelled) {
        showDone(result);
        return;
      }
      if (!result || result.ok === false || (result.importedCount === 0 && result.errors && result.errors.length)) {
        state.view = "form";
        state.step = 3;
        renderAll();
        toast((result && result.errors && result.errors[0]) || "Conversion failed.");
        return;
      }
      showDone(result);
    } catch (error) {
      state.converting = false;
      state.cancelRequested = false;
      state.view = "form";
      state.step = 3;
      renderAll();
      toast(error && error.message ? error.message : String(error));
    }
  }

  // ---------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------

  document.querySelectorAll(".step-tab").forEach((tab) => {
    tab.addEventListener("click", () => goStep(Number(tab.dataset.step)));
  });
  $("backButton").addEventListener("click", () => goStep(state.step - 1));
  $("nextButton").addEventListener("click", () => {
    if (state.step < 3) goStep(state.step + 1);
    else startConversion();
  });
  $("cancelConversion").addEventListener("click", async () => {
    if (!state.converting || state.cancelRequested) return;
    state.cancelRequested = true;
    renderRail();
    renderProgress();
    try {
      await window.mlvBridge.cancel();
    } catch (error) {
      state.cancelRequested = false;
      renderRail();
      renderProgress();
      toast(error && error.message ? error.message : String(error));
    }
  });

  $("selectAll").addEventListener("click", () => {
    state.selected = new Set(validClips().map((clip) => clip.path));
    renderClipGrid();
    renderClipCounts();
    renderStepThree();
    renderRail();
    renderView();
  });
  $("selectNone").addEventListener("click", () => {
    state.selected.clear();
    renderClipGrid();
    renderClipCounts();
    renderStepThree();
    renderRail();
    renderView();
  });
  $("clipGrid").addEventListener("change", (event) => {
    const input = event.target.closest("input[data-clip-input]");
    if (!input) return;
    const clip = state.clips[Number(input.dataset.clipInput)];
    if (!clip || clip.error) return;
    if (input.checked) state.selected.add(clip.path);
    else state.selected.delete(clip.path);
    renderClipGrid();
    renderClipCounts();
    renderStepThree();
    renderRail();
    renderView();
  });

  $("changeFolder").addEventListener("click", chooseFolder);
  $("chooseFiles").addEventListener("click", chooseFiles);
  $("presetList").addEventListener("click", (event) => {
    const rawButton = event.target.closest("[data-raw-option]");
    if (rawButton) {
      selectRaw();
      return;
    }
    const button = event.target.closest("[data-preset]");
    if (button) selectPreset(button.dataset.preset);
  });

  $("bakeStretchCheckbox").addEventListener("change", (event) => {
    state.bakeStretch = event.target.checked;
    renderPresetDetails();
    renderStepThree();
    renderRail();
    renderView();
  });

  $("advancedToggle").addEventListener("click", () => {
    state.advancedOpen = !state.advancedOpen;
    renderAdvanced();
    if (state.advancedOpen) {
      requestAnimationFrame(() => $("advancedPanel").scrollIntoView({ block: "nearest", behavior: "smooth" }));
    }
  });
  $("rawCorrectionEnabled").addEventListener("change", (event) => {
    state.rawCorrection = event.target.checked;
    renderAdvanced();
  });
  $("chromaGroup").addEventListener("click", (event) => {
    const button = event.target.closest("[data-chroma]");
    if (!button) return;
    state.chroma = button.dataset.chroma;
    renderAdvanced();
  });
  $("dualIsoSwitch").addEventListener("click", () => {
    state.dualIso = !state.dualIso;
    renderAdvanced();
  });
  $("moreRawToggle").addEventListener("click", () => {
    state.moreRawOpen = !state.moreRawOpen;
    renderAdvanced();
  });
  $("focusDotsSelect").addEventListener("change", (event) => { state.focusDots = event.target.value; renderAdvanced(); });
  $("badPixelsSelect").addEventListener("change", (event) => { state.badPixels = event.target.value; renderAdvanced(); });
  $("darkFrameSelect").addEventListener("change", (event) => { state.darkFrame = event.target.value; renderAdvanced(); });
  $("recipeToggle").addEventListener("click", async () => {
    try {
      const chosen = await window.mlvBridge.chooseReceipt(state.receipt || "");
      if (chosen) {
        state.receipt = chosen;
        renderAdvanced();
      }
    } catch (error) {
      toast(error && error.message ? error.message : String(error));
    }
  });
  $("resetAdvanced").addEventListener("click", () => {
    state.rawCorrection = true;
    state.chroma = "off";
    state.dualIso = false;
    state.focusDots = "Off";
    state.badPixels = "Off";
    state.darkFrame = "Off";
    state.receipt = "";
    renderAdvanced();
    toast("Advanced reset to MLV App defaults.");
  });
  $("chooseConverter").addEventListener("click", async () => {
    try {
      const chosen = await window.mlvBridge.chooseConverter();
      if (chosen) {
        state.converter = chosen;
        renderAdvanced();
        renderRail();
      }
    } catch (error) {
      toast(error && error.message ? error.message : String(error));
    }
  });

  $("lensSelect").addEventListener("change", (event) => {
    state.lens = event.target.value;
    renderStepThree();
    renderView();
  });
  $("changeSaveFolder").addEventListener("click", async () => {
    try {
      const chosen = await window.mlvBridge.chooseOutput(state.outputDir);
      if (chosen) {
        state.outputDir = chosen;
        renderStepThree();
      }
    } catch (error) {
      toast(error && error.message ? error.message : String(error));
    }
  });

  $("goEditPage").addEventListener("click", async () => {
    try {
      await window.mlvBridge.openEditPage();
    } catch (error) {
      toast(error && error.message ? error.message : String(error));
    }
  });
  $("convertMore").addEventListener("click", resetToClipChoice);

  window.mlvBridge.onProgress(handleProgress);

  async function initialize() {
    try {
      const initial = await window.mlvBridge.getInitialState();
      state.outputDir = initial.outputDir || "";
      state.receipt = initial.receipt || "";
      state.converter = initial.converter || "";
      state.platform = initial.platform || "";
      if (initial.lens) {
        state.lens = String(initial.lens);
        $("lensSelect").value = state.lens;
      }
      if (initial.advanced && typeof initial.advanced === "object") {
        if (initial.advanced.rawCorrection === false) state.rawCorrection = false;
        if (["2x2", "3x3", "5x5"].includes(initial.advanced.chroma)) state.chroma = initial.advanced.chroma;
        if (initial.advanced.dualIso) state.dualIso = true;
        if (initial.advanced.focusDots) state.focusDots = initial.advanced.focusDots;
        if (initial.advanced.badPixels) state.badPixels = initial.advanced.badPixels;
        if (initial.advanced.darkFrame) state.darkFrame = initial.advanced.darkFrame;
      }
      if (initial.preset && presetFor(initial.preset) && !presetFor(initial.preset).placeholder) {
        state.presetName = initial.preset;
      }
      if (initial.rawMode) state.rawMode = true;
      if (initial.rawMode && initial.bakeStretch) state.bakeStretch = true;
      renderAll();
      if (Array.isArray(initial.clips) && initial.clips.length > 0) {
        await autoLoadCardClips(initial.clips, state.presetName);
      }
    } catch (error) {
      renderAll();
      toast(error && error.message ? error.message : String(error));
    }
  }

  initialize();
})();
