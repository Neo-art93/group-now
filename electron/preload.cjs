const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('groupNow', {
  loadData: () => ipcRenderer.invoke('data:load'),
  saveData: (data) => ipcRenderer.invoke('data:save', data),
  dataPath: () => ipcRenderer.invoke('data:path'),
  exportRecord: (request) => ipcRenderer.invoke('record:export', request),
})
