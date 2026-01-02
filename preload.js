const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  traceroute: (target) => ipcRenderer.invoke('traceroute', target),
  getLocalIP: () => ipcRenderer.invoke('get-local-ip'),
  resolveDNS: (hostname) => ipcRenderer.invoke('resolve-dns', hostname),
  saveTraceHistory: (xmlContent) => ipcRenderer.invoke('save-trace-history', xmlContent),
  loadTraceHistory: () => ipcRenderer.invoke('load-trace-history')
});
