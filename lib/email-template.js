(function () {
'use strict';
// Builds the designed HTML email. Table layout with inline styles so it looks the same
// in Gmail, Outlook, Apple Mail and on phones.
//
// The email is made of sections that can each have their own background:
//   outer  – around the email          header – the banner at the top (an image)
//   body   – title and text            events – the upcoming events list
//   footer – the strip at the bottom
// opts: { subject, text, headerSrc, images, footer, optOut, design, events, eventsTitle, eventsLink,
//         buttonWord, sections: { outer|body|events|footer: { color, src, mode, tile, dark } },
//         editor, editorCss }

const C = {
  sand: '#e6d8c5', cream: '#fbf7f1', ink: '#2b2622', muted: '#7a6d60',
  terra: '#c87c59', navy: '#325a8b', light: '#f4ece0', sky: '#c6d3e4', mustard: '#c4a66a',
};
const DEFAULT_COLOR = { outer: C.sand, body: C.cream, events: C.cream, footer: C.navy };
const FONT = "Arial, Helvetica, sans-serif";

// Text colours for a light or a dark background.
const THEMES = {
  light: { ink: C.ink, muted: C.muted, link: C.navy, accent: C.terra, rule: '#e3d6c3', button: C.terra, buttonText: '#ffffff', fine: '#5a6f8f' },
  dark: { ink: '#f8f2e9', muted: '#e1d6c8', link: '#f6c9a8', accent: '#f0b48e', rule: 'rgba(255,255,255,0.28)', button: C.terra, buttonText: '#ffffff', fine: C.sky },
};

function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function linkify(escaped, color) {
  return escaped.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, `<a href="$1" style="color:${color || C.navy};text-decoration:underline">$1</a>`);
}
function shortUrl(u) {
  return u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
}

// A paragraph that is only a link becomes a button. "Label | https://…" sets the button text.
function block(p, buttonWord, T) {
  const t = p.trim();
  const m = t.match(/^(?:(.+?)\s*\|\s*)?(https?:\/\/\S+)$/);
  if (m && !t.includes('\n')) {
    const label = m[1] || buttonWord || shortUrl(m[2]);
    return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 22px"><tr>` +
      `<td bgcolor="${T.button}" style="border-radius:999px">` +
      `<a href="${esc(m[2])}" style="display:inline-block;padding:13px 28px;font-family:${FONT};font-size:15px;font-weight:bold;color:${T.buttonText};text-decoration:none;border-radius:999px">${esc(label)} &rarr;</a>` +
      `</td></tr></table>`;
  }
  return `<p style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:1.6;color:${T.ink}">${linkify(esc(t), T.link).replace(/\n/g, '<br>')}</p>`;
}

// Upcoming events: a heading, then one row per event with picture, date, title and link.
function eventsBlock(opts, T) {
  const evs = opts.events || [];
  if (!evs.length) return '';
  const rule = `<tr><td colspan="2" style="border-top:1px solid ${T.rule};font-size:0;line-height:0;height:1px">&nbsp;</td></tr>`;
  const rows = evs.map((e) => {
    const meta = [e.label, e.venue].filter(Boolean).map(esc).join(' &middot; ');
    const img = e.imageSrc
      ? `<td width="112" valign="top" style="padding:16px 16px 16px 0"><a href="${esc(e.url)}"><img src="${esc(e.imageSrc)}" alt="" width="112" style="display:block;width:112px;height:auto;border:0"></a></td>`
      : '';
    return `${rule}
<tr>${img}<td valign="top" style="padding:16px 0">
  <p style="margin:0 0 4px;font-family:${FONT};font-size:13px;font-weight:bold;color:${T.accent}">${esc(e.when || '')}</p>
  <p style="margin:0 0 4px;font-family:${FONT};font-size:17px;line-height:1.3;font-weight:bold"><a href="${esc(e.url)}" style="color:${T.ink};text-decoration:none">${esc(e.title)}</a></p>
  ${meta ? `<p style="margin:0 0 4px;font-family:${FONT};font-size:13px;line-height:1.4;color:${T.muted}">${meta}</p>` : ''}
  ${e.price ? `<p style="margin:0 0 6px;font-family:${FONT};font-size:13px;line-height:1.4;color:${T.muted}">${esc(e.price)}</p>` : ''}
  <p style="margin:6px 0 0;font-family:${FONT};font-size:14px"><a href="${esc(e.url)}" style="color:${T.link};font-weight:bold;text-decoration:none">${esc(opts.eventsLink || 'Več o dogodku')} &rarr;</a></p>
</td></tr>`;
  }).join('');
  return `<h2 style="margin:0 0 4px;font-family:${FONT};font-size:21px;line-height:1.3;color:${T.ink}">${esc(opts.eventsTitle || 'Prihajajoči dogodki')}</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}${rule}</table>`;
}

function plain(text) {
  return `<div style="font-family:${FONT};font-size:14px;line-height:1.5;color:#222">` +
    String(text || '').split(/\n{2,}/).map((p) => `<p style="margin:0 0 12px">${linkify(esc(p)).replace(/\n/g, '<br>')}</p>`).join('') + '</div>';
}

function bgCss(s) {
  if (!s.src) return '';
  return s.mode === 'tile'
    ? `background-image:url('${esc(s.src)}');background-repeat:repeat;background-position:0 0;background-size:${Math.round(s.tile || 200)}px auto;`
    : `background-image:url('${esc(s.src)}');background-repeat:no-repeat;background-position:center center;background-size:cover;`;
}

// One section of the card: a cell with its own background colour and optional picture.
// The url() styles sit alone on this cell (Gmail may drop a style attribute that holds url());
// bgcolor gives every program a matching colour; VML covers old Outlook for Windows.
function sectionCell(name, s, inner, padding, editor) {
  const vmlOpen = !s.src ? '' :
    `<!--[if gte mso 9]><v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:600px;mso-fit-shape-to-text:true"><v:fill type="${s.mode === 'tile' ? 'tile' : 'frame'}" src="${esc(s.src)}" color="${s.color}" /><v:textbox inset="0,0,0,0" style="mso-fit-shape-to-text:true"><![endif]-->`;
  const vmlClose = !s.src ? '' : '<!--[if gte mso 9]></v:textbox></v:rect><![endif]-->';
  return `<tr><td valign="top" bgcolor="${s.color}"${s.src ? ` background="${esc(s.src)}"` : ''}${editor ? ` data-rz="${name}"` : ''} style="${bgCss(s)}">${vmlOpen}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="px" style="padding:${padding}">${inner}</td></tr></table>${vmlClose}
</td></tr>`;
}

function render(opts) {
  if (!opts.design) return plain(opts.text);
  const S = {};
  for (const k of ['outer', 'body', 'events', 'footer']) {
    const s = (opts.sections && opts.sections[k]) || {};
    S[k] = { ...s, color: s.color || DEFAULT_COLOR[k], dark: s.dark != null ? !!s.dark : k === 'footer' };
  }
  const TB = THEMES[S.body.dark ? 'dark' : 'light'];
  const TE = THEMES[S.events.dark ? 'dark' : 'light'];
  const TF = THEMES[S.footer.dark ? 'dark' : 'light'];
  const ed = !!opts.editor;

  const paras = String(opts.text || '').split(/\n{2,}/).filter((p) => p.trim());
  const isEv = (p) => /^\{Dogodki\}$/i.test(p.trim());
  const pre = esc((paras.find((p) => !isEv(p)) || '').replace(/\s+/g, ' ').slice(0, 120));

  // Split the text into runs of paragraphs and the events list (where {Dogodki} is, or at the end).
  const hasEvents = (opts.events || []).length > 0;
  const parts = [];
  let run = [];
  let evPlaced = false;
  for (const p of paras) {
    if (isEv(p)) {
      if (run.length) parts.push({ type: 'text', paras: run });
      run = [];
      if (hasEvents) parts.push({ type: 'events' });
      evPlaced = true;
    } else run.push(p);
  }
  if (run.length) parts.push({ type: 'text', paras: run });
  if (!evPlaced && hasEvents) parts.push({ type: 'events' });
  if (!parts.length || parts[0].type !== 'text') parts.unshift({ type: 'text', paras: [] });

  const title = `<h1 class="h1" style="margin:0;font-family:${FONT};font-size:27px;line-height:1.25;font-weight:bold;color:${TB.ink}">${esc(opts.subject)}</h1>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:14px 0 24px"><tr><td width="46" height="5" bgcolor="${TB.accent}" style="font-size:0;line-height:0">&nbsp;</td></tr></table>`;

  let rows = '';
  parts.forEach((part, i) => {
    const first = i === 0, lastPart = i === parts.length - 1;
    if (part.type === 'text') {
      const inner = (first ? title : '') + part.paras.map((p) => block(p, opts.buttonWord, TB)).join('');
      rows += sectionCell('body', S.body, inner, `${first ? 36 : 22}px 40px ${lastPart ? 20 : 6}px`, ed);
    } else {
      rows += sectionCell('events', S.events, eventsBlock(opts, TE), `24px 40px ${lastPart ? 24 : 20}px`, ed);
    }
  });
  const imgs = (opts.images || []).map((im) =>
    `<img src="${esc(im.src)}" alt="${esc(im.alt || '')}" width="520" style="display:block;width:100%;max-width:520px;height:auto;border:0;margin:0 0 20px">`).join('');
  if (imgs) rows += sectionCell('body', S.body, imgs, '4px 40px 8px', ed);

  const footer = String(opts.footer || '').split('\n').map((l) => linkify(esc(l), TF.ink)).join('<br>');
  const optOut = opts.optOut ? `<p style="margin:14px 0 0;font-family:${FONT};font-size:12px;line-height:1.5;color:${TF.fine}">${esc(opts.optOut)}</p>` : '';
  rows += sectionCell('footer', S.footer, `<p style="margin:0;font-family:${FONT};font-size:13px;line-height:1.6;color:${TF.ink}">${footer}</p>${optOut}`, '26px 40px', ed);

  const O = S.outer;
  const vmlBody = !O.src ? '' :
    `<!--[if gte mso 9]><v:background xmlns:v="urn:schemas-microsoft-com:vml" fill="t"><v:fill type="${O.mode === 'tile' ? 'tile' : 'frame'}" src="${esc(O.src)}" color="${O.color}"/></v:background><![endif]-->`;

  return `<!DOCTYPE html><html lang="sl" xmlns:v="urn:schemas-microsoft-com:vml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><title>${esc(opts.subject)}</title>
<style>
  @media (max-width:620px){ .px{padding-left:22px !important;padding-right:22px !important} .h1{font-size:23px !important} }
</style>${ed && opts.editorCss ? `<style>${opts.editorCss}</style>` : ''}</head>
<body style="margin:0;padding:0;background-color:${O.color}">${vmlBody}
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${pre}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${O.color}">
<tr><td align="center" valign="top" bgcolor="${O.color}"${O.src ? ` background="${esc(O.src)}"` : ''}${ed ? ' data-rz="outer"' : ''} style="${bgCss(O)}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:${S.body.color}" bgcolor="${S.body.color}">
    <tr><td style="padding:0"${ed ? ' data-rz="header"' : ''}><img src="${esc(opts.headerSrc)}" alt="Ipavčev kulturni center Šentjur" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>
${rows}
  </table>
</td></tr></table>
</td></tr>
</table>
</body></html>`;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { render, DEFAULT_COLOR, C };
else window.EmailTpl = { render, DEFAULT_COLOR, C };
})();
