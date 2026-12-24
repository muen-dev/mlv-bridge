"use strict";

const { app, BrowserWindow, dialog, ipcMain, nativeImage } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const crypto = require("crypto");
const { spawn } = require("child_process");

const PLUGIN_ID = "com.muen.mlvbridge";
const PLUGIN_NAME = "MLV Bridge";
app.setName(PLUGIN_NAME);
const DEFAULT_PRESET = "Alexa Log-C";
const PROFILE_NAMES = [
  "Standard",
  "Tonemapped",
  "Film",
  "Alexa Log-C",
  "Cineon Log",
  "Sony S-Log3",
  "Linear",
  "sRGB",
  "Rec. 709",
  "Davinci WG/Intermediate",
  "Fuji F-Log",
  "Canon Log",
  "Panasonic V-Log",
];

let wi = null;
try {
  wi = require("./WorkflowIntegration.node");
} catch (error) {
  console.error("[MLV Bridge] WorkflowIntegration.node failed to load:", error);
}

let mainWindow = null;
let resolveObj = null;
let conversionRunning = false;
let activeConversionProcess = null;
let cancelRequested = false;
let cancelKillTimer = null;

// ---------------------------------------------------------------------------
// Paths and configuration
// ---------------------------------------------------------------------------

function userDataDir() {
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "MLV Bridge");
  }
  if (process.platform === "win32") {
    return path.join(process.env.APPDATA || os.homedir(), "MLV Bridge");
  }
  return path.join(os.homedir(), ".config", "mlv-bridge");
}

function configPath() {
  return path.join(userDataDir(), "config.json");
}

function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(configPath(), "utf8"));
  } catch (_error) {
    return {};
  }
}

function saveConfig(patch) {
  try {
    fs.mkdirSync(userDataDir(), { recursive: true });
    const next = Object.assign({}, loadConfig(), patch);
    fs.writeFileSync(configPath(), JSON.stringify(next, null, 2) + "\n", "utf8");
  } catch (error) {
    console.error("[MLV Bridge] Could not save config:", error);
  }
}

function defaultOutputDir() {
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Movies", "MLV Bridge");
  }
  return path.join(os.homedir(), "Videos", "MLV Bridge");
}

function converterFromValue(value) {
  if (!value) return "";
  let candidate = String(value);
  if (candidate.startsWith("~")) candidate = path.join(os.homedir(), candidate.slice(1));
  candidate = path.resolve(candidate);
  try {
    if (fs.statSync(candidate).isDirectory()) {
      if (candidate.toLowerCase().endsWith(".app")) {
        candidate = path.join(candidate, "Contents", "MacOS", "MLV App");
      } else if (process.platform === "win32") {
        candidate = path.join(candidate, "MLVApp.exe");
      }
    }
  } catch (_error) {
    // Let the existence check below decide whether this is usable.
  }
  return candidate;
}

function findConverter(config = loadConfig()) {
  const bundledHelper = process.platform === "win32"
    ? path.join(__dirname, "engine", "MLVApp", "MLVApp.exe")
    : path.join(__dirname, "engine", "MLV App.app");
  const candidates = [
    process.env.MLV_APP_BIN,
    bundledHelper,
    config.mlv_app,
  ];

  if (process.platform === "darwin") {
    candidates.push(
      "/Applications/MLV App.app",
      path.join(os.homedir(), "Applications", "MLV App.app")
    );
  } else if (process.platform === "win32") {
    for (const base of [process.env.ProgramFiles, process.env["ProgramFiles(x86)"]]) {
      if (base) candidates.push(path.join(base, "MLVApp", "MLVApp.exe"));
    }
  }

  for (const value of candidates.filter(Boolean)) {
    const candidate = converterFromValue(value);
    try {
      if (!candidate || !fs.statSync(candidate).isFile()) continue;
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch (_error) {
      // Try the next candidate.
    }
  }
  return "";
}

function collectMlvFiles(directory, depth = 0, found = []) {
  let entries;
  try {
    entries = fs.readdirSync(directory, { withFileTypes: true });
  } catch (_error) {
    return found;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (depth < 4) collectMlvFiles(fullPath, depth + 1, found);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".mlv")) {
      found.push(fullPath);
    }
  }
  return found;
}

