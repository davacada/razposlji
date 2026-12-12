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

function plain(text) {
  return `<div style="font-family:${FONT};font-size:14px;line-height:1.5;color:#222">` +
    String(text || '').split(/\n{2,}/).map((p) => `<p style="margin:0 0 12px">${linkify(esc(p)).replace(/\n/g, '<br>')}</p>`).join('') + '</div>';
}

function render(opts) {
  if (!opts.design) return plain(opts.text);
  const paras = String(opts.text || '').split(/\n{2,}/).filter((p) => p.trim());
  const pre = esc((paras[0] || '').replace(/\s+/g, ' ').slice(0, 120));
  const body = paras.map((p) => block(p, opts.buttonWord)).join('');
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
