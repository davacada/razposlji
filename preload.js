'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  loadSettings: () => ipcRenderer.invoke('settings:load'),
  saveSettings: (s) => ipcRenderer.invoke('settings:save', s),
  openContacts: () => ipcRenderer.invoke('contacts:open'),
  pickAttachments: () => ipcRenderer.invoke('attachments:pick'),
  imageDataUrl: (p) => ipcRenderer.invoke('file:dataUrl', p),
  msLogin: (o) => ipcRenderer.invoke('ms:login', o),
  msLogout: () => ipcRenderer.invoke('ms:logout'),
  msTest: () => ipcRenderer.invoke('ms:test'),
  eventsCached: () => ipcRenderer.invoke('events:cached'),
  eventsUpdate: () => ipcRenderer.invoke('events:update'),
  testSmtp: (smtp) => ipcRenderer.invoke('test:smtp', smtp),
  testPhone: (sms) => ipcRenderer.invoke('test:phone', sms),
  start: (job) => ipcRenderer.invoke('campaign:start', job),
  cancel: () => ipcRenderer.invoke('campaign:cancel'),
  exportLog: (results) => ipcRenderer.invoke('log:export', results),
  onProgress: (fn) => ipcRenderer.on('campaign:progress', (_e, ev) => fn(ev)),
});