/* Card discovery is modelled on MagicDump's "plug in the card and go"
 * workflow: look only in DCIM folders on mounted volumes, never run a broad
 * recursive scan across the whole machine. */
function detectCards() {
  const cards = [];

  if (process.platform === "darwin") {
    let entries;
    try {
      entries = fs.readdirSync("/Volumes", { withFileTypes: true });
    } catch (_error) {
      return cards;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      const mount = path.join("/Volumes", entry.name);
      const dcim = path.join(mount, "DCIM");
      if (!fs.existsSync(dcim)) continue;
      const files = collectMlvFiles(dcim);
      if (files.length > 0) cards.push({ volume: entry.name, files });
    }
  } else if (process.platform === "win32") {
    // Cards appear as drive letters (for example E:\). Check their DCIM
    // folders only, matching the Mac-side volume scan above.
    for (let code = 65; code <= 90; code++) {
      const drive = String.fromCharCode(code) + ":";
      const mount = drive + "\\";
      try {
        if (!fs.statSync(mount).isDirectory()) continue;
      } catch (_error) {
        continue;
      }
      const dcim = path.join(mount, "DCIM");
      if (!fs.existsSync(dcim)) continue;
      const files = collectMlvFiles(dcim);
      if (files.length > 0) cards.push({ volume: drive, files });
    }
  }
  return cards;
}

// ---------------------------------------------------------------------------
// Clip thumbnails and metadata (MLV App headless engine)
// ---------------------------------------------------------------------------

function profileIndexForName(name) {
  const index = PROFILE_NAMES.indexOf(name);
  return index >= 0 ? index : PROFILE_NAMES.indexOf(DEFAULT_PRESET);
}

function thumbnailCacheDir() {
  return path.join(userDataDir(), "thumbnails");
}

function clipCacheKey(filePath, profileIndex) {
  const stat = fs.statSync(filePath);
  return crypto
    .createHash("sha1")
    .update(`${filePath}|${stat.size}|${Math.trunc(stat.mtimeMs)}|${profileIndex}`)
    .digest("hex");
}

function parseThumbnailMetadata(text) {
  const line = String(text || "")
    .split(/\r?\n/)
    .find((entry) => entry.includes("[THUMB] FILE"));
  if (!line) return null;
  const data = {};
  for (const token of line.replace("[THUMB] FILE", "").trim().split(/\s+/)) {
    const match = token.match(/^([A-Za-z0-9_]+)=(.+)$/);
    if (!match) continue;
    const value = Number(match[2]);
    data[match[1]] = Number.isFinite(value) ? value : match[2];
  }
  return data;
}

function runThumbnailCommand(converter, filePath, outputPath, profileIndex) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(
        converter,
        [
          "--thumbnail",
          "--input",
          filePath,
          "--output",
          outputPath,
          "--width",
          "480",
          "--profile",
          String(profileIndex),
        ],
        { cwd: path.dirname(converter) }
      );
    } catch (error) {
      reject(new Error(`Could not start MLV App: ${error.message}`));
      return;
    }
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      reject(new Error(`Could not start MLV App: ${error.message}`));
    });
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(tail(stderr || stdout) || `MLV App exited with code ${code}`));
        return;
      }
      const metadata = parseThumbnailMetadata(stdout);
      if (!metadata) {
        reject(new Error("MLV App did not return thumbnail metadata."));
        return;
      }
      resolve(metadata);
    });
  });
}

