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
function phoneMsg(r) {
  if (r.ok) return { ok: true, key: '✓ Phone is ready' };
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
  if (!sms.address) { state.phoneMsg = { ok: false, key: 'Enter the phone address first.' }; return renderResultMsg('#phoneResult', state.phoneMsg); }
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
      : r.action === 'dmg' ? 'The new version has opened. Quit Razpošlji, drag the new Razpošlji onto Applications and choose Replace, then open it again.'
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
  state.file = r.file; state.columns = r.columns; state.rows = r.rows;
  state.include = r.rows.map(() => true);
  state.sentOnce = false;
  state.cols.email = r.guess.email; state.cols.phone = r.guess.phone;
  state.cols.name = r.columns.find((c) => /^(ime|name|ime in priimek|full ?name|naziv)$/i.test(c)) || r.columns[0] || '';
  state.pv = 0;
  if (!$('#chEmail').checked && !$('#chSms').checked) {
    $('#chEmail').checked = !!state.cols.email; $('#chSms').checked = !state.cols.email && !!state.cols.phone;
  }
  renderFileName(); renderMapping(); renderContacts(); renderPlaceholders(); syncChannels();
});
function renderFileName() {
  $('#fileName').textContent = state.file
    ? t('%{file} — %{n} rows', { file: state.file.split(/[\\/]/).pop(), n: state.rows.length })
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
    return `<tr class="${state.include[i] ? '' : 'off'}"><td><input type="checkbox" data-i="${i}" ${state.include[i] ? 'checked' : ''}></td><td>${i + 2}</td>${cells}</tr>`;
  }).join('');
  $('#contactTable').innerHTML = head + '<tbody>' + body + '</tbody>';
  $('#chkAll').addEventListener('change', (e) => { state.include = state.include.map(() => e.target.checked); renderContacts(); });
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
// ---------- email preview with picture layout editor ----------
// Pictures dropped on the preview are kept apart from the text (state.placed) and placed in the
// gaps between text blocks. They are saved on their own and sent as embedded images.
let frameHtml = '';
const EDITOR_CSS = `
.rz-slot{height:0;transition:height .12s,margin .12s}
body.rz-drag .rz-slot{height:12px;margin:3px 0;border:2px dashed #c4a66a;border-radius:6px;background:rgba(196,166,106,.12)}
body.rz-drag .rz-slot.rz-hot{height:46px;background:rgba(200,124,89,.18);border-color:#c87c59}
.rz-box{display:inline-block;position:relative;cursor:grab;outline:2px solid transparent;outline-offset:2px;vertical-align:top}
.rz-box img{display:block;width:100%;height:auto;pointer-events:none}
.rz-img:hover .rz-box,.rz-sel .rz-box{outline-color:#325a8b}
.rz-tools{position:absolute;top:6px;left:50%;transform:translateX(-50%);display:none;background:rgba(43,38,34,.9);border-radius:999px;padding:3px;white-space:nowrap;z-index:2}
.rz-sel .rz-tools{display:flex}
.rz-tools b{font:600 13px/1 Arial,sans-serif;color:#fff;padding:6px 7px;border-radius:999px;cursor:pointer}
.rz-tools b:hover{background:#c87c59}
.rz-handle{position:absolute;right:-8px;bottom:-8px;width:18px;height:18px;background:#fff;border:3px solid #325a8b;border-radius:50%;cursor:nwse-resize;display:none;box-sizing:border-box;z-index:2}
.rz-img[style*="text-align:right"] .rz-handle{right:auto;left:-8px;cursor:nesw-resize}
.rz-img:hover .rz-handle,.rz-sel .rz-handle{display:block}
.rz-pct{position:absolute;left:6px;bottom:6px;font:600 11px Arial,sans-serif;color:#fff;background:#325a8b;border-radius:8px;padding:2px 6px;display:none}
.rz-sel .rz-pct,.rz-resizing .rz-pct{display:block}`;
state.placed = []; state.selImg = null; state.pvWidth = 'phone';
const PIC_RE = /^image\/(png|jpe?g|gif|webp)$/i;
let layoutTimer;
function saveLayout() { clearTimeout(layoutTimer); layoutTimer = setTimeout(() => window.api.layoutSet(state.placed), 400); }
function placedBytes() { return state.placed.reduce((a, p) => a + Math.round((p.dataUrl.length - p.dataUrl.indexOf(',')) * 0.75), 0); }

