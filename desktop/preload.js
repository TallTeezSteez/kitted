const { contextBridge, ipcRenderer } = require('electron');

// Under sandbox the preload can only require 'electron', so the version comes from main over IPC
// (sendSync keeps window.kittedDesktop.version a plain string).
const version = ipcRenderer.sendSync('app-version');

contextBridge.exposeInMainWorld('kittedDesktop', {
  version,
  getAutoUpdate: () => ipcRenderer.invoke('auto-update:get'),
  setAutoUpdate: (on) => ipcRenderer.invoke('auto-update:set', !!on),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  restartToUpdate: () => ipcRenderer.invoke('update:restart'),
  getUpdateStatus: () => ipcRenderer.invoke('update:status'),
  onUpdateStatus: (cb) => {
    const handler = (_event, status) => cb(status);
    ipcRenderer.on('update-status', handler);
    return () => ipcRenderer.removeListener('update-status', handler);
  },
  retry: () => ipcRenderer.invoke('retry'),
  getTransparency: () => ipcRenderer.invoke('transparency:get'),
  setTransparency: (percent) => ipcRenderer.invoke('transparency:set', Number(percent)),
  setGlassTheme: (theme) => ipcRenderer.invoke('glass:theme', String(theme)),
});