async function describeClip(filePath, converter, profileIndex) {
  const name = path.basename(filePath);
  try {
    const cacheDir = thumbnailCacheDir();
    fs.mkdirSync(cacheDir, { recursive: true });
    const key = clipCacheKey(filePath, profileIndex);
    const jpgPath = path.join(cacheDir, `${key}.jpg`);
    const metaPath = path.join(cacheDir, `${key}.json`);

    if (fs.existsSync(jpgPath) && fs.existsSync(metaPath)) {
      try {
        const metadata = JSON.parse(fs.readFileSync(metaPath, "utf8"));
        return {
          ...metadata,
          path: filePath,
          name,
          folder: path.dirname(filePath),
          thumbnail: `data:image/jpeg;base64,${fs.readFileSync(jpgPath).toString("base64")}`,
          error: null,
        };
      } catch (_error) {
        // Fall through and regenerate a corrupt/incomplete cache entry.
      }
    }

    const metadata = await runThumbnailCommand(converter, filePath, jpgPath, profileIndex);
    const record = {
      path: filePath,
      name,
      folder: path.dirname(filePath),
      width: Number(metadata.width) || 0,
      height: Number(metadata.height) || 0,
      frames: Number(metadata.frames) || 0,
      fps: Number(metadata.fps) || 0,
      ratio: Number(metadata.ratio) || 0,
      profile: Number(metadata.profile) || profileIndex,
      outW: Number(metadata.outW) || 0,
      outH: Number(metadata.outH) || 0,
      stretchX: Number(metadata.stretchX) || 1,
      stretchY: Number(metadata.stretchY) || 1,
      error: null,
    };
    fs.writeFileSync(metaPath, JSON.stringify(record), "utf8");
    return {
      ...record,
      thumbnail: `data:image/jpeg;base64,${fs.readFileSync(jpgPath).toString("base64")}`,
    };
  } catch (error) {
    return {
      path: filePath,
      name,
      folder: path.dirname(filePath),
      error: error && error.message ? error.message : String(error),
      thumbnail: "",
    };
  }
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
    }
  }
  const runners = [];
  for (let i = 0; i < Math.min(limit, items.length); i++) runners.push(next());
  await Promise.all(runners);
  return results;
}

async function describeClips(files, converter, presetName) {
  const profileIndex = profileIndexForName(presetName);
  return mapWithConcurrency(files, 2, (file) =>
    describeClip(file, converter, profileIndex)
  );
}

// ---------------------------------------------------------------------------
// Resolve API
// ---------------------------------------------------------------------------

async function getResolve() {
  if (resolveObj) return resolveObj;
  if (!wi) {
    throw new Error(
      "WorkflowIntegration.node is missing from the plugin. Reinstall the MLV Bridge plugin folder."
    );
  }
  const initialized = await wi.Initialize(PLUGIN_ID);
  if (!initialized) throw new Error("Could not connect to Resolve's Workflow Integration API.");
  resolveObj = await wi.GetResolve();
  if (!resolveObj) throw new Error("Resolve returned no scripting object. Is a project open?");
  return resolveObj;
}

async function getMediaStorage() {
  const resolve = await getResolve();
  const mediaStorage = await resolve.GetMediaStorage();
  if (!mediaStorage) throw new Error("Could not access Resolve's Media Storage.");
  return mediaStorage;
}

async function addFolderToBin(mediaStorage, clipFolder) {
  let items = null;
  try {
    // Resolve 21.x recommends MediaStorageItemInfo dictionaries.
    items = await mediaStorage.AddItemListToMediaPool([{ media: clipFolder }]);
  } catch (_error) {
    items = null;
  }
  if (!items || items.length === 0) {
    // Older Resolve versions accept plain path strings.
    items = await mediaStorage.AddItemListToMediaPool([clipFolder]);
  }
  return Array.isArray(items) ? items : items ? [items] : [];
}

async function addFileToBin(mediaStorage, filePath) {
  let items = null;
  try {
    items = await mediaStorage.AddItemListToMediaPool([{ media: filePath }]);
  } catch (_error) {
    items = null;
  }
  if (!items || items.length === 0) {
    items = await mediaStorage.AddItemListToMediaPool([filePath]);
  }
  return Array.isArray(items) ? items : items ? [items] : [];
}

function emitProgress(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("mlv:progress", payload);
  }
}

// ---------------------------------------------------------------------------
// Conversion
// ---------------------------------------------------------------------------

function countDngFiles(folder) {
  try {
    return fs.readdirSync(folder).filter((name) => name.toLowerCase().endsWith(".dng")).length;
  } catch (_error) {
    return 0;
  }
}

function tail(text, maxLength = 1800) {
  const clean = String(text || "").trim();
  return clean.length > maxLength ? clean.slice(-maxLength) : clean;
}

