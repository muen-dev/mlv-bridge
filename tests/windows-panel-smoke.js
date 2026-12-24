'use strict';

// Run the real Electron main-process module on a Windows runner without
// starting Resolve. This exercises the Windows helper lookup and path code.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

if (process.platform !== 'win32') throw new Error('This smoke test must run on Windows.');
const pluginDir = path.resolve(process.argv[2]);
const mainFile = path.join(pluginDir, 'main.js');
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'electron') {
    return {
      app: {
        setName() {},
        whenReady() { return { then() {} }; },
        on() {},
        quit() {},
        dock: null,
      },
      BrowserWindow: class {},
      dialog: {},
      ipcMain: { handle() {} },
      nativeImage: {},
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const source = fs.readFileSync(mainFile, 'utf8') + '\nmodule.exports = { converterFromValue, findConverter, detectCards, collectMlvFiles };\n';
const m = new Module(mainFile, module);
m.filename = mainFile;
m.paths = Module._nodeModulePaths(pluginDir);
m._compile(source, mainFile);
const { converterFromValue, findConverter, detectCards, collectMlvFiles } = m.exports;

(async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'mlv-bridge-win-test-'));
  const helperDir = path.join(base, 'MLVApp');
  fs.mkdirSync(helperDir, { recursive: true });
  const helper = path.join(helperDir, 'MLVApp.exe');
  fs.writeFileSync(helper, 'test');
  assert.strictEqual(converterFromValue(helperDir).toLowerCase(), helper.toLowerCase());
  assert.strictEqual(findConverter({ mlv_app: helperDir }).toLowerCase(), helper.toLowerCase());
  assert.strictEqual(findConverter({}).toLowerCase(), path.join(pluginDir, 'engine', 'MLVApp', 'MLVApp.exe').toLowerCase());

  const dcim = path.join(base, 'DCIM', '100CANON');
  fs.mkdirSync(dcim, { recursive: true });
  fs.writeFileSync(path.join(dcim, 'CLIP_0001.MLV'), 'x');
  fs.writeFileSync(path.join(dcim, 'CLIP_0001.WAV'), 'x');
  fs.writeFileSync(path.join(dcim, 'notes.txt'), 'x');
  const found = collectMlvFiles(path.join(base, 'DCIM'));
  assert.deepStrictEqual(found, [path.join(dcim, 'CLIP_0001.MLV')]);
  assert.ok(Array.isArray(detectCards()));
  fs.rmSync(base, { recursive: true, force: true });
  console.log('Windows panel smoke test passed.');
})().catch((error) => { console.error(error); process.exit(1); });
