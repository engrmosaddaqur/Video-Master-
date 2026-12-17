const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('videoMasterDesktop', {
  saveVideoFile: (defaultName, bytes, mimeType) =>
    ipcRenderer.invoke('save-video-file', { defaultName, bytes, mimeType }),
});