function cancelledError() {
  const error = new Error("Conversion cancelled.");
  error.code = "MLV_BRIDGE_CANCELLED";
  return error;
}

function signalConversionProcess(signal) {
  const child = activeConversionProcess;
  if (!child || child.exitCode !== null || child.signalCode !== null) return false;
  try {
    if (process.platform === "win32") child.kill(signal);
    else process.kill(-child.pid, signal);
    return true;
  } catch (_error) {
    try {
      child.kill(signal);
      return true;
    } catch (_fallbackError) {
      return false;
    }
  }
}

function requestConversionCancel() {
  if (!conversionRunning) return { ok: true, requested: false };
  cancelRequested = true;
  if (signalConversionProcess("SIGTERM") && !cancelKillTimer) {
    cancelKillTimer = setTimeout(() => {
      cancelKillTimer = null;
      signalConversionProcess("SIGKILL");
    }, 3000);
    if (typeof cancelKillTimer.unref === "function") cancelKillTimer.unref();
  }
  return { ok: true, requested: true };
}

function convertClip(filePath, outputDir, converter, receipt, index, total, options = {}) {
  const video = Boolean(options.video);
  const presetIndex = Number.isInteger(options.presetIndex) ? options.presetIndex : 1;
  const clipName = path.basename(filePath, path.extname(filePath));
  const clipFolder = path.join(outputDir, clipName);
  const logPath = path.join(outputDir, `${clipName}.mlv-bridge.log`);
  const args = [
    "--batch",
    "--input",
    filePath,
    "--output",
    outputDir,
    "--log",
    logPath,
  ];
  if (receipt) args.push("--receipt", receipt);
  if (video) args.push("--export-video", "--preset", String(presetIndex));
  if (options.bakeStretch && !video) args.push("--bake-stretch");

  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(converter, args, {
        cwd: path.dirname(converter),
        detached: process.platform !== "win32",
      });
      activeConversionProcess = child;
    } catch (error) {
      reject(error);
      return;
    }

    let stdout = "";
    let stderr = "";
    let totalFrames = 0;
    let pollTimer = null;
    let videoFile = "";
    let videoFrames = 0;

    const pollProgress = () => {
      const framesDone = countDngFiles(clipFolder);
      emitProgress({
        type: "clip-progress",
        index,
        total,
        name: clipName,
        framesDone,
        totalFrames,
      });
    };

    const handleLine = (line) => {
      if (video) {
        const fileMatch = line.match(/\[BATCH\]\s+VIDEO FILE path=(.+?)\s+frames=(\d+)/);
        if (fileMatch) {
          videoFile = fileMatch[1];
          videoFrames = Number.parseInt(fileMatch[2], 10) || 0;
        }
        const progress = line.match(/\[BATCH\]\s+VIDEO PROGRESS frame=(\d+)\s+total=(\d+)/);
        if (progress) {
          emitProgress({
            type: "clip-progress",
            index,
            total,
            name: clipName,
            framesDone: Number.parseInt(progress[1], 10) || 0,
            totalFrames: Number.parseInt(progress[2], 10) || 0,
          });
        }
        return;
      }
      const match = line.match(/\[BATCH\]\s+FILE\s+.*?\s+frames=(\d+)/);
      if (match && !totalFrames) {
        totalFrames = Number.parseInt(match[1], 10) || 0;
        pollTimer = setInterval(pollProgress, 300);
        pollProgress();
      }
    };

    child.stdout.on("data", (chunk) => {
      const text = chunk.toString();
      stdout += text;
      for (const line of text.split(/\r?\n/)) handleLine(line);
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      if (pollTimer) clearInterval(pollTimer);
      if (activeConversionProcess === child) activeConversionProcess = null;
      if (cancelKillTimer) {
        clearTimeout(cancelKillTimer);
        cancelKillTimer = null;
      }
      reject(new Error(`Could not start MLV App: ${error.message}`));
    });
    child.on("close", (code) => {
      if (pollTimer) clearInterval(pollTimer);
      if (activeConversionProcess === child) activeConversionProcess = null;
      if (cancelKillTimer) {
        clearTimeout(cancelKillTimer);
        cancelKillTimer = null;
      }
      if (cancelRequested) {
        reject(cancelledError());
        return;
      }
      if (video) {
        if (code !== 0 || !videoFile || !fs.existsSync(videoFile) || videoFrames <= 0) {
          const details = tail(stderr || stdout);
          reject(
            new Error(
              `MLV App exited with code ${code}${details ? `: ${details}` : ""}`
            )
          );
          return;
        }
        emitProgress({
          type: "clip-progress",
          index,
          total,
          name: clipName,
          framesDone: videoFrames,
          totalFrames: videoFrames,
        });
        resolve({
          clipName,
          clipFolder: path.dirname(videoFile),
          filePath: videoFile,
          frames: videoFrames,
          logPath,
          video: true,
        });
        return;
      }
      const frames = countDngFiles(clipFolder);
      if (code !== 0 || frames === 0) {
        const details = tail(stderr || stdout);
        reject(
          new Error(
            `MLV App exited with code ${code}${details ? `: ${details}` : ""}`
          )
        );
        return;
      }
      emitProgress({
        type: "clip-progress",
        index,
        total,
        name: clipName,
        framesDone: frames,
        totalFrames: Math.max(totalFrames, frames),
      });
      resolve({ clipName, clipFolder, frames, logPath });
    });
  });
}

