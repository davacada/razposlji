'use strict';
const { app, BrowserWindow, ipcMain, dialog, safeStorage, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { readContacts, guessColumns } = require('./lib/contacts');
const { runCampaign, testSmtp, testPhone } = require('./lib/sender');
const { parse: parseHtml } = require('node-html-parser');
const { EVENTS_URL, parseEvents } = require('./lib/events');
const msauth = require('./lib/msauth');

// The app's file name is plain "Razposlji" (a "š" in the Mac app name crashes Electron on Intel Macs),
// but settings stay in the "Razpošlji" folder used by earlier versions, and the name shown is Razpošlji.
app.setPath('userData', path.join(app.getPath('appData'), 'Razpošlji'));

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
const SECRET_KEYS = [['smtp', 'pass'], ['sms', 'pass'], ['sms', 'cloudPass'], ['ms', 'refreshToken']];

const DEFAULTS = {
  smtp: { host: '', port: 587, user: '', pass: '', fromName: '', fromAddress: '', replyTo: '', allowSelfSigned: false },
  sms: { mode: 'local', address: '', user: '', pass: '', cloudUser: '', cloudPass: '' },
  lang: 'sl',
  mailMode: 'microsoft',
  ms: { clientId: '', tenant: 'organizations', account: null, refreshToken: '' },
  countryCode: '386',
  emailDelayMs: 3000,
  smsDelayMs: 5000,
  emailLook: { design: true, inlineImages: true, buttonWord: 'Več informacij', footer: 'Ipavčev kulturni center Šentjur\nenota Knjižnice Šentjur', optOut: 'Če ne želite več prejemati obvestil, odgovorite na to sporočilo z besedo ODJAVA.', eventsTitle: 'Prihajajoči dogodki', eventsLinkText: 'Več o dogodku' },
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
    ms: { ...DEFAULTS.ms, ...(s.ms || {}) },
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
    icon: path.join(__dirname, 'renderer', 'app-icon.png'),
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

function forWindow(s) {
  return { ...s, appVersion: app.getVersion(), platform: process.platform, encrypted: canEncrypt(), ms: { ...s.ms, refreshToken: undefined, signedIn: !!s.ms.refreshToken } };
}
ipcMain.handle('settings:load', () => forWindow(loadSettings()));
ipcMain.handle('settings:save', (_e, incoming) => {
  const cur = loadSettings();
  // The window never sees the Microsoft token or account; keep what is stored.
  incoming.ms = { ...cur.ms, clientId: incoming.ms?.clientId ?? cur.ms.clientId, tenant: incoming.ms?.tenant || 'organizations' };
  return saveSettings(incoming);
});

// ---------- Microsoft 365 ----------
ipcMain.handle('ms:login', async (_e, { clientId, tenant }) => {
  const sl = loadSettings().lang !== 'en';
  try {
    const r = await msauth.login({
      clientId: String(clientId || '').trim(), tenant: String(tenant || '').trim() || 'organizations',
      openUrl: (url) => shell.openExternal(url),
      texts: sl ? { okTitle: 'Prijava uspešna', okText: 'To okno lahko zaprete in se vrnete v Razpošlji.', badTitle: 'Prijava ni uspela' } : {},
    });
    const st = loadSettings();
    st.ms = { ...st.ms, clientId: String(clientId).trim(), tenant: String(tenant || '').trim() || 'organizations', account: r.account, refreshToken: r.refreshToken };
    st.mailMode = 'microsoft';
    saveSettings(st);
    win?.focus();
    return { ok: true, account: r.account };
  } catch (e) {
    win?.focus();
    return { ok: false, code: e.code || '', error: e.message };
  }
});
ipcMain.handle('ms:logout', () => {
  const st = loadSettings();
  st.ms = { ...st.ms, account: null, refreshToken: '' };
  saveSettings(st);
  return true;
});
ipcMain.handle('ms:test', async () => {
  const st = loadSettings();
  try {
    const tm = msauth.tokenManager({ ...st.ms, onRefresh: (rt) => { const x = loadSettings(); x.ms.refreshToken = rt; saveSettings(x); } });
    const account = await msauth.me(await tm.get());
    return { ok: true, account };
  } catch (e) { return { ok: false, code: e.code || '', error: e.message }; }
});

// ---------- app updates (GitHub releases) ----------
const UPDATE_API = process.env.RZ_UPDATE_API || 'https://api.github.com/repos/davacada/razposlji/releases/latest';
const vparts = (v) => String(v || '').replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
function newer(a, b) { // is a newer than b?
  const x = vparts(a), y = vparts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
  return false;
}
function pickAsset(assets) {
  const plat = process.env.RZ_PLATFORM || process.platform;
  const want = plat === 'win32' ? /windows.*\.exe$/i : plat === 'darwin' ? /mac.*\.zip$/i : null;  // Mac: the zip is unpacked and swapped in automatically
  return want ? assets.find((a) => want.test(a.name)) || null : null;
}
ipcMain.handle('update:check', async () => {
  try {
    const res = await fetch(UPDATE_API, { headers: { 'User-Agent': 'Razposlji', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const r = await res.json();
    const latest = String(r.tag_name || '').replace(/^v/, '');
    const a = pickAsset(r.assets || []);
    return {
      ok: true, current: app.getVersion(), latest, newer: newer(latest, app.getVersion()), page: r.html_url,
      asset: a ? { name: a.name, url: a.browser_download_url, size: a.size } : null,
    };
  } catch (e) {
    return { ok: false, current: app.getVersion(), error: e.message };
  }
});
ipcMain.handle('update:install', async (_e, asset) => {
  try {
    const dest = path.join(app.getPath('temp'), asset.name);
    const res = await fetch(asset.url, { headers: { 'User-Agent': 'Razposlji' } });
    if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
    const total = Number(res.headers.get('content-length')) || asset.size || 0;
    const out = fs.createWriteStream(dest);
    let got = 0, last = 0;
    for await (const chunk of res.body) {
      out.write(chunk); got += chunk.length;
      if (Date.now() - last > 200) { last = Date.now(); win?.webContents.send('update:progress', { got, total }); }
    }
    await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
    win?.webContents.send('update:progress', { got: total || got, total: total || got });
    if (process.platform === 'win32') {
      require('child_process').spawn(dest, [], { detached: true, stdio: 'ignore' }).unref();
      setTimeout(() => app.quit(), 800);
      return { ok: true, action: 'installer' };
    }
    if (process.platform === 'darwin') {
      const mu = require('./lib/mac-update');
      const bundle = mu.currentBundle();
      const can = mu.canReplace(bundle);
      const newApp = mu.unpack(dest, path.join(app.getPath('temp'), 'razposlji-update'));
      if (!can.ok) {
        // Can't swap it in place: show the new app in Finder so it can be dragged to Applications.
        shell.showItemInFolder(newApp);
        return { ok: true, action: can.reason === 'translocated' ? 'mac-move' : 'mac-manual' };
      }
      mu.scheduleSwap({ newApp, bundle, log: path.join(app.getPath('temp'), 'razposlji-update.log') });
      setTimeout(() => app.quit(), 600);
      return { ok: true, action: 'mac-restart' };
    }
    shell.showItemInFolder(dest);
    return { ok: true, action: 'folder' };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});
ipcMain.handle('update:page', (_e, url) => shell.openExternal(url));

// ---------- pictures placed in the email preview ----------
const layoutFile = () => path.join(app.getPath('userData'), 'layout.json');
ipcMain.handle('layout:get', () => { try { return JSON.parse(fs.readFileSync(layoutFile(), 'utf8')); } catch { return []; } });
ipcMain.handle('layout:set', (_e, list) => { fs.writeFileSync(layoutFile(), JSON.stringify(list || [])); return true; });

// ---------- IKC events ----------
const eventsFile = () => path.join(app.getPath('userData'), 'events.json');
async function toDataUrl(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) return '';
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 800 * 1024) return '';
    const type = (res.headers.get('content-type') || 'image/jpeg').split(';')[0];
    return `data:${type};base64,${buf.toString('base64')}`;
  } catch { return ''; }
}
ipcMain.handle('events:cached', () => {
  try { return JSON.parse(fs.readFileSync(eventsFile(), 'utf8')); } catch { return null; }
});
ipcMain.handle('events:update', async () => {
  try {
    const res = await fetch(process.env.RZ_EVENTS_URL || EVENTS_URL, { headers: { 'User-Agent': 'Razposlji/1.0 (IKC Sentjur)' }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const events = parseEvents(parseHtml(await res.text()), EVENTS_URL);
    if (!events.length) throw new Error('no events found on the page');
    const queue = [...events];
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let e; (e = queue.shift());) e.imageData = e.image ? await toDataUrl(e.image) : '';
    }));
    const out = { fetchedAt: new Date().toISOString(), source: EVENTS_URL, events };
    fs.writeFileSync(eventsFile(), JSON.stringify(out));
    return out;
  } catch (e) {
    return { error: e.message };
  }
});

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
  job.onTokenRefresh = (rt) => { const x = loadSettings(); x.ms.refreshToken = rt; saveSettings(x); };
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
