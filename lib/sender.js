'use strict';
const nodemailer = require('nodemailer');
const path = require('path');
const { fill } = require('./template');
const { render } = require('./email-template');
const msauth = require('./msauth');
const { formatWhen } = require('./events');

const HEADER_PNG = path.join(__dirname, '..', 'renderer', 'email-header.png');
const IMAGE_RE = /\.(png|jpe?g|gif|webp)$/i;
const { normalizePhone, isEmail } = require('./contacts');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function textToHtml(text) {
  const linked = escapeHtml(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
  return '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#222">' +
    linked.split(/\n{2,}/).map((p) => '<p style="margin:0 0 12px">' + p.replace(/\n/g, '<br>') + '</p>').join('') +
    '</div>';
}

// ---------- Email (SMTP) ----------
function makeTransport(smtp) {
  return nodemailer.createTransport({
    host: smtp.host,
    port: Number(smtp.port) || 587,
    secure: Number(smtp.port) === 465,
    auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
    tls: { rejectUnauthorized: !smtp.allowSelfSigned },
    connectionTimeout: 20000,
    pool: true,
    maxConnections: 1,
  });
}

// One interface for both ways of sending: { from, sendMail(mail), close() }.
function makeMailer(s, onTokenRefresh) {
  if (s.mailMode === 'microsoft') {
    const ms = s.ms || {};
    const tokens = msauth.tokenManager({ clientId: ms.clientId, tenant: ms.tenant, refreshToken: ms.refreshToken, onRefresh: onTokenRefresh });
    const email = ms.account?.email || '';
    const name = s.smtp.fromName || ms.account?.name || '';
    return { from: name ? { name, address: email } : email, sendMail: (mail) => msauth.graphSend(tokens, mail), close() {} };
  }
  const t = makeTransport(s.smtp);
  const from = s.smtp.fromName ? { name: s.smtp.fromName, address: s.smtp.fromAddress || s.smtp.user } : (s.smtp.fromAddress || s.smtp.user);
  return { from, sendMail: (mail) => t.sendMail(mail), close: () => t.close() };
}

async function testSmtp(smtp) {
  const t = makeTransport(smtp);
  try { await t.verify(); return { ok: true }; }
  catch (e) { return { ok: false, error: e.message }; }
  finally { t.close(); }
}

// ---------- SMS (Android phone running "SMS Gateway for Android", local server mode) ----------
// "local": the phone's own server on the same Wi-Fi. "cloud": the gateway's relay server
// (api.sms-gate.app), which the phone reaches over any internet connection.
const CLOUD_BASE = process.env.RZ_SMS_CLOUD || 'https://api.sms-gate.app/3rdparty/v1';
const isCloud = (sms) => sms.mode === 'cloud';
function phoneBase(sms) {
  if (isCloud(sms)) return CLOUD_BASE;
  let url = String(sms.address || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(url)) url = 'http://' + url;
  if (!/:\d+$/.test(url.replace(/^https?:\/\//i, ''))) url += ':8080';
  return url;
}

function authHeader(sms) {
  const [u, p] = isCloud(sms) ? [sms.cloudUser, sms.cloudPass] : [sms.user, sms.pass];
  return 'Basic ' + Buffer.from(`${u || ''}:${p || ''}`).toString('base64');
}

async function testPhone(sms) {
  try {
    const res = await fetch(phoneBase(sms) + (isCloud(sms) ? '/devices' : '/health'), { headers: { Authorization: authHeader(sms) }, signal: AbortSignal.timeout(10000) });
    if (res.status === 401 || res.status === 403) return { ok: false, code: 'auth', error: 'The username/password is wrong.' };
    if (isCloud(sms) && res.ok) {
      const list = await res.json().catch(() => null);
      if (Array.isArray(list) && !list.length) return { ok: false, code: 'nodevice', error: 'No phone is connected to this account.' };
      return { ok: true, devices: Array.isArray(list) ? list.length : null };
    }
    return res.ok ? { ok: true } : { ok: false, code: 'http', status: res.status, error: `Phone answered with HTTP ${res.status}` };
  } catch (e) {
    const info = e.cause?.code || e.message;
    return { ok: false, code: 'unreachable', info, error: 'Could not reach the phone (' + info + ')' };
  }
}

async function sendSms(sms, phone, text) {
  const base = phoneBase(sms);
  const headers = { Authorization: authHeader(sms), 'Content-Type': 'application/json' };
  const post = (p, body) => fetch(base + p, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  // Current API: /messages + textMessage. Older app versions: /message + message.
  let res = await post('/messages', { textMessage: { text }, phoneNumbers: [phone] });
  if (res.status === 404 && !isCloud(sms)) res = await post('/message', { message: text, phoneNumbers: [phone] });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Phone refused the SMS (HTTP ${res.status}) ${body.slice(0, 200)}`);
  }
  const data = await res.json().catch(() => ({}));
  return data.id || '';
}

// ---------- Campaign ----------
// job: { rows, columns: {email, phone}, channels: {email:bool, sms:bool},
//        email: {subject, body, attachments:[paths], fromName}, smsText, countryCode,
//        settings: {smtp, sms, emailDelayMs, smsDelayMs}, dryRun }
// Returns a controller { cancel(), done: Promise<results[]> }. onProgress(event) per message.
function runCampaign(job, onProgress = () => {}) {
  let cancelled = false;
  const done = (async () => {
    const results = [];
    const s = job.settings;
    const transport = job.channels.email && !job.dryRun ? makeMailer(s, job.onTokenRefresh) : null;
    const look = { design: true, inlineImages: true, footer: '', optOut: '', ...(s.emailLook || {}) };
    const files = job.email?.attachments || [];
    const inline = look.design && look.inlineImages ? files.filter((p) => IMAGE_RE.test(p)) : [];
    const attachments = files.map((p) => {
      const i = inline.indexOf(p);
      return i >= 0 ? { filename: path.basename(p), path: p, cid: `img${i}@razposlji` } : { filename: path.basename(p), path: p };
    });
    if (look.design) attachments.push({ filename: 'glava.' + (job.email?.headerData ? 'jpg' : 'png'), path: job.email?.headerData || HEADER_PNG, cid: 'header@razposlji', contentDisposition: 'inline' });
    const images = inline.map((p, i) => ({ src: `cid:img${i}@razposlji`, alt: path.basename(p) }));
    // Upcoming events picked in the app; their pictures come as data: URLs and go in as embedded images.
    const evs = (job.email?.events || []).map((e, i) => {
      const ev = { ...e, when: e.when || formatWhen(e) };
      if (look.design && e.imageData) {
        attachments.push({ filename: `dogodek-${i + 1}.jpg`, path: e.imageData, cid: `ev${i}@razposlji`, contentDisposition: 'inline' });
        ev.imageSrc = `cid:ev${i}@razposlji`;
      }
      delete ev.imageData;
      return ev;
    });
    // Section designs from the preview editor: colour, text shade and an optional background picture
    // (already cropped and faded in the app), embedded like the header.
    const sections = {};
    if (look.design) for (const name of ['outer', 'body', 'events', 'footer']) {
      const sec = job.email?.sections?.[name];
      if (!sec) continue;
      sections[name] = { color: sec.color, dark: sec.dark, mode: sec.mode, tile: sec.tile };
      if (sec.src) {
        attachments.push({ filename: `ozadje-${name}.jpg`, path: sec.src, cid: `bg${name}@razposlji`, contentDisposition: 'inline' });
        sections[name].src = `cid:bg${name}@razposlji`;
      }
    }
    const eventsText = evs.length
      ? '\n\n' + (look.eventsTitle || 'Prihajajoči dogodki').toUpperCase() + '\n' +
        evs.map((e) => `- ${e.when}: ${e.title}${e.venue ? ', ' + e.venue : ''}${e.price ? ' (' + e.price + ')' : ''}\n  ${e.url}`).join('\n')
      : '';
    const total = job.rows.length * ((job.channels.email ? 1 : 0) + (job.channels.sms ? 1 : 0));
    let n = 0;
    const report = (r) => { results.push(r); n++; onProgress({ ...r, done: n, total }); };

    try {
      for (let i = 0; i < job.rows.length && !cancelled; i++) {
        const row = job.rows[i];
        const rowNo = row.__row || i + 2;  // spreadsheet row, or a label for people added by hand
        const who = row[job.columns.name] || row[job.columns.email] || row[job.columns.phone] || `Row ${rowNo}`;

        if (job.channels.email && !cancelled) {
          const to = String(row[job.columns.email] || '').trim();
          if (!isEmail(to)) {
            report({ row: rowNo, who, channel: 'email', to, status: 'skipped', detail: to ? 'invalid address' : 'no address' });
          } else {
            try {
              const subject = fill(job.email.subject, row);
              const text = fill(job.email.body, row);
              const plainText = (evs.length && /(^|\n)\s*\{Dogodki\}\s*(\n|$)/i.test(text)
                ? text.replace(/\{Dogodki\}/i, eventsText.trim())
                : text + eventsText);
              if (!job.dryRun) {
                await transport.sendMail({
                  from: transport.from,
                  replyTo: s.smtp.replyTo || undefined,
                  to, subject, text: plainText, attachments,
                  html: render({ design: look.design, subject, text, headerSrc: 'cid:header@razposlji', images, footer: fill(look.footer, row), optOut: look.optOut, buttonWord: look.buttonWord,
                    events: evs, eventsTitle: look.eventsTitle, eventsLink: look.eventsLinkText, sections }),
                });
                await sleep(Number(s.emailDelayMs) || 0);
              }
              report({ row: rowNo, who, channel: 'email', to, status: job.dryRun ? 'test' : 'sent', detail: subject });
            } catch (e) {
              report({ row: rowNo, who, channel: 'email', to, status: 'failed', detail: e.message });
            }
          }
        }

        if (job.channels.sms && !cancelled) {
          const p = normalizePhone(row[job.columns.phone], job.countryCode || '386');
          if (!p.ok) {
            report({ row: rowNo, who, channel: 'sms', to: p.value, status: 'skipped', detail: p.reason === 'empty' ? 'no number' : 'invalid number' });
          } else {
            try {
              const text = fill(job.smsText, row);
              let id = '';
              if (!job.dryRun) {
                id = await sendSms(s.sms, p.value, text);
                await sleep(Number(s.smsDelayMs) || 0);
              }
              report({ row: rowNo, who, channel: 'sms', to: p.value, status: job.dryRun ? 'test' : 'sent', detail: id ? 'queued on phone, id ' + id : '' });
            } catch (e) {
              report({ row: rowNo, who, channel: 'sms', to: p.value, status: 'failed', detail: e.message });
            }
          }
        }
      }
    } finally {
      if (transport) transport.close();
    }
    return { results, cancelled };
  })();
  return { cancel: () => { cancelled = true; }, done };
}

module.exports = { runCampaign, testSmtp, testPhone, sendSms, textToHtml, phoneBase };