function upsertReceiptField(xml, tag, value) {
  const pattern = new RegExp(`<${tag}>[\\s\\S]*?<\\/${tag}>`);
  if (pattern.test(xml)) return xml.replace(pattern, `<${tag}>${value}</${tag}>`);
  const closing = xml.lastIndexOf("</receipt>");
  if (closing < 0) return xml;
  return (
    xml.slice(0, closing) +
    `    <${tag}>${value}</${tag}>\n` +
    xml.slice(closing)
  );
}

function buildRunReceipt(request) {
  const advanced = request && request.advanced && typeof request.advanced === "object"
    ? request.advanced
    : {};
  const lens = Number(request && request.lens) || 1;
  const basePath = request && request.receipt ? String(request.receipt) : "";
  if (basePath && !fs.existsSync(basePath)) {
    throw new Error(`Receipt file not found: ${basePath}`);
  }
  let xml = basePath
    ? fs.readFileSync(basePath, "utf8")
    : '<?xml version="1.0" encoding="UTF-8"?>\n<receipt version="4" mlvapp="1.14">\n</receipt>\n';
  let changed = 0;
  const set = (tag, value) => {
    xml = upsertReceiptField(xml, tag, value);
    changed++;
  };

  if (Math.abs(lens - 1) > 0.0001) set("stretchFactorX", lens);
  if (advanced.rawCorrection === false) set("rawFixesEnabled", 0);
  if (advanced.chroma && advanced.chroma !== "off") {
    set("chromaSmooth", { "2x2": 1, "3x3": 2, "5x5": 3 }[advanced.chroma]);
  }
  if (advanced.dualIso === true) set("dualIso", 1);
  if (advanced.focusDots && advanced.focusDots !== "Off") {
    set("focusPixels", { On: 1, CropRec: 2 }[advanced.focusDots] || 0);
  }
  if (advanced.badPixels && advanced.badPixels !== "Off") {
    set("badPixels", { On: 1, Auto: 1, Force: 2, Map: 3 }[advanced.badPixels] || 0);
  }
  if (advanced.darkFrame && advanced.darkFrame !== "Off") {
    set("darkFrameEnabled", { Ext: 1, Int: 2 }[advanced.darkFrame] || 0);
  }

  if (changed === 0) return { path: basePath, temporary: false };

  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "mlv-bridge-receipt-"));
  const temporaryPath = path.join(directory, "runtime.marxml");
  fs.writeFileSync(temporaryPath, xml, "utf8");
  return { path: temporaryPath, temporary: true, directory };
}

