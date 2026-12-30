'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('appShell', {
  action: (name) => ipcRenderer.send('chrome:action', name),
  ready: () => ipcRenderer.send('chrome:ready'),
  onState: (callback) => ipcRenderer.on('chrome:state', (_event, state) => callback(state)),
});
