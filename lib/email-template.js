(function () {
'use strict';
// Builds the designed HTML email. Table layout with inline styles so it looks the same
// in Gmail, Outlook, Apple Mail and on phones.
//
// opts: { subject, text, headerSrc, images: [{ src, alt }], footer, optOut, design: bool }

const C = {
  sand: '#e6d8c5', cream: '#fbf7f1', ink: '#2b2622', muted: '#7a6d60',
  terra: '#c87c59', navy: '#325a8b', light: '#f4ece0', sky: '#c6d3e4',
};
const FONT = "Arial, Helvetica, sans-serif";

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
function block(p, buttonWord) {
  const t = p.trim();
  const m = t.match(/^(?:(.+?)\s*\|\s*)?(https?:\/\/\S+)$/);
  if (m && !t.includes('\n')) {
    const label = m[1] || buttonWord || shortUrl(m[2]);
    return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 22px"><tr>` +
      `<td bgcolor="${C.terra}" style="border-radius:999px">` +
      `<a href="${esc(m[2])}" style="display:inline-block;padding:13px 28px;font-family:${FONT};font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:999px">${esc(label)} &rarr;</a>` +
      `</td></tr></table>`;
  }
  return `<p style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:1.6;color:${C.ink}">${linkify(esc(t)).replace(/\n/g, '<br>')}</p>`;
}

// Upcoming events: a heading, then one row per event with picture, date, title and link.
function eventsBlock(opts) {
  const evs = opts.events || [];
  if (!evs.length) return '';
  const rows = evs.map((e, i) => {
    const meta = [e.label, e.venue].filter(Boolean).map(esc).join(' &middot; ');
    const img = e.imageSrc
      ? `<td width="112" valign="top" style="padding:16px 16px 16px 0"><a href="${esc(e.url)}"><img src="${esc(e.imageSrc)}" alt="" width="112" style="display:block;width:112px;height:auto;border:0"></a></td>`
      : '';
    return `<tr><td colspan="2" style="border-top:1px solid #e3d6c3;font-size:0;line-height:0;height:1px">&nbsp;</td></tr>
<tr>${img}<td valign="top" style="padding:16px 0">
  <p style="margin:0 0 4px;font-family:${FONT};font-size:13px;font-weight:bold;color:${C.terra}">${esc(e.when || '')}</p>
  <p style="margin:0 0 4px;font-family:${FONT};font-size:17px;line-height:1.3;font-weight:bold"><a href="${esc(e.url)}" style="color:${C.ink};text-decoration:none">${esc(e.title)}</a></p>
  ${meta ? `<p style="margin:0 0 4px;font-family:${FONT};font-size:13px;line-height:1.4;color:${C.muted}">${meta}</p>` : ''}
  ${e.price ? `<p style="margin:0 0 6px;font-family:${FONT};font-size:13px;line-height:1.4;color:${C.muted}">${esc(e.price)}</p>` : ''}
  <p style="margin:6px 0 0;font-family:${FONT};font-size:14px"><a href="${esc(e.url)}" style="color:${C.navy};font-weight:bold;text-decoration:none">${esc(opts.eventsLink || 'Več o dogodku')} &rarr;</a></p>
</td></tr>`;
  }).join('');
  return `<h2 style="margin:12px 0 4px;font-family:${FONT};font-size:21px;line-height:1.3;color:${C.ink}">${esc(opts.eventsTitle || 'Prihajajoči dogodki')}</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px">${rows}
<tr><td colspan="2" style="border-top:1px solid #e3d6c3;font-size:0;line-height:0;height:1px">&nbsp;</td></tr></table>`;
}

function plain(text) {
  return `<div style="font-family:${FONT};font-size:14px;line-height:1.5;color:#222">` +
    String(text || '').split(/\n{2,}/).map((p) => `<p style="margin:0 0 12px">${linkify(esc(p)).replace(/\n/g, '<br>')}</p>`).join('') + '</div>';
}

function render(opts) {
  if (!opts.design) return plain(opts.text);
  const paras = String(opts.text || '').split(/\n{2,}/).filter((p) => p.trim());
  const pre = esc((paras.find((p) => !/^\{Dogodki\}$/i.test(p.trim())) || '').replace(/\s+/g, ' ').slice(0, 120));
  const evHtml = eventsBlock(opts);
  let placed = false;
  let body = paras.map((p) => {
    if (/^\{Dogodki\}$/i.test(p.trim())) { placed = true; return evHtml; }
    return block(p, opts.buttonWord);
  }).join('');
  if (!placed) body += evHtml;
  const imgs = (opts.images || []).map((im) =>
    `<tr><td class="px" style="padding:4px 40px 24px"><img src="${esc(im.src)}" alt="${esc(im.alt || '')}" width="520" style="display:block;width:100%;max-width:520px;height:auto;border:0"></td></tr>`).join('');
  const footer = String(opts.footer || '').split('\n').map((l) => linkify(esc(l), C.light)).join('<br>');
  const optOut = opts.optOut ? `<p style="margin:14px 0 0;font-family:${FONT};font-size:12px;line-height:1.5;color:${C.sky}">${esc(opts.optOut)}</p>` : '';

  return `<!DOCTYPE html><html lang="sl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><title>${esc(opts.subject)}</title>
<style>
  @media (max-width:620px){ .px{padding-left:22px !important;padding-right:22px !important} .h1{font-size:23px !important} }
  a{color:${C.navy}}
</style></head>
<body style="margin:0;padding:0;background:${C.sand}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${pre}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.sand}" style="background:${C.sand}">
<tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${C.cream}" bgcolor="${C.cream}">
    <tr><td style="padding:0"><img src="${esc(opts.headerSrc)}" alt="Ipavčev kulturni center Šentjur" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>
    <tr><td class="px" style="padding:36px 40px 8px">
      <h1 class="h1" style="margin:0;font-family:${FONT};font-size:27px;line-height:1.25;font-weight:bold;color:${C.ink}">${esc(opts.subject)}</h1>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:14px 0 24px"><tr><td width="46" height="5" bgcolor="${C.terra}" style="font-size:0;line-height:0">&nbsp;</td></tr></table>
      ${body}
    </td></tr>
    ${imgs}
    <tr><td class="px" bgcolor="${C.navy}" style="background:${C.navy};padding:26px 40px">
      <p style="margin:0;font-family:${FONT};font-size:13px;line-height:1.6;color:${C.light}">${footer}</p>
      ${optOut}
    </td></tr>
  </table>
</td></tr>
</table>
</body></html>`;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { render };
else window.EmailTpl = { render };
})();