async function convertAndImport(request) {
  if (conversionRunning) throw new Error("A conversion is already running.");
  conversionRunning = true;
  cancelRequested = false;
  let temporaryReceiptDir = null;
  try {
    const files = Array.isArray(request.files) ? request.files : [];
    if (files.length === 0) throw new Error("Choose at least one MLV clip first.");

    const outputDir = path.resolve(request.outputDir || defaultOutputDir());
    fs.mkdirSync(outputDir, { recursive: true });
    const config = loadConfig();
    const converter = findConverter(config);
    if (!converter) {
      throw new Error(
        "MLV App's headless exporter was not found. Locate MLV App in the panel first."
      );
    }
    const receiptForRun = buildRunReceipt(request);
    temporaryReceiptDir = receiptForRun.directory || null;
    const exportMode = request.exportMode || (request.preset ? "video" : "cdng");
    const rawMode = exportMode === "cdng";
    const presetName = request.preset || config.preset || DEFAULT_PRESET;
    const presetIndex = profileIndexForName(presetName);
    saveConfig({
      output_dir: outputDir,
      receipt: request.receipt || "",
      preset: presetName,
      rawMode,
      bakeStretch: rawMode && Boolean(request.bakeStretch),
      lens: Number(request.lens) || 1,
      advanced: request.advanced || config.advanced || null,
      mlv_app: converter,
    });

    const mediaStorage = await getMediaStorage();
    const imported = [];
    const errors = [];
    const results = [];
    let cancelled = false;

    for (let i = 0; i < files.length; i++) {
      if (cancelRequested) {
        cancelled = true;
        break;
      }
      const index = i + 1;
      const filePath = files[i];
      const name = path.basename(filePath);

      emitProgress({
        type: "clip-start",
        index,
        total: files.length,
        name,
        filePath,
      });

      try {
        const clip = await convertClip(
          filePath,
          outputDir,
          converter,
          receiptForRun.path || null,
          index,
          files.length,
          { video: exportMode === "video", presetIndex, bakeStretch: rawMode && Boolean(request.bakeStretch) }
        );
        const items = clip.video
          ? await addFileToBin(mediaStorage, clip.filePath)
          : await addFolderToBin(mediaStorage, clip.clipFolder);
        if (!items || items.length === 0) {
          throw new Error(
            clip.video
              ? `Conversion succeeded (${clip.frames} frames saved to ${clip.filePath}), but Resolve returned no imported clip.`
              : `Conversion succeeded (${clip.frames} DNG frames saved to ${clip.clipFolder}), but Resolve returned no imported clip.`
          );
        }
        imported.push(clip.video ? clip.filePath : clip.clipFolder);
        results.push({
          name: clip.clipName,
          folder: clip.clipFolder,
          filePath: clip.filePath || null,
          video: Boolean(clip.video),
          frames: clip.frames,
          imported: true,
        });
        emitProgress({
          type: "clip-done",
          index,
          total: files.length,
          name: clip.clipName,
          folder: clip.clipFolder,
          frames: clip.frames,
        });
        if (cancelRequested) {
          cancelled = imported.length < files.length;
          break;
        }
      } catch (error) {
        if (error && error.code === "MLV_BRIDGE_CANCELLED") {
          cancelled = true;
          // MLV App may leave a partial DNG sequence or movie for the
          // interrupted clip. It was not imported; remove it so a retry
          // starts from a clean folder. Completed clips are kept.
          try {
            fs.rmSync(path.join(outputDir, path.basename(filePath, path.extname(filePath))), {
              recursive: true,
              force: true,
            });
          } catch (_error) {
            // Cancellation still succeeded; a leftover partial folder is harmless.
          }
          results.push({ name, imported: false, cancelled: true, error: "Cancelled" });
          emitProgress({
            type: "clip-cancelled",
            index,
            total: files.length,
            name,
          });
          break;
        }
        const message = error && error.message ? error.message : String(error);
        errors.push(`${name}: ${message}`);
        results.push({ name, imported: false, error: message });
        emitProgress({
          type: "clip-error",
          index,
          total: files.length,
          name,
          error: message,
        });
      }
    }

    if (cancelRequested && imported.length < files.length) cancelled = true;
    if (cancelled) {
      for (let j = results.length; j < files.length; j++) {
        results.push({
          name: path.basename(files[j]),
          imported: false,
          cancelled: true,
        });
      }
    }

    const summary = {
      importedCount: imported.length,
      total: files.length,
      importedFolders: imported,
      errors,
      results,
      cancelled,
    };
    if (!cancelled) {
      emitProgress({ type: "done", imported: imported.length, total: files.length });
    }
    return summary;
  } finally {
    if (temporaryReceiptDir) {
      try {
        fs.rmSync(temporaryReceiptDir, { recursive: true, force: true });
      } catch (_error) {
        // The run is already complete; a leftover temp file is harmless.
      }
    }
    if (cancelKillTimer) {
      clearTimeout(cancelKillTimer);
      cancelKillTimer = null;
    }
    activeConversionProcess = null;
    cancelRequested = false;
    conversionRunning = false;
  }
}

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------

