'use strict';
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const state = {
  settings: null,
  file: '', columns: [], rows: [], include: [],
  cols: { email: '', phone: '', name: '' },
  attachments: [],
  pv: 0,
  running: false,
  results: [],
  lastField: null,
  sentOnce: false,
  chips: { mail: null, phone: null },
  smtpMsg: null, phoneMsg: null,
  progress: null,
  events: [], evFetchedAt: '', evSel: new Set(), evLoading: false, evError: '',
  msMsg: null,
};

// ---------- language ----------
function setLang(lang, save = true) {
  I18N.lang = lang === 'en' ? 'en' : 'sl';
  $$('.lang button').forEach((b) => b.classList.toggle('on', b.dataset.lang === I18N.lang));
  I18N.apply();
  rerenderAll();
  if (save && state.settings) { state.settings.lang = I18N.lang; persist(); }
}
$$('.lang button').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));

function rerenderAll() {
  if (state.settings) $('#secureNote').textContent = t(state.settings.encrypted
    ? 'Passwords are stored encrypted with your system keychain.'
    : 'Note: this system has no keychain available, so passwords are stored in plain text in the app settings file.');
  renderMailMode();
  renderSmsMode();
  renderUpdate();
  renderChips();
  renderResultMsg('#msResult', state.msMsg);
  renderEvents();
  renderResultMsg('#smtpResult', state.smtpMsg);
  renderResultMsg('#phoneResult', state.phoneMsg);
  renderFileName();
  if (state.rows.length) { renderMapping(); renderContacts(); renderPlaceholders(); }
  renderAttachments();
  renderPreview();
  renderSummary();
  renderLog();
  renderProgressText();
}

// ---------- navigation ----------
function show(view) {
  $$('nav button').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
  if (view === 'message') renderPreview();
  if (view === 'send') renderSummary();
}
$$('nav button').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));

// ---------- settings ----------
const S = {
  smtpHost: ['smtp', 'host'], smtpPort: ['smtp', 'port'], smtpUser: ['smtp', 'user'], smtpPass: ['smtp', 'pass'],
  smtpFromName: ['smtp', 'fromName'], smtpFromAddress: ['smtp', 'fromAddress'], smtpReplyTo: ['smtp', 'replyTo'],
  smsAddress: ['sms', 'address'], smsUser: ['sms', 'user'], smsPass: ['sms', 'pass'],
  smsCloudUser: ['sms', 'cloudUser'], smsCloudPass: ['sms', 'cloudPass'],
};
function fillSettingsForm() {
  const s = state.settings;
  for (const [id, [a, b]] of Object.entries(S)) $('#' + id).value = s[a][b] ?? '';
  $('#smtpSelfSigned').checked = !!s.smtp.allowSelfSigned;
  $('#countryCode').value = s.countryCode;
  $('#emailDelay').value = s.emailDelayMs / 1000;
  $('#smsDelay').value = s.smsDelayMs / 1000;
  $('#testEmail').value = s.testEmail || s.smtp.fromAddress || '';
  $('#testPhone').value = s.testPhone || '';
  $('#msClientId').value = s.ms.clientId || ''; $('#msTenant').value = s.ms.tenant && s.ms.tenant !== 'organizations' ? s.ms.tenant : '';
  if (!s.ms.clientId) $('#msAdmin').open = true;
  const L = s.emailLook;
  $('#lookDesign').checked = !!L.design; $('#lookImages').checked = !!L.inlineImages;
  $('#lookFooter').value = L.footer || ''; $('#lookOptOut').value = L.optOut || ''; $('#lookButton').value = L.buttonWord || '';
  $('#lookEvTitle').value = L.eventsTitle || ''; $('#lookEvLink').value = L.eventsLinkText || '';
}
function readSettingsForm() {
  const s = state.settings;
  for (const [id, [a, b]] of Object.entries(S)) s[a][b] = $('#' + id).value.trim();
  s.smtp.port = Number(s.smtp.port) || 587;
  s.smtp.allowSelfSigned = $('#smtpSelfSigned').checked;
  s.countryCode = $('#countryCode').value.replace(/\D/g, '') || '386';
  s.emailDelayMs = Math.max(0, Number($('#emailDelay').value) || 0) * 1000;
  s.smsDelayMs = Math.max(0, Number($('#smsDelay').value) || 0) * 1000;
  s.emailLook = {
    design: $('#lookDesign').checked, inlineImages: $('#lookImages').checked,
    footer: $('#lookFooter').value, optOut: $('#lookOptOut').value.trim(), buttonWord: $('#lookButton').value.trim(),
    eventsTitle: $('#lookEvTitle').value.trim(), eventsLinkText: $('#lookEvLink').value.trim(),
  };
  s.ms = { ...s.ms, clientId: $('#msClientId').value.trim(), tenant: $('#msTenant').value.trim() || 'organizations' };
  return s;
}
async function persist() {
  readSettingsForm();
  const s = state.settings;
  s.lang = I18N.lang;
  s.draft = {
    subject: $('#subject').value, body: $('#body').value, smsText: $('#smsText').value,
    channels: { email: $('#chEmail').checked, sms: $('#chSms').checked },
    events: [...state.evSel],
  };
  s.testEmail = $('#testEmail').value.trim();
  s.testPhone = $('#testPhone').value.trim();
  const { encrypted, ...toSave } = s;
  await window.api.saveSettings(toSave);
}
$('#smtpPreset').addEventListener('change', (e) => {
  if (!e.target.value) return;
  const [h, p] = e.target.value.split('|');
  $('#smtpHost').value = h; $('#smtpPort').value = p;
});
['#lookDesign', '#lookImages', '#lookFooter', '#lookOptOut', '#lookButton', '#lookEvTitle', '#lookEvLink'].forEach((id) =>
  $(id).addEventListener('input', () => { readSettingsForm(); renderPreview(); scheduleSave(); }));
$('#btnSaveSettings').addEventListener('click', async () => {
  await persist();
  $('#saveResult').textContent = t('Saved'); $('#saveResult').className = 'ok';
});