async function shrinkPicture(blob) {
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, 1400 / bmp.width);
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  const g = c.getContext('2d');
  const png = /png|gif|webp/i.test(blob.type || '');
  if (!png) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.86);
}
function addPicture(dataUrl, name, slot) {
  const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  state.placed.push({ id, name, dataUrl, slot, widthPct: 100, align: 'center' });
  state.selImg = id;
  saveLayout(); renderPreview(); renderSummary();
}
function updatePicture(id, patch) {
  const p = state.placed.find((x) => x.id === id);
  if (!p) return;
  Object.assign(p, patch);
  saveLayout(); renderPreview();
}

function renderEmailFrame(subject, body, row) {
  const L = state.settings ? state.settings.emailLook : { design: true };
  const inline = L.design && L.inlineImages ? state.attachments.filter((a) => a.dataUrl) : [];
  const others = state.attachments.filter((a) => !inline.includes(a));
  const html = EmailTpl.render({
    design: L.design, subject: subject || t('(no subject)'), text: body || t('Your email text will appear here.'),
    headerSrc: 'email-header.png', images: inline.map((a) => ({ src: a.dataUrl, alt: a.name })),
    footer: Tpl.fill(L.footer || '', row), optOut: L.optOut, buttonWord: L.buttonWord,
    events: eventsForEmail().map((e) => ({ ...e, imageSrc: L.design ? e.imageData : '' })),
    eventsTitle: L.eventsTitle, eventsLink: L.eventsLinkText,
    placed: state.placed.map((p) => ({ ...p, src: p.dataUrl })),
    editor: true, editorCss: EDITOR_CSS, selected: state.selImg,
  });
  $('#pvAtt').textContent = others.length ? '📎 ' + others.map((a) => a.name).join(', ') : '';
  $('#pvDropHint').classList.toggle('hidden', !L.design);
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
  const h = Math.max(d.body.scrollHeight, d.documentElement.scrollHeight);
  f.style.height = h + 'px';
  if (state.pvWidth === 'desktop') {
    const k = wrap.clientWidth / 660;
    f.style.transform = `scale(${k})`;
    wrap.style.height = Math.ceil(h * k) + 'px';
  } else { f.style.transform = ''; wrap.style.height = ''; }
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

  const slots = () => [...d.querySelectorAll('.rz-slot')];
  const nearest = (y) => {
    let best = null, bd = Infinity;
    for (const s of slots()) { const r = s.getBoundingClientRect(); const dist = Math.abs(r.top + r.height / 2 - y); if (dist < bd) { bd = dist; best = s; } }
    return best;
  };
  const clearHot = () => { d.body.classList.remove('rz-drag'); slots().forEach((s) => s.classList.remove('rz-hot')); };
  d.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (!d.body.classList.contains('rz-drag')) { d.body.classList.add('rz-drag'); fit(); }
    const hot = nearest(e.clientY);
    slots().forEach((s) => s.classList.toggle('rz-hot', s === hot));
    e.dataTransfer.dropEffect = e.dataTransfer.types.includes('text/rz-img') ? 'move' : 'copy';
  });
  d.addEventListener('dragleave', (e) => { if (!e.relatedTarget) { clearHot(); fit(); } });
  d.addEventListener('drop', async (e) => {
    e.preventDefault();
    const hot = nearest(e.clientY);
    clearHot();
    const slot = hot ? Number(hot.dataset.slot) : 0;
    const moving = e.dataTransfer.getData('text/rz-img');
    if (moving) return updatePicture(moving, { slot });
    const att = e.dataTransfer.getData('text/rz-attach');
    if (att !== '') { const a = state.attachments[Number(att)]; if (a && a.dataUrl) addPicture(a.dataUrl, a.name, slot); return; }
    const files = [...(e.dataTransfer.files || [])];
    if (!files.length) return;
    for (const file of files) {
      if (!PIC_RE.test(file.type)) { alert(t('That file is not a picture.')); continue; }
      addPicture(await shrinkPicture(file), file.name, slot);
    }
  });

  d.querySelectorAll('.rz-img').forEach((el) => {
    const id = el.dataset.id;
    const box = el.querySelector('.rz-box');
    box.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/rz-img', id); e.dataTransfer.effectAllowed = 'move'; });
    box.addEventListener('click', (e) => {
      const act = e.target.dataset && e.target.dataset.act;
      e.stopPropagation();
      if (!act) { if (state.selImg !== id) { state.selImg = id; renderPreview(); } return; }
      if (act === 'del') { state.placed = state.placed.filter((p) => p.id !== id); state.selImg = null; saveLayout(); renderPreview(); renderSummary(); return; }
      if (['left', 'center', 'right'].includes(act)) return updatePicture(id, { align: act });
      updatePicture(id, { widthPct: { w33: 33, w50: 50, w100: 100 }[act] });
    });
    const handle = el.querySelector('.rz-handle');
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      handle.setPointerCapture(e.pointerId);
      const p = state.placed.find((x) => x.id === id);
      const startX = e.clientX, startW = box.getBoundingClientRect().width, full = el.getBoundingClientRect().width;
      const k = p.align === 'center' ? 2 : p.align === 'right' ? -1 : 1;
      let pct = p.widthPct;
      el.classList.add('rz-resizing');
      const move = (ev) => {
        pct = Math.max(10, Math.min(100, Math.round(((startW + (ev.clientX - startX) * k) / full) * 100 / 5) * 5));
        box.style.width = pct + '%';
        el.querySelector('.rz-pct').textContent = pct + ' %';
      };
      const up = () => {
        handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up);
        el.classList.remove('rz-resizing');
        state.selImg = id; updatePicture(id, { widthPct: pct });
      };
      handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up);
    });
  });
  d.addEventListener('click', () => { if (state.selImg) { state.selImg = null; renderPreview(); } });
  d.addEventListener('keydown', (e) => {
    if ((e.key === 'Delete' || e.key === 'Backspace') && state.selImg) {
      state.placed = state.placed.filter((p) => p.id !== state.selImg); state.selImg = null; saveLayout(); renderPreview(); renderSummary();
    }
  });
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
    if (!state.settings.sms.address) problems.push(t('Phone is not set up yet (Settings).'));
  }
  const missing = Tpl.missingFields([$('#subject').value, $('#body').value, $('#smsText').value].join(' '), [...state.columns, 'Dogodki']);
  if (missing.length && state.columns.length) warnings.push(t('Placeholder %{list} has no matching column and will be sent as written.', { list: missing.map((m) => '{' + m + '}').join(', ') }));
  if (email && sel.length - nEmail) warnings.push(t('Contacts without a valid email (skipped for email): %{n}', { n: sel.length - nEmail }));
  if (sms && sel.length - nSms) warnings.push(t('Contacts without a valid phone number (skipped for SMS): %{n}', { n: sel.length - nSms }));
  const totalMb = state.attachments.reduce((a, f) => a + f.size, 0) / 1048576;
  if (email && totalMb > 10) warnings.push(t('Attachments total %{mb} MB. Many mail servers reject emails over 10–25 MB.', { mb: totalMb.toFixed(1) }));
  const picMb = (placedBytes() + (email ? state.attachments.reduce((a, f) => a + (f.size || 0), 0) : 0)) / 1048576;
  if (email && state.placed.length && state.settings.mailMode !== 'smtp' && picMb > 3.2)
    warnings.push(t('Pictures in the email: %{n} (%{mb} MB). Microsoft 365 accepts up to 4 MB per email.', { n: state.placed.length, mb: picMb.toFixed(1) }));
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
  $('#btnTest').disabled = !!p.problems.length || state.running;
  $('#btnSend').textContent = n ? t('Send') + ' ' + whatText(p) : t('Send');
}