function registerIpcHandlers() {
  ipcMain.handle("mlv:getInitialState", async () => {
    const config = loadConfig();
    const cards = detectCards();
    const cardFiles = cards.flatMap((card) => card.files);
    return {
      cards,
      clips: cardFiles,
      lastFolder: config.last_input_folder || "",
      preset: config.preset || DEFAULT_PRESET,
      rawMode: Boolean(config.rawMode),
      bakeStretch: Boolean(config.bakeStretch),
      profiles: PROFILE_NAMES,
      lens: config.lens || 1,
      advanced: config.advanced || null,
      outputDir: config.output_dir || defaultOutputDir(),
      receipt: config.receipt || "",
      converter: findConverter(config),
      platform: process.platform,
    };
  });

  ipcMain.handle("mlv:chooseFolder", async () => {
    const config = loadConfig();
    const cards = detectCards();
    let defaultPath = os.homedir();
    if (config.last_input_folder && fs.existsSync(config.last_input_folder)) {
      defaultPath = config.last_input_folder;
    } else if (cards.length > 0) {
      defaultPath = path.dirname(cards[0].files[0]);
    }
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Choose the MLV folder on your card",
      defaultPath,
      properties: ["openDirectory"],
      buttonLabel: "Use This Folder",
    });
    if (result.canceled || !result.filePaths[0]) return { folder: "", clips: [] };

    const folder = result.filePaths[0];
    const files = collectMlvFiles(folder);
    if (files.length === 0) {
      saveConfig({ last_input_folder: folder });
      return { folder, clips: [] };
    }
    const converter = findConverter(config);
    if (!converter) {
      throw new Error("MLV App is not available. Locate it in the panel first.");
    }
    const preset = config.preset || DEFAULT_PRESET;
    const clips = await describeClips(files, converter, preset);
    saveConfig({ last_input_folder: folder });
    return { folder, clips };
  });

  ipcMain.handle("mlv:chooseClipFiles", async () => {
    const config = loadConfig();
    const cards = detectCards();
    let defaultPath = os.homedir();
    if (config.last_input_folder && fs.existsSync(config.last_input_folder)) {
      defaultPath = config.last_input_folder;
    } else if (cards.length > 0) {
      defaultPath = path.dirname(cards[0].files[0]);
    }
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Choose MLV clips",
      defaultPath,
      properties: ["openFile", "multiSelections"],
      filters: [{ name: "Magic Lantern MLV", extensions: ["mlv", "MLV"] }],
    });
    if (result.canceled) return { folder: "", clips: [] };
    const files = result.filePaths.filter((file) =>
      file.toLowerCase().endsWith(".mlv")
    );
    if (files.length === 0) return { folder: "", clips: [] };
    const converter = findConverter(config);
    if (!converter) {
      throw new Error("MLV App is not available. Locate it in the panel first.");
    }
    const clips = await describeClips(files, converter, config.preset || DEFAULT_PRESET);
    return { folder: path.dirname(files[0]), clips };
  });

  ipcMain.handle("mlv:describeFiles", async (_event, request) => {
    const files = Array.isArray(request && request.files) ? request.files : [];
    const preset = (request && request.preset) || DEFAULT_PRESET;
    const validator = files.filter((file) => {
      try {
        return fs.statSync(file).isFile() && file.toLowerCase().endsWith(".mlv");
      } catch (_error) {
        return false;
      }
    });
    if (validator.length === 0) return { clips: [] };
    const converter = findConverter(loadConfig());
    if (!converter) {
      throw new Error("MLV App is not available. Locate it in the panel first.");
    }
    return { clips: await describeClips(validator, converter, preset) };
  });

  ipcMain.handle("mlv:chooseClips", async () => {
    const cards = detectCards();
    const defaultPath =
      cards.length > 0
        ? path.dirname(cards[0].files[0])
        : path.join(os.homedir(), process.platform === "win32" ? "Videos" : "Movies");
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Choose MLV clips",
      defaultPath,
      properties: ["openFile", "multiSelections"],
      filters: [{ name: "Magic Lantern MLV", extensions: ["mlv", "MLV"] }],
    });
    return result.canceled ? [] : result.filePaths;
  });

  ipcMain.handle("mlv:chooseOutput", async (_event, current) => {
    let start = current || defaultOutputDir();
    try {
      fs.mkdirSync(start, { recursive: true });
    } catch (_error) {
      start = defaultOutputDir();
      fs.mkdirSync(start, { recursive: true });
    }
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Choose where MLV Bridge saves processed clips",
      defaultPath: start,
      properties: ["openDirectory", "createDirectory"],
      buttonLabel: "Use This Folder",
    });
    return result.canceled ? "" : result.filePaths[0];
  });

  ipcMain.handle("mlv:chooseReceipt", async (_event, current) => {
    const start =
      current && fs.existsSync(path.dirname(current))
        ? path.dirname(current)
        : os.homedir();
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Choose an MLV App receipt",
      defaultPath: start,
      properties: ["openFile"],
      filters: [{ name: "MLV App receipt", extensions: ["marxml"] }],
    });
    return result.canceled ? "" : result.filePaths[0];
  });

  ipcMain.handle("mlv:chooseConverter", async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: process.platform === "win32" ? "Locate MLVApp.exe" : "Locate MLV App.app or its executable",
      defaultPath: process.platform === "win32" ? (process.env.ProgramFiles || os.homedir()) : "/Applications",
      properties: ["openFile"],
      buttonLabel: "Use MLV App",
    });
    if (result.canceled) return "";
    const chosen = converterFromValue(result.filePaths[0]);
    if (!findConverter({ ...loadConfig(), mlv_app: chosen })) {
      throw new Error("That file is not an executable MLV App.");
    }
    const canonical = findConverter({ ...loadConfig(), mlv_app: chosen });
    saveConfig({ mlv_app: canonical });
    return canonical;
  });

  ipcMain.handle("mlv:convert", async (_event, request) => {
    try {
      return { ok: true, ...(await convertAndImport(request || {})) };
    } catch (error) {
      return {
        ok: false,
        importedCount: 0,
        total: Array.isArray(request && request.files) ? request.files.length : 0,
        importedFolders: [],
        errors: [error && error.message ? error.message : String(error)],
        results: [],
      };
    }
  });

  ipcMain.handle("mlv:cancel", async () => requestConversionCancel());

  ipcMain.handle("mlv:openEditPage", async () => {
    const resolve = await getResolve();
    return await resolve.OpenPage("edit");
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1060,
    height: 840,
    minWidth: 760,
    minHeight: 680,
    useContentSize: true,
    title: PLUGIN_NAME,
    backgroundColor: "#13141a",
    icon: path.join(__dirname, "assets", "icon-256.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  mainWindow.loadFile(path.join(__dirname, "index.html"));
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  if (process.platform === "darwin" && app.dock) {
    const dockIcon = nativeImage.createFromPath(
      path.join(__dirname, "assets", "icon-512.png")
    );
    if (!dockIcon.isEmpty()) app.dock.setIcon(dockIcon);
  }
  registerIpcHandlers();
  createWindow();
});

app.on("window-all-closed", () => {
  app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on("before-quit", () => {
  if (conversionRunning) requestConversionCancel();
  try {
    if (wi && typeof wi.CleanUp === "function") wi.CleanUp();
  } catch (_error) {
    // Resolve may already have closed the connection.
  }
});