// msg = { ok, key, vars } or { busy, key }
function renderResultMsg(sel, msg) {
  const el = $(sel);
  if (!msg) { el.textContent = ''; return; }
  el.textContent = t(msg.key, msg.vars);
  el.className = msg.busy ? '' : msg.ok ? 'ok' : 'err';
}
function renderChips() {
  const c = state.chips;
  const one = (id, v, okKey, badKey, idleKey) => {
    const el = $(id);
    el.className = 'chip' + (v ? (v.ok ? ' ok' : ' bad') : '');
    el.lastChild.textContent = t(v ? (v.ok ? okKey : badKey) : idleKey);
    el.title = v && v.error ? v.error : '';
  };
  one('#chipMail', c.mail, 'Email: connected', 'Email: problem', 'Email: not tested');
  one('#chipPhone', c.phone, 'Phone: connected', 'Phone: problem', 'Phone: not tested');
}
// ---------- phone: same Wi-Fi or through the internet ----------
function smsReady() { const m = state.settings.sms; return m.mode === 'cloud' ? !!(m.cloudUser && m.cloudPass) : !!m.address; }
function renderSmsMode() {
  if (!state.settings) return;
  const cloud = state.settings.sms.mode === 'cloud';
  $$('#smsMode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === (cloud ? 'cloud' : 'local')));
  $$('.smsLocal').forEach((el) => el.classList.toggle('hidden', cloud));
  $$('.smsCloud').forEach((el) => el.classList.toggle('hidden', !cloud));
  $('#smsModeHint').textContent = t(cloud
    ? 'Messages go through the gateway’s relay server (sms-gate.app), so the phone can be on any network.'
    : 'Messages go straight from this computer to the phone. Nothing passes through other servers.');
}
$$('#smsMode button').forEach((b) => b.addEventListener('click', () => {
  state.settings.sms.mode = b.dataset.mode; state.phoneMsg = null; state.chips.phone = null;
  renderSmsMode(); renderResultMsg('#phoneResult', null); renderChips(); persist();
}));
function phoneMsg(r) {
  if (r.ok && r.devices) return { ok: true, key: '✓ Connected. Phones on this account: %{n}', vars: { n: r.devices } };
  if (r.ok) return { ok: true, key: '✓ Phone is ready' };
  if (r.code === 'nodevice') return { ok: false, key: 'The account works, but no phone is connected. Open the app on the phone and tap Online.' };
  if (r.code === 'auth') return { ok: false, key: 'Phone answered but the username/password is wrong.' };
  if (r.code === 'http') return { ok: false, key: 'Phone answered with HTTP %{status}', vars: { status: r.status } };
  return { ok: false, key: 'Could not reach the phone. Is it on the same Wi-Fi and is "Local server" switched on? (%{info})', vars: { info: r.info } };
}
$('#btnTestSmtp').addEventListener('click', async () => {
  const smtp = readSettingsForm().smtp;
  if (!smtp.host) { state.smtpMsg = { ok: false, key: 'Enter the server first.' }; return renderResultMsg('#smtpResult', state.smtpMsg); }
  state.smtpMsg = { busy: true, key: 'Connecting…' }; renderResultMsg('#smtpResult', state.smtpMsg);
  const r = await window.api.testSmtp(smtp);
  state.smtpMsg = r.ok ? { ok: true, key: '✓ Connected and signed in' } : { ok: false, key: 'Email server says: %{err}', vars: { err: r.error } };
  state.chips.mail = { ok: r.ok, error: r.error };
  renderResultMsg('#smtpResult', state.smtpMsg); renderChips();
  if (r.ok) persist();
});
$('#btnTestPhone').addEventListener('click', async () => {
  const sms = readSettingsForm().sms;
  if (sms.mode === 'cloud' ? !(sms.cloudUser && sms.cloudPass) : !sms.address) { state.phoneMsg = { ok: false, key: sms.mode === 'cloud' ? 'Enter the username and password first.' : 'Enter the phone address first.' }; return renderResultMsg('#phoneResult', state.phoneMsg); }
  state.phoneMsg = { busy: true, key: 'Contacting phone…' }; renderResultMsg('#phoneResult', state.phoneMsg);
  const r = await window.api.testPhone(sms);
  state.phoneMsg = phoneMsg(r);
  state.chips.phone = { ok: r.ok, error: r.ok ? '' : t(state.phoneMsg.key, state.phoneMsg.vars) };
  renderResultMsg('#phoneResult', state.phoneMsg); renderChips();
  if (r.ok) persist();
});

// ---------- work email: Microsoft 365 or SMTP ----------
function renderMailMode() {
  if (!state.settings) return;
  const mode = state.settings.mailMode === 'smtp' ? 'smtp' : 'microsoft';
  $$('#mailMode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
  $('#msBox').classList.toggle('hidden', mode !== 'microsoft');
  $('#smtpBox').classList.toggle('hidden', mode !== 'smtp');
  const ms = state.settings.ms;
  const on = !!(ms.signedIn && ms.account);
  $('#msAcct').className = 'msacct' + (on ? ' on' : '');
  $('#msAcct').innerHTML = '<span class="dot"></span>' + (on
    ? `<span>${esc(t('Signed in as'))} <b>${esc(ms.account.name || '')}</b> &lt;${esc(ms.account.email)}&gt;</span>`
    : `<span>${esc(t('Not signed in. Click “Sign in with Microsoft 365” and log in with your work account.'))}</span>`);
  $('#btnMsLogout').classList.toggle('hidden', !on);
  $('#btnMsTest').classList.toggle('hidden', !on);
  $('#btnMsLogin').textContent = t(on ? 'Sign in with another account' : 'Sign in with Microsoft 365');
  if (mode === 'microsoft') state.chips.mail = on ? (state.chips.mail && state.chips.mail.ok === false ? state.chips.mail : { ok: true }) : null;
}
$$('#mailMode button').forEach((b) => b.addEventListener('click', () => {
  state.settings.mailMode = b.dataset.mode;
  if (b.dataset.mode === 'smtp') state.chips.mail = null;
  renderMailMode(); renderChips(); renderSummary(); persist();
}));
function msErrorMsg(r) {
  if (r.code === 'no_client_id') return { ok: false, key: 'Enter the Application (client) ID first (ask your IT administrator).' };
  if (r.code === 'timeout') return { ok: false, key: 'Sign-in timed out. Try again.' };
  if (r.code === 'access_denied') return { ok: false, key: 'Sign-in was cancelled.' };
  return { ok: false, key: 'Microsoft says: %{err}', vars: { err: r.error } };
}
$('#btnMsLogin').addEventListener('click', async () => {
  readSettingsForm();
  const { clientId, tenant } = state.settings.ms;
  if (!clientId) { $('#msAdmin').open = true; state.msMsg = msErrorMsg({ code: 'no_client_id' }); return renderResultMsg('#msResult', state.msMsg); }
  state.msMsg = { busy: true, key: 'Finish signing in in the browser window that just opened…' }; renderResultMsg('#msResult', state.msMsg);
  $('#btnMsLogin').disabled = true;
  const r = await window.api.msLogin({ clientId, tenant });
  $('#btnMsLogin').disabled = false;
  if (r.ok) {
    state.settings.ms = { ...state.settings.ms, account: r.account, signedIn: true };
    state.settings.mailMode = 'microsoft';
    state.msMsg = { ok: true, key: '✓ Signed in. Emails will be sent from %{email}.', vars: { email: r.account.email } };
    state.chips.mail = { ok: true };
  } else state.msMsg = msErrorMsg(r);
  renderMailMode(); renderChips(); renderResultMsg('#msResult', state.msMsg); renderSummary();
});
$('#btnMsTest').addEventListener('click', async () => {
  state.msMsg = { busy: true, key: 'Connecting…' }; renderResultMsg('#msResult', state.msMsg);
  const r = await window.api.msTest();
  state.msMsg = r.ok ? { ok: true, key: '✓ Connected and signed in' } : msErrorMsg(r);
  state.chips.mail = { ok: r.ok, error: r.error };
  renderChips(); renderResultMsg('#msResult', state.msMsg);
});
$('#btnMsLogout').addEventListener('click', async () => {
  await window.api.msLogout();
  state.settings.ms = { ...state.settings.ms, account: null, signedIn: false };
  state.msMsg = null; state.chips.mail = null;
  renderMailMode(); renderChips(); renderResultMsg('#msResult', null); renderSummary();
});
function mailReady() {
  const s = state.settings;
  return s.mailMode === 'smtp' ? !!s.smtp.host : !!(s.ms.signedIn && s.ms.account);
}

// ---------- IKC events ----------
const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function upcoming() { const today = localDate(); return state.events.filter((e) => !e.date || e.date >= today); }
function selectedEvents() { return upcoming().filter((e) => state.evSel.has(e.id)); }
function selectNext30() {
  const until = localDate(new Date(Date.now() + 30 * 864e5));
  state.evSel = new Set(upcoming().filter((e) => !e.cancelled && e.date && e.date <= until).map((e) => e.id));
}
function applyEvents(data, keepSel) {
  state.events = data.events || []; state.evFetchedAt = data.fetchedAt || ''; state.evError = '';
  const ids = new Set(state.events.map((e) => e.id));
  if (keepSel && keepSel.length) state.evSel = new Set(keepSel.filter((id) => ids.has(id)));
  else if (!keepSel) state.evSel = new Set([...state.evSel].filter((id) => ids.has(id)));
  if (!state.evSel.size && !(keepSel && keepSel.length === 0 && state.settings.draft.eventsChosen)) selectNext30();
}
async function updateEvents() {
  state.evLoading = true; renderEvents();
  const r = await window.api.eventsUpdate();
  state.evLoading = false;
  if (r.error) state.evError = r.error; else applyEvents(r);
  renderEvents(); renderPreview(); scheduleSave();
}
function fmtStamp(iso) {
  const d = new Date(iso);
  return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function renderEvents() {
  const st = $('#evStatus');
  const list = upcoming();
  st.className = 'evstatus' + (state.evError ? ' err' : '');
  st.textContent = state.evLoading ? t('Loading events from the IKC website…')
    : state.evError ? t('Could not load events: %{err}. Check the internet connection and try again.', { err: state.evError })
    : state.evFetchedAt ? t('Updated %{when} · %{n} upcoming events · %{sel} selected', { when: fmtStamp(state.evFetchedAt), n: list.length, sel: selectedEvents().length })
    : t('Not loaded yet. Click Update.');
  $('#btnEvUpdate').disabled = state.evLoading;
  $('#evList').innerHTML = list.map((e) => `<li data-id="${esc(e.id)}" class="${state.evSel.has(e.id) ? '' : 'off'}">
    <input type="checkbox" ${state.evSel.has(e.id) ? 'checked' : ''} tabindex="-1">
    ${e.imageData ? `<img src="${esc(e.imageData)}" alt="">` : '<span class="noimg"></span>'}
    <span><b>${esc(e.title)}${e.cancelled ? `<span class="badge">${esc(t('CANCELLED'))}</span>` : ''}</b>
    <small><span class="when">${esc(IkcEvents.formatWhen(e))}</span>${e.label ? ' · ' + esc(e.label) : ''}</small></span></li>`).join('');
  $$('#evList li').forEach((li) => li.addEventListener('click', () => {
    const id = li.dataset.id;
    state.evSel.has(id) ? state.evSel.delete(id) : state.evSel.add(id);
    state.settings.draft.eventsChosen = true;
    renderEvents(); renderPreview(); scheduleSave();
  }));
}
$('#btnEvUpdate').addEventListener('click', updateEvents);
$$('.evpick button').forEach((b) => b.addEventListener('click', () => {
  const k = b.dataset.ev;
  if (k === 'all') state.evSel = new Set(upcoming().filter((e) => !e.cancelled).map((e) => e.id));
  else if (k === 'none') state.evSel = new Set();
  else selectNext30();
  state.settings.draft.eventsChosen = true;
  renderEvents(); renderPreview(); scheduleSave();
}));
function eventsForEmail() {
  return selectedEvents().map((e) => ({
    title: e.title, url: e.url, when: IkcEvents.formatWhen(e), label: e.label, venue: e.venue, price: e.price, date: e.date, time: e.time,
    imageData: e.imageData || '',
  }));
}

// ---------- updates ----------
const upd = { check: null, busy: false, msg: null, progress: null };
function renderUpdate() {
  if (!state.settings) return;
  $('#updVersion').textContent = t('Version %{v}', { v: state.settings.appVersion });
  const c = upd.check;
  const st = $('#updStatus');
  st.className = c && c.newer ? 'new' : '';
  st.textContent = upd.busy && !upd.progress ? t('Checking…')
    : !c ? '' : !c.ok ? t('Could not check for updates: %{err}', { err: c.error })
    : c.newer ? t('New version %{v} is available.', { v: c.latest }) : t('You have the latest version.');
  const canInstall = c && c.ok && c.newer;
  $('#btnUpdInstall').classList.toggle('hidden', !canInstall);
  $('#btnUpdInstall').textContent = c && c.newer && !c.asset ? t('Open the download page') : t('Download and install');
  $('#btnUpdInstall').disabled = upd.busy; $('#btnUpdCheck').disabled = upd.busy;
  $('#navUpdate').textContent = canInstall ? '1' : '';
  const p = upd.progress;
  $('#updProgress').classList.toggle('hidden', !p);
  if (p) {
    const pct = p.total ? Math.round((100 * p.got) / p.total) : 0;
    $('#updBar').style.width = pct + '%';
    $('#updText').textContent = p.done ? t('Download finished.') : t('Downloading… %{pct}', { pct: pct + ' %' });
  }
  $('#updHint').textContent = upd.msg ? t(upd.msg.key, upd.msg.vars) : t('Your settings, contacts and sign-in are kept when you update.');
  $('#updHint').className = 'hint' + (upd.msg && upd.msg.err ? ' err' : '');
}
async function checkUpdate(quiet) {
  upd.busy = !quiet; if (!quiet) { upd.msg = null; renderUpdate(); }
  const r = await window.api.updateCheck();
  upd.busy = false;
  if (quiet && !r.ok) return;
  upd.check = r; renderUpdate();
}
$('#btnUpdCheck').addEventListener('click', () => checkUpdate(false));
$('#btnUpdInstall').addEventListener('click', async () => {
  const c = upd.check;
  if (!c.asset) return window.api.updatePage(c.page);
  upd.busy = true; upd.msg = null; upd.progress = { got: 0, total: c.asset.size }; renderUpdate();
  const r = await window.api.updateInstall(c.asset);
  upd.busy = false;
  if (!r.ok) { upd.progress = null; upd.msg = { key: 'Download failed: %{err}', vars: { err: r.error }, err: true }; }
  else {
    upd.progress = { ...upd.progress, done: true };
    upd.msg = { key: r.action === 'installer' ? 'The installer is starting. Razpošlji will close; follow the installer, then open Razpošlji again.'
      : r.action === 'mac-restart' ? 'Installing the update. Razpošlji closes and opens again by itself in a few seconds.'
      : r.action === 'mac-move' ? 'Razpošlji is running from Downloads or a disk image, so it can’t update itself. In the Finder window that opened, drag the new Razpošlji into Applications (choose Replace), then always open it from Applications.'
      : r.action === 'mac-manual' ? 'Razpošlji can’t replace itself here (no permission). In the Finder window that opened, drag the new Razpošlji into Applications and choose Replace.'
      : 'The download was saved; open it to install.' };
  }
  renderUpdate();
});
window.api.onUpdateProgress((p) => { if (upd.progress) { upd.progress = { ...upd.progress, ...p }; renderUpdate(); } });

// ---------- contacts ----------
$('#btnOpen').addEventListener('click', async () => {
  const r = await window.api.openContacts();
  if (!r) return;
  if (r.error) return alert(t('Could not read that file:\n%{err}', { err: r.error }));
  state.file = r.file; state.fileColumns = r.columns; state.fileRows = r.rows;
  state.sentOnce = false;
  state.cols.email = r.guess.email; state.cols.phone = r.guess.phone;
  state.cols.name = r.columns.find((c) => /^(ime|name|ime in priimek|full ?name|naziv)$/i.test(c)) || r.columns[0] || '';
  state.pv = 0;
  rebuildRows(true);
  if (!$('#chEmail').checked && !$('#chSms').checked) {
    $('#chEmail').checked = !!state.cols.email; $('#chSms').checked = !state.cols.email && !!state.cols.phone;
  }
  renderFileName(); syncChannels();
});

// ---------- recipients added by hand (with or without a spreadsheet) ----------
state.fileColumns = []; state.fileRows = []; state.extra = [];
// One person per line: name, email and/or phone, in any order, separated by commas, semicolons or tabs.
function parseManual(text) {
  const ok = [], bad = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split(/\s*[,;\t]\s*/).map((x) => x.trim()).filter(Boolean);
    let email = '', phone = '';
    const rest = [];
    for (const part of parts) {
      if (!email && Valid.isEmail(part)) email = part;
      else if (!phone && /\d{6,}/.test(part.replace(/[\s\-()./]/g, '')) && Valid.normalizePhone(part, cc()).ok) phone = part;
      else rest.push(part);
    }
    if (!email && !phone) bad.push(line); else ok.push({ name: rest.join(' '), email, phone });
  }
  return { ok, bad };
}
// The list = spreadsheet rows + people added by hand, in the spreadsheet's columns
// (columns are added when the spreadsheet has none for name, email or phone).
function rebuildRows(fresh) {
  const prevInclude = new Map(state.rows.map((r, i) => [r.__key, state.include[i]]));
  const cols = [...state.fileColumns];
  if (state.extra.length) {
    const need = (key, def) => { if (!state.cols[key] || !cols.includes(state.cols[key])) { if (!cols.includes(def)) cols.push(def); state.cols[key] = def; } };
    if (state.extra.some((x) => x.name)) need('name', 'Ime');
    if (state.extra.some((x) => x.email)) need('email', 'E-pošta');
    if (state.extra.some((x) => x.phone)) need('phone', 'Telefon');
  }
  state.columns = cols;
  const fileRows = state.fileRows.map((r, i) => ({ ...r, __row: i + 2, __key: 'f' + i }));
  const extraRows = state.extra.map((x, i) => {
    const r = {};
    for (const c of cols) r[c] = '';
    if (state.cols.name) r[state.cols.name] = x.name;
    if (state.cols.email) r[state.cols.email] = x.email;
    if (state.cols.phone) r[state.cols.phone] = x.phone;
    return { ...r, __row: '+' + (i + 1), __key: 'x' + x.id, __extra: x.id };
  });
  state.rows = [...fileRows, ...extraRows];
  state.include = state.rows.map((r) => (fresh && r.__key.startsWith('f') ? true : prevInclude.has(r.__key) ? prevInclude.get(r.__key) : true));
  renderMapping(); renderContacts(); renderPlaceholders(); renderPreview(); renderSummary();
}
function saveExtra() { state.settings.extraRecipients = state.extra; persist(); }
$('#btnAddExtra').addEventListener('click', () => {
  const { ok, bad } = parseManual($('#extraText').value);
  for (const x of ok) state.extra.push({ ...x, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6) });
  $('#extraText').value = bad.join('\n');
  $('#extraMsg').textContent = (ok.length ? t('Added: %{n}', { n: ok.length }) : '') +
    (bad.length ? ' ' + t('Not added (no valid email or phone number), fix and add again: %{n}', { n: bad.length }) : '');
  $('#extraMsg').className = 'hint' + (bad.length ? ' err' : '');
  if (ok.length) {
    if (!$('#chEmail').checked && !$('#chSms').checked) { $('#chEmail').checked = ok.some((x) => x.email); $('#chSms').checked = !ok.some((x) => x.email); syncChannels(); }
    rebuildRows(); saveExtra();
  }
});
function removeExtra(id) { state.extra = state.extra.filter((x) => x.id !== id); rebuildRows(); saveExtra(); }

function renderFileName() {
  $('#fileName').textContent = state.file
    ? t('%{file} — %{n} rows', { file: state.file.split(/[\\/]/).pop(), n: state.fileRows.length })
    : t('No file loaded');
}

function renderMapping() {
  const opts = (sel) => `<option value="">${esc(t('— none —'))}</option>` + state.columns.map((c) => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('');
  $('#colEmail').innerHTML = opts(state.cols.email);
  $('#colPhone').innerHTML = opts(state.cols.phone);
  $('#colName').innerHTML = opts(state.cols.name);
  $('#mapping').classList.remove('hidden');
}
['Email', 'Phone', 'Name'].forEach((k) => $('#col' + k).addEventListener('change', (e) => {
  state.cols[k.toLowerCase()] = e.target.value; renderContacts();
}));

function cc() { return state.settings?.countryCode || '386'; }
function emailOk(r) { return Valid.isEmail(r[state.cols.email]); }
function phoneOk(r) { return Valid.normalizePhone(r[state.cols.phone], cc()).ok; }

function renderContacts() {
  const has = state.rows.length > 0;
  $('#tableWrap').classList.toggle('hidden', !has);
  $('#emptyContacts').classList.toggle('hidden', has);
  if (!has) return;
  const head = '<thead><tr><th><input type="checkbox" id="chkAll" ' + (state.include.every(Boolean) ? 'checked' : '') + '></th><th>#</th>' +
    state.columns.map((c) => `<th>${esc(c)}</th>`).join('') + '</tr></thead>';
  const body = state.rows.map((r, i) => {
    const cells = state.columns.map((c) => {
      let bad = false;
      if (c === state.cols.email && r[c] && !Valid.isEmail(r[c])) bad = true;
      if (c === state.cols.phone && r[c] && !Valid.normalizePhone(r[c], cc()).ok) bad = true;
      return `<td class="${bad ? 'badcell' : ''}">${esc(r[c])}</td>`;
    }).join('');
    const no = r.__extra ? `<span class="manual" title="${esc(t('Added by hand'))}">${esc(t('added'))}</span> <button class="rmx" data-x="${esc(r.__extra)}" title="${esc(t('Remove'))}">✕</button>` : esc(r.__row || i + 2);
    return `<tr class="${state.include[i] ? '' : 'off'}${r.__extra ? ' xrow' : ''}"><td><input type="checkbox" data-i="${i}" ${state.include[i] ? 'checked' : ''}></td><td>${no}</td>${cells}</tr>`;
  }).join('');
  $('#contactTable').innerHTML = head + '<tbody>' + body + '</tbody>';
  $('#chkAll').addEventListener('change', (e) => { state.include = state.include.map(() => e.target.checked); renderContacts(); });
  $$('#contactTable .rmx').forEach((b) => b.addEventListener('click', () => removeExtra(b.dataset.x)));
  $$('#contactTable tbody input').forEach((cb) => cb.addEventListener('change', (e) => {
    state.include[+e.target.dataset.i] = e.target.checked; e.target.closest('tr').classList.toggle('off', !e.target.checked); renderStats();
  }));
  renderStats();
}
function selectedRows() { return state.rows.filter((_, i) => state.include[i]); }
function renderStats() {
  const sel = selectedRows();
  const e = state.cols.email ? sel.filter(emailOk).length : 0;
  const p = state.cols.phone ? sel.filter(phoneOk).length : 0;
  const parts = [`<span class="stat">${esc(t('%{sel} of %{all} selected', { sel: sel.length, all: state.rows.length }))}</span>`];
  if (state.cols.email) parts.push(`<span class="stat ${e ? 'good' : ''}">${esc(t('Valid emails: %{n}', { n: e }))}</span>`);
  if (state.cols.email && sel.length - e) parts.push(`<span class="stat bad">${esc(t('Missing/invalid email: %{n}', { n: sel.length - e }))}</span>`);
  if (state.cols.phone) parts.push(`<span class="stat ${p ? 'good' : ''}">${esc(t('Valid phone numbers: %{n}', { n: p }))}</span>`);
  if (state.cols.phone && sel.length - p) parts.push(`<span class="stat bad">${esc(t('Missing/invalid phone: %{n}', { n: sel.length - p }))}</span>`);
  $('#contactStats').innerHTML = parts.join('');
  $('#navContacts').textContent = sel.length || '';
}

// ---------- message ----------
function renderPlaceholders() {
  $('#placeholders').innerHTML = state.columns.length
    ? state.columns.map((c) => `<button class="ph" data-c="${esc(c)}">{${esc(c)}}</button>`).join('')
    : `<span class="muted">${esc(t('Load contacts to see placeholders.'))}</span>`;
  $$('.ph').forEach((b) => b.addEventListener('mousedown', (e) => {
    e.preventDefault();
    insertAtCursor(state.lastField || $('#body'), '{' + b.dataset.c + '}');
  }));
}
['#subject', '#body', '#smsText'].forEach((id) => {
  $(id).addEventListener('focus', () => { state.lastField = $(id); });
  $(id).addEventListener('input', () => { renderPreview(); scheduleSave(); });
});
function insertAtCursor(el, text) {
  el.focus();
  const s = el.selectionStart ?? el.value.length, e = el.selectionEnd ?? el.value.length;
  el.value = el.value.slice(0, s) + text + el.value.slice(e);
  el.selectionStart = el.selectionEnd = s + text.length;
  renderPreview(); scheduleSave();
}
let saveTimer;
function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(persist, 800); }

function syncChannels() {
  $('#emailCard').classList.toggle('hidden', !$('#chEmail').checked);
  $('#eventsCard').classList.toggle('hidden', !$('#chEmail').checked);
  $('#smsCard').classList.toggle('hidden', !$('#chSms').checked);
  $('#pvMail').classList.toggle('hidden', !$('#chEmail').checked);
  $('#pvSms').classList.toggle('hidden', !$('#chSms').checked);
  renderPreview();
}
['#chEmail', '#chSms'].forEach((id) => $(id).addEventListener('change', () => { syncChannels(); scheduleSave(); }));

$('#btnAttach').addEventListener('click', async () => {
  const files = await window.api.pickAttachments();
  for (const f of files) {
    if (state.attachments.some((a) => a.path === f.path)) continue;
    if (/\.(png|jpe?g|gif|webp)$/i.test(f.name)) f.dataUrl = await window.api.imageDataUrl(f.path);
    state.attachments.push(f);
  }
  renderAttachments();
});
function fmtSize(b) { return b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.ceil(b / 1024) + ' KB'; }
function renderAttachments() {
  $('#attachList').innerHTML = state.attachments.map((a, i) => `<li class="${a.dataUrl ? 'img' : ''}" ${a.dataUrl ? `draggable="true" data-att="${i}"` : ''}>📎 ${esc(a.name)} <span class="muted">${fmtSize(a.size)}</span><button data-i="${i}" title="${esc(t('Remove'))}">✕</button></li>`).join('');
  $$('#attachList li[data-att]').forEach((li) => li.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/rz-attach', li.dataset.att); e.dataTransfer.effectAllowed = 'copy'; }));
  $$('#attachList button').forEach((b) => b.addEventListener('click', () => { state.attachments.splice(+b.dataset.i, 1); renderAttachments(); }));
  renderPreview();
}

function highlight(filled) {
  return esc(filled).replace(/\{([^{}]+)\}/g, '<mark class="missing">{$1}</mark>');
}
// ---------- email design by sections ----------
// Each section (header, text, events, footer, around the email) can get its own colour and/or
// background picture. The text is never touched; its shade (dark/light) follows the background.
let frameHtml = '';
const EDITOR_CSS = `
[data-rz]{outline:3px dashed transparent;outline-offset:-3px;transition:outline-color .1s;cursor:pointer}
[data-rz].rz-on{outline-color:rgba(50,90,139,.55)}
body.rz-drag [data-rz].rz-hot{outline-color:#c87c59}
[data-rz].rz-pan{cursor:grab}`;
const SECTIONS = ['header', 'body', 'events', 'footer', 'outer'];
const SWATCHES = ['#fbf7f1', '#ffffff', '#e6d8c5', '#929e83', '#c87c59', '#c4a66a', '#91a9c9', '#325a8b', '#8c5e65', '#2b2622'];
const DEF_IMG = { mode: 'cover', zoom: 1, fx: 0.5, fy: 0.5, tile: 220 };
const DEF_FADE = { header: 0, body: 0.65, events: 0.65, footer: 0.35, outer: 0.15 };
state.sec = { header: { logo: true }, body: {}, events: { same: true }, footer: {}, outer: {} };
state.secTab = 'body'; state.pvWidth = 'phone';
const PIC_RE = /^image\/(png|jpe?g|gif|webp)$/i;
const imgCache = new Map();
const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const lum = (h) => { const n = parseInt(h.slice(1), 16); const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
const isDark = (h) => lum(h) < 0.32;
const baseColor = (name) => state.sec[name].color || (name === 'header' ? '#fbf7f1' : EmailTpl.DEFAULT_COLOR[name]);

let layoutTimer;
function saveLayout() {
  clearTimeout(layoutTimer);
  layoutTimer = setTimeout(() => {
    const keep = {};
    for (const n of SECTIONS) { const { baked, avg, ...rest } = state.sec[n]; keep[n] = rest; }
    window.api.layoutSet({ sections: keep });
  }, 400);
}
function loadImg(src) {
  if (imgCache.has(src)) return imgCache.get(src);
  const p = new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
  imgCache.set(src, p);
  return p;
}
async function fileToDataUrl(blob) {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.9);
}
// Part of the picture to use: zoomed around the focal point; for a fixed shape (aspect) cropped to it.
function cropRect(im, b, aspect) {
  const iw = im.naturalWidth, ih = im.naturalHeight;
  let w = iw, h = ih;
  if (aspect) { if (iw / ih > aspect) w = ih * aspect; else h = iw / aspect; }
  w /= b.zoom; h /= b.zoom;
  return { x: Math.max(0, Math.min(iw - w, b.fx * iw - w / 2)), y: Math.max(0, Math.min(ih - h, b.fy * ih - h / 2)), w, h };
}
function average(c) {
  const t = document.createElement('canvas'); t.width = 1; t.height = 1;
  const g = t.getContext('2d'); g.drawImage(c, 0, 0, 1, 1);
  const [r, gg, b] = g.getImageData(0, 0, 1, 1).data; return hex(r, gg, b);
}
async function bake(name, quick) {
  const s = state.sec[name];
  if (name === 'header') return bakeHeader(quick);
  if (!s.img) { s.baked = ''; s.avg = ''; return; }
  const b = s.img;
  const im = await loadImg(b.orig);
  const r = b.mode === 'cover' ? cropRect(im, b) : { x: 0, y: 0, w: im.naturalWidth, h: im.naturalHeight };
  const maxW = quick ? 600 : (b.mode === 'tile' ? Math.min(800, b.tile * 2) : 1200);
  const k = Math.min(1, maxW / r.w);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(r.w * k)); c.height = Math.max(1, Math.round(r.h * k));
  const g = c.getContext('2d');
  g.drawImage(im, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  if (b.fade > 0) { g.globalAlpha = b.fade; g.fillStyle = baseColor(name); g.fillRect(0, 0, c.width, c.height); g.globalAlpha = 1; }
  s.avg = average(c);
  s.baked = c.toDataURL('image/jpeg', quick ? 0.7 : 0.84);
}
// The header is a picture (works in every email program): colour and/or picture, with the IKC logo
// drawn straight on it (or, if chosen, on a light panel).
async function bakeHeader(quick) {
  const s = state.sec.header;
  if (!s.color && !s.img && s.logo !== false && !s.logoPanel) { s.baked = ''; return; }
  const W = quick ? 600 : 1200, H = W * 320 / 1200;
  const logoOn = s.logo !== false;
  const panel = logoOn && s.logoPanel ? W * 420 / 1200 : 0;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = baseColor('header'); g.fillRect(0, 0, W, H);
  if (s.img) {
    const im = await loadImg(s.img.orig);
    const r = cropRect(im, s.img, (W - panel) / H);
    g.drawImage(im, r.x, r.y, r.w, r.h, panel, 0, W - panel, H);
    if (s.img.fade > 0) { g.globalAlpha = s.img.fade; g.fillStyle = baseColor('header'); g.fillRect(panel, 0, W - panel, H); g.globalAlpha = 1; }
  }
  if (logoOn) {
    if (panel) { g.fillStyle = '#fbf7f1'; g.fillRect(0, 0, panel, H); }
    const logo = await loadImg('ikc-logo.png');
    const lh = H * 230 / 320, lw = logo.naturalWidth * lh / logo.naturalHeight;
    const x = panel ? (panel - lw) / 2 : W * 70 / 1200;
    g.drawImage(logo, x, (H - lh) / 2, lw, lh);
  }
  s.baked = c.toDataURL('image/jpeg', quick ? 0.75 : 0.9);
}
// What a section looks like in the email (events can simply follow the text section).
function sectionSpec(name) {
  const s = state.sec[name];
  if (name === 'events' && s.same) return sectionSpec('body');
  const color = s.img && s.avg ? s.avg : baseColor(name);
  const spec = { color, dark: isDark(color) };
  if (s.img && s.baked) Object.assign(spec, { src: s.baked, mode: s.img.mode, tile: s.img.tile });
  return spec;
}
function sectionsForEmail() { const o = {}; for (const n of ['outer', 'body', 'events', 'footer']) o[n] = sectionSpec(n); return o; }
function headerForEmail() { return state.sec.header.baked || ''; }
async function editSection(name, patch, quick) {
  const s = state.sec[name];
  if (name === 'events' && s.same && !('same' in patch)) {
    // start the events section from the text section's look
    const b = state.sec.body;
    Object.assign(s, { color: b.color, img: b.img ? { ...b.img } : undefined });
    s.same = false;
  }
  Object.assign(s, patch);
  if (patch.img === null) delete s.img;
  await bake(name, quick);
  if (quick) return liveSection(name);
  if (name === 'body' && state.sec.events.same) await bake('events');
  saveLayout(); renderSecPanel(); renderPreview(); renderSummary();
}
async function setSectionPicture(name, dataUrl, fileName) {
  state.secTab = name;
  await editSection(name, { img: { ...DEF_IMG, fade: DEF_FADE[name], orig: dataUrl, name: fileName } });
}
// Update a section inside the preview without reloading it (while dragging or sliding).
function liveSection(name) {
  let d; try { d = $('#pvFrame').contentDocument; } catch { return; }
  if (!d) return;
  if (name === 'header') { const im = d.querySelector('[data-rz="header"] img'); if (im && state.sec.header.baked) im.src = state.sec.header.baked; return; }
  const spec = sectionSpec(name);
  d.querySelectorAll(`[data-rz="${name}"]`).forEach((el) => {
    if (spec.src) el.style.backgroundImage = `url('${spec.src}')`;
    if (spec.mode === 'tile') el.style.backgroundSize = `${spec.tile}px auto`;
    el.setAttribute('bgcolor', spec.color);
  });
}

const SEC_LABEL = { header: 'Header', body: 'Text', events: 'Events', footer: 'Footer', outer: 'Around' };
function renderSecPanel() {
  const n = state.secTab, s = state.sec[n];
  $('#secTabs').innerHTML = SECTIONS.map((k) => `<button data-s="${k}" class="${k === n ? 'on' : ''}">${esc(t(SEC_LABEL[k]))}</button>`).join('');
  $$('#secTabs button').forEach((b) => b.addEventListener('click', () => { state.secTab = b.dataset.s; renderSecPanel(); markSection(); }));
  const same = n === 'events' && s.same;
  $('#secSameRow').classList.toggle('hidden', n !== 'events');
  $('#secSame').checked = !!same;
  $('#secLogoRow').classList.toggle('hidden', n !== 'header');
  $('#secLogo').checked = s.logo !== false;
  $('#secLogoPanel').checked = !!s.logoPanel;
  $('#secLogoPanelRow').classList.toggle('hidden', n !== 'header' || s.logo === false);
  $('#secBody').classList.toggle('dim', same);
  const cur = (s.color || '').toLowerCase();
  $('#secSwatches').innerHTML = SWATCHES.map((c) => `<button class="sw${c === cur ? ' on' : ''}" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('');
  $$('#secSwatches .sw').forEach((b) => b.addEventListener('click', () => editSection(n, { color: b.dataset.c })));
  $('#secColor').value = s.color || baseColor(n);
  const img = s.img;
  $('#bgEmpty').classList.toggle('hidden', !!img);
  $('#bgEdit').classList.toggle('hidden', !img);
  $('#bgModeWrap').classList.toggle('hidden', n === 'header');
  if (!img) return;
  $('#bgThumb').src = (n === 'header' ? s.baked : s.baked) || img.orig;
  $$('#bgMode button').forEach((x) => x.classList.toggle('on', x.dataset.m === img.mode));
  $('#bgZoomRow').classList.toggle('hidden', img.mode !== 'cover');
  $('#bgTileRow').classList.toggle('hidden', img.mode !== 'tile');
  renderSecValues();
}
function renderSecValues() {
  const img = state.sec[state.secTab].img; if (!img) return;
  $('#bgZoom').value = Math.round(img.zoom * 100); $('#bgZoomVal').textContent = Math.round(img.zoom * 100) + ' %';
  $('#bgTile').value = img.tile; $('#bgTileVal').textContent = img.tile + ' px';
  $('#bgFade').value = Math.round(img.fade * 100); $('#bgFadeVal').textContent = Math.round(img.fade * 100) + ' %';
}
function markSection() {
  let d; try { d = $('#pvFrame').contentDocument; } catch { return; }
  if (!d) return;
  d.querySelectorAll('[data-rz]').forEach((el) => el.classList.toggle('rz-on', el.dataset.rz === state.secTab));
}
const imgPatch = (p) => ({ img: { ...state.sec[state.secTab].img, ...p } });
$('#secSame').addEventListener('change', (e) => editSection('events', { same: e.target.checked }));
$('#secLogo').addEventListener('change', (e) => editSection('header', { logo: e.target.checked }));
$('#secLogoPanel').addEventListener('change', (e) => editSection('header', { logoPanel: e.target.checked }));
$('#secColor').addEventListener('input', (e) => editSection(state.secTab, { color: e.target.value }, true));
$('#secColor').addEventListener('change', (e) => editSection(state.secTab, { color: e.target.value }));
$('#secReset').addEventListener('click', () => {
  const n = state.secTab;
  state.sec[n] = n === 'header' ? { logo: true } : n === 'events' ? { same: true } : {};
  bake(n).then(() => { saveLayout(); renderSecPanel(); renderPreview(); renderSummary(); });
});
$$('#bgMode button').forEach((x) => x.addEventListener('click', () => editSection(state.secTab, imgPatch({ mode: x.dataset.m }))));
const slider = (id, key, f) => {
  $(id).addEventListener('input', (e) => editSection(state.secTab, imgPatch({ [key]: f(+e.target.value) }), true).then(renderSecValues));
  $(id).addEventListener('change', (e) => editSection(state.secTab, imgPatch({ [key]: f(+e.target.value) })));
};
slider('#bgZoom', 'zoom', (v) => v / 100);
slider('#bgTile', 'tile', (v) => v);
slider('#bgFade', 'fade', (v) => v / 100);
$('#bgRemove').addEventListener('click', () => editSection(state.secTab, { img: null }));
$('#bgPick').addEventListener('click', () => $('#bgFile').click());
$('#bgFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (f && PIC_RE.test(f.type)) setSectionPicture(state.secTab, await fileToDataUrl(f), f.name);
});

function renderEmailFrame(subject, body, row) {
  const L = state.settings ? state.settings.emailLook : { design: true };
  const inline = L.design && L.inlineImages ? state.attachments.filter((a) => a.dataUrl) : [];
  const others = state.attachments.filter((a) => !inline.includes(a));
  const html = EmailTpl.render({
    design: L.design, subject: subject || t('(no subject)'), text: body || t('Your email text will appear here.'),
    headerSrc: headerForEmail() || 'email-header.png', images: inline.map((a) => ({ src: a.dataUrl, alt: a.name })),
    footer: Tpl.fill(L.footer || '', row), optOut: L.optOut, buttonWord: L.buttonWord,
    events: eventsForEmail().map((e) => ({ ...e, imageSrc: L.design ? e.imageData : '' })),
    eventsTitle: L.eventsTitle, eventsLink: L.eventsLinkText,
    sections: sectionsForEmail(), editor: true, editorCss: EDITOR_CSS,
  });
  $('#pvAtt').textContent = others.length ? '📎 ' + others.map((a) => a.name).join(', ') : '';
  $('#bgPanel').classList.toggle('hidden', !L.design);
  if (html === frameHtml) return;
  frameHtml = html;
  const f = $('#pvFrame');
  f.onload = () => { try { wireEditor(f); } catch (e) { console.error(e); } };
  f.srcdoc = html;
}

function fitFrame() {
  const f = $('#pvFrame'), wrap = $('#pvWrap');
  let d; try { d = f.contentDocument; } catch { return; }
  if (!d || !d.body) return;
  // Height of the email itself (the document's scrollHeight never shrinks below the frame's height).
  const h = Math.ceil(d.body.getBoundingClientRect().height) || d.body.scrollHeight;
  f.style.height = h + 'px';
  if (state.pvWidth === 'desktop') {
    // Real size when the panel is wide enough, otherwise scaled down to fit.
    const k = Math.min(1, wrap.clientWidth / 660);
    wrap.classList.toggle('fits', k === 1);
    f.style.width = (k === 1 ? wrap.clientWidth : 660) + 'px';  // like a real mail window
    f.style.transform = k < 1 ? `scale(${k})` : '';
    wrap.style.height = Math.ceil(h * k) + 'px';
  } else { f.style.transform = ''; f.style.width = ''; wrap.style.height = ''; }
}
function setPvWidth(w) {
  state.pvWidth = w;
  $$('#pvWidth button').forEach((b) => b.classList.toggle('on', b.dataset.w === w));
  $('#pvWrap').classList.toggle('desktop', w === 'desktop');
  setTimeout(fitFrame, 30);
}
$$('#pvWidth button').forEach((b) => b.addEventListener('click', () => setPvWidth(b.dataset.w)));
new ResizeObserver(() => fitFrame()).observe($('#pvWrap'));

// Dropping a file anywhere else must not make the window open it.
['dragover', 'drop'].forEach((ev) => document.addEventListener(ev, (e) => { if (!e.target.closest || !e.target.closest('#pvWrap')) e.preventDefault(); }));

function wireEditor(f) {
  const d = f.contentDocument;
  const fit = () => fitFrame();
  new ResizeObserver(fit).observe(d.body);
  d.querySelectorAll('img').forEach((im) => im.addEventListener('load', fit));
  fit();
  markSection();
  const areaAt = (el) => { const a = el && el.closest && el.closest('[data-rz]'); return a ? a.dataset.rz : 'outer'; };
  d.querySelectorAll('[data-rz]').forEach((el) => {
    const s = state.sec[el.dataset.rz];
    const real = el.dataset.rz === 'events' && s.same ? state.sec.body : s;
    el.classList.toggle('rz-pan', !!(real.img && real.img.mode === 'cover'));
  });

  // drop a picture -> background of the section under the pointer
  const clear = () => { d.body.classList.remove('rz-drag'); d.querySelectorAll('.rz-hot').forEach((x) => x.classList.remove('rz-hot')); };
  d.addEventListener('dragover', (e) => {
    e.preventDefault();
    d.body.classList.add('rz-drag');
    const a = areaAt(e.target);
    d.querySelectorAll('[data-rz]').forEach((x) => x.classList.toggle('rz-hot', x.dataset.rz === a));
    e.dataTransfer.dropEffect = 'copy';
  });
  d.addEventListener('dragleave', (e) => { if (!e.relatedTarget) clear(); });
  d.addEventListener('drop', async (e) => {
    e.preventDefault();
    const area = areaAt(e.target);
    clear();
    const att = e.dataTransfer.getData('text/rz-attach');
    if (att !== '') { const a = state.attachments[Number(att)]; if (a && a.dataUrl) setSectionPicture(area, a.dataUrl, a.name); return; }
    const file = [...(e.dataTransfer.files || [])][0];
    if (!file) return;
    if (!PIC_RE.test(file.type)) { alert(t('That file is not a picture.')); return; }
    setSectionPicture(area, await fileToDataUrl(file), file.name);
  });

  // click a section to edit it; drag on its picture to move it; pinch / Ctrl + scroll to zoom
  d.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const area = areaAt(e.target);
    if (state.secTab !== area) { state.secTab = area; renderSecPanel(); markSection(); }
    let s = state.sec[area];
    if (area === 'events' && s.same) return;
    const b = s.img;
    if (!b || b.mode !== 'cover') return;
    e.preventDefault();
    const el = e.target.closest('[data-rz]') || d.body;
    const r = el.getBoundingClientRect();
    const sx = e.clientX, sy = e.clientY, fx0 = b.fx, fy0 = b.fy;
    let busy = false, last = null;
    const move = (ev) => {
      last = { fx: Math.max(0, Math.min(1, fx0 - (ev.clientX - sx) / (r.width * b.zoom))), fy: Math.max(0, Math.min(1, fy0 - (ev.clientY - sy) / (r.height * b.zoom))) };
      if (busy) return; busy = true;
      editSection(area, { img: { ...b, ...last } }, true).then(() => { busy = false; });
    };
    const up = () => {
      d.removeEventListener('pointermove', move); d.removeEventListener('pointerup', up);
      if (last) editSection(area, { img: { ...state.sec[area].img, ...last } });
    };
    d.addEventListener('pointermove', move); d.addEventListener('pointerup', up);
  });
  d.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    const area = areaAt(e.target); const s = state.sec[area]; const b = s.img;
    if (!b || b.mode !== 'cover' || (area === 'events' && s.same)) return;
    e.preventDefault();
    const z = Math.max(1, Math.min(4, b.zoom * Math.exp(-e.deltaY / 300)));
    state.secTab = area;
    editSection(area, { img: { ...b, zoom: z } }, true).then(() => {
      renderSecValues(); clearTimeout(wireEditor.zt);
      wireEditor.zt = setTimeout(() => editSection(area, { img: { ...state.sec[area].img } }), 250);
    });
  }, { passive: false });
}

function renderPreview() {
  const sel = selectedRows();
  const row = sel[state.pv] || {};
  $('#pvWho').textContent = sel.length ? `${state.pv + 1} / ${sel.length}` : '—';
  const subject = Tpl.fill($('#subject').value, row);
  const body = Tpl.fill($('#body').value, row);
  const sms = Tpl.fill($('#smsText').value, row);
  $('#pvTo').textContent = row[state.cols.email] || '—';
  $('#pvSubject').innerHTML = highlight(subject) || `<span class="muted">${esc(t('(no subject)'))}</span>`;
  renderEmailFrame(subject, body, row);
  const p = Valid.normalizePhone(row[state.cols.phone], cc());
  $('#pvSmsTo').textContent = t('To') + ' ' + (p.ok ? p.value : (row[state.cols.phone] || '—'));
  $('#pvSmsText').innerHTML = highlight(sms);

  const info = Tpl.smsInfo(sms);
  const raw = Tpl.smsInfo($('#smsText').value);
  $('#smsInfo').innerHTML = $('#smsText').value
    ? esc(t('%{len} characters · %{seg} SMS per person · %{enc}', { len: info.length, seg: info.segments, enc: info.encoding })) +
      (raw.encoding === 'Unicode' ? ` <span class="warnt">${esc(t(' — letters like č, š, ž switch the SMS to Unicode, which allows only 70 characters per SMS.'))}</span>` : '')
    : esc(t('Up to 160 characters fit in one SMS (70 if the text contains č, š, ž or emoji).'));

  const missing = Tpl.missingFields([$('#subject').value, $('#body').value, $('#smsText').value].join(' '), [...state.columns, 'Dogodki']);
  $('#pvMissing').classList.toggle('hidden', !missing.length || !state.columns.length);
  $('#pvMissing').textContent = missing.length ? t('No column named %{list} in your contacts. These will be sent as written.', { list: missing.map((m) => '{' + m + '}').join(', ') }) : '';
}
$('#pvPrev').addEventListener('click', () => { state.pv = Math.max(0, state.pv - 1); renderPreview(); });
$('#pvNext').addEventListener('click', () => { state.pv = Math.min(selectedRows().length - 1, state.pv + 1); renderPreview(); });

// ---------- review & send ----------
function plan() {
  const sel = selectedRows();
  const email = $('#chEmail').checked, sms = $('#chSms').checked;
  const nEmail = email ? sel.filter(emailOk).length : 0;
  const nSms = sms ? sel.filter(phoneOk).length : 0;
  const smsSeg = sms ? Math.max(1, ...sel.filter(phoneOk).map((r) => Tpl.smsInfo(Tpl.fill($('#smsText').value, r)).segments)) : 0;
  const problems = [], warnings = [];
  if (!sel.length) problems.push(t('No contacts selected. Open a contact list on the Contacts page.'));
  if (!email && !sms) problems.push(t('Choose Email, SMS or both on the Message page.'));
  if (email) {
    if (!state.cols.email) problems.push(t('Pick which column holds the email addresses (Contacts page).'));
    if (!$('#subject').value.trim()) problems.push(t('The email has no subject.'));
    if (!$('#body').value.trim()) problems.push(t('The email has no text.'));
    if (!mailReady()) problems.push(t(state.settings.mailMode === 'smtp' ? 'Email server is not set up yet (Settings).' : 'Sign in with Microsoft 365 first (Settings).'));
  }
  if (sms) {
    if (!state.cols.phone) problems.push(t('Pick which column holds the phone numbers (Contacts page).'));
    if (!$('#smsText').value.trim()) problems.push(t('The SMS has no text.'));
    if (!smsReady()) problems.push(t('Phone is not set up yet (Settings).'));
  }
  const missing = Tpl.missingFields([$('#subject').value, $('#body').value, $('#smsText').value].join(' '), [...state.columns, 'Dogodki']);
  if (missing.length && state.columns.length) warnings.push(t('Placeholder %{list} has no matching column and will be sent as written.', { list: missing.map((m) => '{' + m + '}').join(', ') }));
  if (email && sel.length - nEmail) warnings.push(t('Contacts without a valid email (skipped for email): %{n}', { n: sel.length - nEmail }));
  if (sms && sel.length - nSms) warnings.push(t('Contacts without a valid phone number (skipped for SMS): %{n}', { n: sel.length - nSms }));
  const totalMb = state.attachments.reduce((a, f) => a + f.size, 0) / 1048576;
  if (email && totalMb > 10) warnings.push(t('Attachments total %{mb} MB. Many mail servers reject emails over 10–25 MB.', { mb: totalMb.toFixed(1) }));
  const bgBytes = Object.values(sectionsForEmail()).reduce((a, b) => a + (b.src ? b.src.length * 0.75 : 0), 0) + headerForEmail().length * 0.75;
  const picMb = (bgBytes + (email ? state.attachments.reduce((a, f) => a + (f.size || 0), 0) : 0)) / 1048576;
  if (email && state.settings.mailMode !== 'smtp' && picMb > 3.2)
    warnings.push(t('Pictures in the email: %{n} (%{mb} MB). Microsoft 365 accepts up to 4 MB per email.', { n: Object.values(sectionsForEmail()).filter((x) => x.src).length + state.attachments.length, mb: picMb.toFixed(1) }));
  const secs = nEmail * state.settings.emailDelayMs / 1000 + nSms * state.settings.smsDelayMs / 1000;
  return { sel, email, sms, nEmail, nSms, smsSeg, problems, warnings, secs };
}
function fmtTime(s) {
  const sl = I18N.lang === 'sl';
  if (s < 60) return Math.round(s) + ' s';
  if (s < 3600) return Math.round(s / 60) + ' min';
  return (s / 3600).toFixed(1).replace('.', sl ? ',' : '.') + ' h';
}
function whatText(p) {
  return [p.email && p.nEmail ? I18N.plural(p.nEmail, 'email') : '', p.sms && p.nSms ? `${p.nSms} SMS` : ''].filter(Boolean).join(' + ');
}
function renderSummary() {
  if (!state.settings) return;
  readSettingsForm();
  const p = plan();
  $('#summary').innerHTML =
    `<div class="sum"><b>${p.sel.length}</b><span>${esc(t('contacts selected'))}</span></div>` +
    `<div class="sum"><b>${p.email ? p.nEmail : '—'}</b><span>${esc(t('emails to send'))}</span></div>` +
    `<div class="sum"><b>${p.sms ? p.nSms : '—'}</b><span>${esc(t('SMS to send'))}${p.smsSeg > 1 ? esc(t(' (%{n} parts each)', { n: p.smsSeg })) : ''}</span></div>` +
    `<div class="sum"><b>~${fmtTime(p.secs)}</b><span>${esc(t('estimated time with pauses'))}</span></div>`;
  $('#warnList').innerHTML = p.problems.map((x) => `<div class="bad">✕ ${esc(x)}</div>`).join('') + p.warnings.map((x) => `<div class="warn">⚠ ${esc(x)}</div>`).join('');
  const n = p.nEmail + p.nSms;
  $('#btnSend').disabled = !!p.problems.length || !n || state.running;
  renderTestButton();
  $('#btnSend').textContent = n ? t('Send') + ' ' + whatText(p) : t('Send');
}

function buildJob(rows, columns) {
  return {
    rows, columns,
    channels: { email: $('#chEmail').checked, sms: $('#chSms').checked },
    email: { subject: $('#subject').value, body: $('#body').value, attachments: state.attachments.map((a) => a.path), events: eventsForEmail(),
      sections: sectionsForEmail(), headerData: headerForEmail() || null },
    smsText: $('#smsText').value,
  };
}

function confirmBox(title, text) {
  return new Promise((resolve) => {
    $('#cfTitle').textContent = title; $('#cfText').textContent = text;
    $('#confirm').classList.remove('hidden');
    const done = (v) => { $('#confirm').classList.add('hidden'); $('#cfYes').onclick = $('#cfNo').onclick = null; resolve(v); };
    $('#cfYes').onclick = () => done(true); $('#cfNo').onclick = () => done(false);
  });
}

// Progress text is kept as data so it can be re-translated.
function renderProgressText() {
  const pr = state.progress;
  if (!pr) return;
  let s;
  if (pr.kind === 'busy') s = t(pr.key);
  else if (pr.kind === 'count') s = `${pr.done} / ${pr.total}`;
  else {
    s = (pr.at ? pr.at + ' · ' : '') + t(pr.cancelled ? 'Stopped. ' : pr.isTest ? 'Test done. ' : 'Done. ') +
      t('%{sent} sent, %{failed} failed, %{skipped} skipped', pr.counts) + (pr.isTest ? t(' — check your inbox and phone.') : '');
    if (pr.saved) s += t(' · report saved');
  }
  $('#progressText').textContent = s;
}
function detailText(ev) {
  const d = ev.detail || '';
  const m = d.match(/^queued on phone, id (.+)$/);
  if (m) return t('queued on phone, id %{id}', { id: m[1] });
  return t(d);
}
function logRow(ev) {
  const tr = document.createElement('tr');
  tr.innerHTML = `<td>${ev.row}</td><td>${esc(ev.who)}</td><td>${ev.channel === 'email' ? esc(t('Email')) : 'SMS'}</td><td>${esc(ev.to)}</td>` +
    `<td><span class="st ${ev.status}">${esc(t(ev.status))}</span></td><td class="detail">${esc(detailText(ev))}</td>`;
  return tr;
}
function renderLog() {
  const tb = $('#logTable tbody');
  tb.innerHTML = '';
  for (const ev of state.results) tb.prepend(logRow(ev));
}

async function run(job, isTest) {
  await persist();
  state.running = true; state.results = [];
  renderLog();
  $('#logWrap').classList.remove('hidden');
  $('#progress').classList.remove('hidden');
  $('#progressBar').style.width = '0';
  state.progress = { kind: 'busy', key: isTest ? 'Sending test…' : 'Starting…' }; renderProgressText();
  $('#btnCancel').classList.toggle('hidden', isTest);
  $('#btnExport').classList.add('hidden');
  renderSummary();
  const out = await window.api.start({ ...job, lang: I18N.lang });
  state.running = false;
  $('#btnCancel').classList.add('hidden');
  if (out.error) { alert(out.error); renderSummary(); return; }
  const r = out.results;
  const c = (s) => r.filter((x) => x.status === s).length;
  $('#progressBar').style.width = '100%';
  state.progress = { kind: 'end', at: new Date().toLocaleTimeString('sl-SI'), isTest, cancelled: out.cancelled, counts: { sent: c('sent') + c('test'), failed: c('failed'), skipped: c('skipped') } };
  renderProgressText();
  if (!isTest) $('#btnExport').classList.remove('hidden');
  renderSummary();
}

window.api.onProgress((ev) => {
  state.results.push(ev);
  $('#progressBar').style.width = (100 * ev.done / ev.total) + '%';
  state.progress = { kind: 'count', done: ev.done, total: ev.total }; renderProgressText();
  $('#logTable tbody').prepend(logRow(ev));
});

// The test only needs what it sends: each ticked channel that is set up and has text,
// plus your own address/number. No contact list is needed (contact 1 is used if there is one).
function testPlan() {
  const me = $('#testEmail').value.trim(), myPhone = $('#testPhone').value.trim();
  const why = [];
  let email = $('#chEmail').checked, sms = $('#chSms').checked;
  if (email) {
    if (!mailReady()) { email = false; why.push(t(state.settings.mailMode === 'smtp' ? 'Email is not set up yet, so the test sends SMS only.' : 'You are not signed in to Microsoft 365 yet, so the test sends SMS only.')); }
    else if (!$('#subject').value.trim() || !$('#body').value.trim()) { email = false; why.push(t('The email has no subject or text yet.')); }
    else if (!Valid.isEmail(me)) { email = false; why.push(t('Enter your own email under “My email” to test the email.')); }
  }
  if (sms) {
    if (!smsReady()) { sms = false; why.push(t('Phone is not set up yet (Settings).')); }
    else if (!$('#smsText').value.trim()) { sms = false; why.push(t('The SMS has no text yet.')); }
    else if (!Valid.normalizePhone(myPhone, cc()).ok) { sms = false; why.push(t('Enter your own number under “My phone” to test the SMS.')); }
  }
  if (!$('#chEmail').checked && !$('#chSms').checked) why.push(t('Choose Email, SMS or both on the Message page.'));
  return { email, sms, me, myPhone, why };
}
function renderTestButton() {
  const tp = testPlan();
  const what = [tp.email && t('Email'), tp.sms && 'SMS'].filter(Boolean).join(' + ');
  $('#btnTest').disabled = state.running || !(tp.email || tp.sms);
  $('#btnTest').textContent = what ? t('Send test: %{what}', { what }) : t('Send test');
  $('#testWhy').textContent = tp.why.join(' ');
}
['#testEmail', '#testPhone'].forEach((id) => $(id).addEventListener('input', () => { renderTestButton(); scheduleSave(); }));
$('#btnTest').addEventListener('click', async () => {
  const tp = testPlan();
  if (!tp.email && !tp.sms) return;
  const row = { ...(selectedRows()[0] || {}), __email: tp.me, __phone: tp.myPhone };
  const job = buildJob([row], { email: '__email', phone: '__phone', name: state.cols.name });
  job.channels = { email: tp.email, sms: tp.sms };
  job.email.subject = '[TEST] ' + job.email.subject;
  await run(job, true);
});

$('#btnSend').addEventListener('click', async () => {
  const p = plan();
  const again = state.sentOnce ? t('You already sent to this list in this session — everyone will get it a second time. ') : '';
  const ok = await confirmBox(t('Send %{what}?', { what: whatText(p) }),
    again + t('This sends to %{n} contacts and takes about %{time}. Keep the app open (and the phone on Wi-Fi) until it finishes. You can stop at any time.', { n: p.sel.length, time: fmtTime(p.secs) }));
  if (!ok) return;
  await run(buildJob(p.sel, { ...state.cols }), false);
  state.sentOnce = true;
});
$('#btnCancel').addEventListener('click', () => { window.api.cancel(); state.progress = { kind: 'busy', key: 'Stopping after the current message…' }; renderProgressText(); });
$('#btnExport').addEventListener('click', async () => {
  const path = await window.api.exportLog(state.results.map((r) => ({ ...r, status: t(r.status), detail: detailText(r), channel: r.channel === 'email' ? t('Email') : 'SMS' })), I18N.lang);
  if (path && state.progress) { state.progress.saved = true; renderProgressText(); }
});

// ---------- start ----------
(async () => {
  state.settings = await window.api.loadSettings();
  fillSettingsForm();
  const d = state.settings.draft;
  $('#subject').value = d.subject; $('#body').value = d.body; $('#smsText').value = d.smsText;
  $('#chEmail').checked = d.channels.email; $('#chSms').checked = d.channels.sms;
  state.extra = Array.isArray(state.settings.extraRecipients) ? state.settings.extraRecipients : [];
  if (state.extra.length) rebuildRows();
  const lay = await window.api.layoutGet();
  if (lay && lay.sections) for (const n of SECTIONS) { if (lay.sections[n]) state.sec[n] = lay.sections[n]; }
  else if (lay && lay.bg) { // earlier version: one background behind the text and one around the email
    if (lay.bg.card) state.sec.body.img = lay.bg.card;
    if (lay.bg.outer) state.sec.outer.img = lay.bg.outer;
  }
  for (const n of SECTIONS) await bake(n);
  setPvWidth($('#pvWrap').clientWidth >= 600 ? 'desktop' : 'phone');
  renderSecPanel();
  setLang(state.settings.lang || 'sl', false);
  syncChannels();
  const cached = await window.api.eventsCached();
  if (cached && cached.events) { applyEvents(cached, d.events || []); renderEvents(); renderPreview(); }
  if (!cached || Date.now() - new Date(cached.fetchedAt).getTime() > 6 * 3600e3) updateEvents();
  if (!mailReady() && !smsReady()) show('settings');
  setTimeout(() => checkUpdate(true), 3000);
})();
