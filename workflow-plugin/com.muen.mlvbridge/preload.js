const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("mlvBridge", {
  getInitialState: () => ipcRenderer.invoke("mlv:getInitialState"),
  chooseClips: () => ipcRenderer.invoke("mlv:chooseClips"),
  chooseFolder: () => ipcRenderer.invoke("mlv:chooseFolder"),
  chooseClipFiles: () => ipcRenderer.invoke("mlv:chooseClipFiles"),
  describeFiles: (files, preset) =>
    ipcRenderer.invoke("mlv:describeFiles", { files, preset }),
  chooseOutput: () => ipcRenderer.invoke("mlv:chooseOutput"),
  chooseReceipt: () => ipcRenderer.invoke("mlv:chooseReceipt"),
  chooseConverter: () => ipcRenderer.invoke("mlv:chooseConverter"),
  convert: (request) => ipcRenderer.invoke("mlv:convert", request),
  cancel: () => ipcRenderer.invoke("mlv:cancel"),
  openEditPage: () => ipcRenderer.invoke("mlv:openEditPage"),
  onProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("mlv:progress", listener);
    return () => ipcRenderer.removeListener("mlv:progress", listener);
  },
});