function buildJob(rows, columns) {
  return {
    rows, columns,
    channels: { email: $('#chEmail').checked, sms: $('#chSms').checked },
    email: { subject: $('#subject').value, body: $('#body').value, attachments: state.attachments.map((a) => a.path), events: eventsForEmail(),
      placed: state.placed.map(({ id, name, dataUrl, slot, widthPct, align }) => ({ id, name, dataUrl, slot, widthPct, align })) },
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
    s = t(pr.cancelled ? 'Stopped. ' : pr.isTest ? 'Test done. ' : 'Done. ') +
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
  state.progress = { kind: 'end', isTest, cancelled: out.cancelled, counts: { sent: c('sent') + c('test'), failed: c('failed'), skipped: c('skipped') } };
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

$('#btnTest').addEventListener('click', async () => {
  const p = plan();
  const me = $('#testEmail').value.trim(), myPhone = $('#testPhone').value.trim();
  if (p.email && !Valid.isEmail(me)) return alert(t('Enter your own email address for the test.'));
  if (p.sms && !Valid.normalizePhone(myPhone, cc()).ok) return alert(t('Enter your own phone number for the test.'));
  const row = { ...p.sel[0], __email: me, __phone: myPhone };
  const job = buildJob([row], { email: '__email', phone: '__phone', name: state.cols.name });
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
  state.placed = (await window.api.layoutGet()) || [];
  setPvWidth('phone');
  setLang(state.settings.lang || 'sl', false);
  syncChannels();
  const cached = await window.api.eventsCached();
  if (cached && cached.events) { applyEvents(cached, d.events || []); renderEvents(); renderPreview(); }
  if (!cached || Date.now() - new Date(cached.fetchedAt).getTime() > 6 * 3600e3) updateEvents();
  if (!mailReady() && !state.settings.sms.address) show('settings');
  setTimeout(() => checkUpdate(true), 3000);
})();
