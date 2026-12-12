'use strict';
const { app, BrowserWindow, ipcMain, dialog, safeStorage, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { readContacts, guessColumns } = require('./lib/contacts');
const { runCampaign, testSmtp, testPhone } = require('./lib/sender');

let win;
let current = null; // running campaign controller

// Texts used by the main process (dialogs, report). The window has its own in renderer/i18n.js.
const TX = {
  en: {
    contactsTitle: 'Choose contact list', spreadsheets: 'Spreadsheets', attachTitle: 'Attach files',
    keep: 'Keep sending', quit: 'Stop and quit', busy: 'Messages are still being sent.',
    busyDetail: 'If you quit now, the rest of the list will not be sent.',
    reportTitle: 'Save send report', reportName: 'Razposlji report', head: 'Row;Name;Channel;To;Status;Detail',
    running: 'A send is already running.',
  },
  sl: {
    contactsTitle: 'Izberite seznam kontaktov', spreadsheets: 'Preglednice', attachTitle: 'Priloži datoteke',
    keep: 'Nadaljuj pošiljanje', quit: 'Ustavi in zapri', busy: 'Sporočila se še pošiljajo.',
    busyDetail: 'Če zdaj zaprete program, preostanek seznama ne bo poslan.',
    reportTitle: 'Shrani poročilo o pošiljanju', reportName: 'Razposlji porocilo', head: 'Vrstica;Ime;Kanal;Za;Stanje;Podrobnosti',
    running: 'Pošiljanje že poteka.',
  },
};
const tx = () => TX[loadSettings().lang === 'en' ? 'en' : 'sl'];

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
const SECRET_KEYS = [['smtp', 'pass'], ['sms', 'pass']];

const DEFAULTS = {
  smtp: { host: '', port: 587, user: '', pass: '', fromName: '', fromAddress: '', replyTo: '', allowSelfSigned: false },
  sms: { address: '', user: '', pass: '' },
  lang: 'sl',
  countryCode: '386',
  emailDelayMs: 3000,
  smsDelayMs: 5000,
  emailLook: { design: true, inlineImages: true, buttonWord: 'Več informacij', footer: 'Ipavčev kulturni center Šentjur\nenota Knjižnice Šentjur', optOut: 'Če ne želite več prejemati obvestil, odgovorite na to sporočilo z besedo ODJAVA.' },
  draft: { subject: '', body: '', smsText: '', channels: { email: true, sms: false } },
};

function canEncrypt() {
  try { return safeStorage.isEncryptionAvailable(); } catch { return false; }
}

function loadSettings() {
  let s = {};
  try { s = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch {}
  const merged = {
    ...DEFAULTS, ...s,
    smtp: { ...DEFAULTS.smtp, ...(s.smtp || {}) },
    sms: { ...DEFAULTS.sms, ...(s.sms || {}) },
    draft: { ...DEFAULTS.draft, ...(s.draft || {}) },
    emailLook: { ...DEFAULTS.emailLook, ...(s.emailLook || {}) },
  };
  for (const [a, b] of SECRET_KEYS) {
    const v = merged[a][b];
    if (v && typeof v === 'object' && v.enc) {
      try { merged[a][b] = safeStorage.decryptString(Buffer.from(v.enc, 'base64')); } catch { merged[a][b] = ''; }
    }
  }
  return merged;
}

function saveSettings(s) {
  const out = JSON.parse(JSON.stringify(s));
  if (canEncrypt()) {
    for (const [a, b] of SECRET_KEYS) {
      if (out[a] && out[a][b]) out[a][b] = { enc: safeStorage.encryptString(out[a][b]).toString('base64') };
    }
  }
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify(out, null, 2));
  return true;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 800, minWidth: 940, minHeight: 640,
    title: 'Razpošlji',
    icon: path.join(__dirname, 'renderer', 'ikc-logo.png'),
    backgroundColor: '#f5f4f0',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.removeMenu?.();
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.on('close', (e) => {
    if (!current) return;
    const choice = dialog.showMessageBoxSync(win, {
      type: 'warning', buttons: [tx().keep, tx().quit], defaultId: 0, cancelId: 0,
      message: tx().busy, detail: tx().busyDetail,
    });
    if (choice === 0) e.preventDefault(); else current.cancel();
  });
}

ipcMain.handle('settings:load', () => ({ ...loadSettings(), encrypted: canEncrypt() }));
ipcMain.handle('settings:save', (_e, s) => saveSettings(s));

ipcMain.handle('contacts:open', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: tx().contactsTitle,
    properties: ['openFile'],
    filters: [{ name: tx().spreadsheets, extensions: ['xlsx', 'xls', 'csv', 'ods'] }],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  try {
    const data = readContacts(r.filePaths[0]);
    return { file: r.filePaths[0], ...data, guess: guessColumns(data.columns, data.rows) };
  } catch (e) {
    return { error: e.message };
  }
});

ipcMain.handle('attachments:pick', async () => {
  const r = await dialog.showOpenDialog(win, { title: tx().attachTitle, properties: ['openFile', 'multiSelections'] });
  if (r.canceled) return [];
  return r.filePaths.map((p) => ({ path: p, name: path.basename(p), size: fs.statSync(p).size }));
});

ipcMain.handle('file:dataUrl', (_e, p) => {
  try {
    const ext = path.extname(p).slice(1).toLowerCase().replace('jpg', 'jpeg');
    return `data:image/${ext};base64,` + fs.readFileSync(p).toString('base64');
  } catch { return ''; }
});
ipcMain.handle('test:smtp', (_e, smtp) => testSmtp(smtp));
ipcMain.handle('test:phone', (_e, sms) => testPhone(sms));

ipcMain.handle('campaign:start', async (_e, job) => {
  if (current) return { error: tx().running };
  job.settings = loadSettings();
  job.countryCode = job.settings.countryCode;
  current = runCampaign(job, (ev) => win?.webContents.send('campaign:progress', ev));
  try {
    const out = await current.done;
    return out;
  } finally {
    current = null;
  }
});
ipcMain.handle('campaign:cancel', () => { current?.cancel(); return true; });

ipcMain.handle('log:export', async (_e, results) => {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-');
  const r = await dialog.showSaveDialog(win, {
    title: tx().reportTitle,
    defaultPath: `${tx().reportName} ${stamp}.csv`,
    filters: [{ name: 'CSV', extensions: ['csv'] }],
  });
  if (r.canceled || !r.filePath) return null;
  const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const lines = [tx().head, ...results.map((x) => [x.row, x.who, x.channel, x.to, x.status, x.detail].map(q).join(';'))];
  fs.writeFileSync(r.filePath, '﻿' + lines.join('\r\n'));
  return r.filePath;
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
