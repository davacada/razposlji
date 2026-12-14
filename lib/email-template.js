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
  // The text becomes a list of blocks; pictures placed in the editor sit in the gaps between them
  // ("slot" i = before block i, slot N = after the last block). The text itself is never changed.
  const blocks = [];
  let placed = false;
  for (const p of paras) {
    if (/^\{Dogodki\}$/i.test(p.trim())) { placed = true; if (evHtml) blocks.push(evHtml); }
    else blocks.push(block(p, opts.buttonWord));
  }
  if (!placed && evHtml) blocks.push(evHtml);
  const N = blocks.length;
  const pics = (opts.placed || []).map((im, order) => ({ ...im, order, slot: Math.max(0, Math.min(N, Number(im.slot) || 0)) }));
  const picHtml = (im) => {
    const pct = Math.max(10, Math.min(100, Math.round(Number(im.widthPct) || 100)));
    const px = Math.round(520 * pct / 100);
    const align = ['left', 'center', 'right'].includes(im.align) ? im.align : 'center';
    if (!opts.editor) {
      return `<div style="margin:4px 0 20px;text-align:${align};font-size:0;line-height:0"><img src="${esc(im.src)}" alt="${esc(im.alt || '')}" width="${px}" style="display:inline-block;width:${pct}%;max-width:${px}px;height:auto;border:0"></div>`;
    }
    return `<div class="rz-img${im.id === opts.selected ? ' rz-sel' : ''}" data-id="${esc(im.id)}" style="margin:4px 0 20px;text-align:${align};font-size:0;line-height:0">` +
      `<span class="rz-box" draggable="true" style="width:${pct}%"><img src="${esc(im.src)}" alt="" draggable="false">` +
      `<span class="rz-tools"><b data-act="left" title="left">⇤</b><b data-act="center" title="center">↔</b><b data-act="right" title="right">⇥</b>` +
      `<b data-act="w33">⅓</b><b data-act="w50">½</b><b data-act="w100">▭</b><b data-act="del" title="remove">✕</b></span>` +
      `<span class="rz-handle"></span><span class="rz-pct">${pct} %</span></span></div>`;
  };
  const slotHtml = (i) => (opts.editor ? `<div class="rz-slot" data-slot="${i}"></div>` : '') +
    pics.filter((im) => im.slot === i).map(picHtml).join('');
  let body = '';
  for (let i = 0; i <= N; i++) body += slotHtml(i) + (i < N ? blocks[i] : '');
  const imgs = (opts.images || []).map((im) =>
    `<tr><td class="px" style="padding:4px 40px 24px"><img src="${esc(im.src)}" alt="${esc(im.alt || '')}" width="520" style="display:block;width:100%;max-width:520px;height:auto;border:0"></td></tr>`).join('');
  const footer = String(opts.footer || '').split('\n').map((l) => linkify(esc(l), C.light)).join('<br>');
  const optOut = opts.optOut ? `<p style="margin:14px 0 0;font-family:${FONT};font-size:12px;line-height:1.5;color:${C.sky}">${esc(opts.optOut)}</p>` : '';

  // Background pictures (optional): "outer" = around the email, "card" = behind the text.
  // Each spec: { src, mode: 'cover'|'tile', tile: px, color: fallback colour }.
  // The url() styles sit alone on their own cell (Gmail may drop a style attribute that has url()),
  // bgcolor gives every client a matching colour, and VML covers old Outlook for Windows.
  const bg = opts.bg || {};
  const outerColor = (bg.outer && bg.outer.color) || C.sand;
  const cardColor = (bg.card && bg.card.color) || C.cream;
  const bgCss = (b) => !b || !b.src ? '' : (b.mode === 'tile'
    ? `background-image:url('${esc(b.src)}');background-repeat:repeat;background-position:0 0;background-size:${Math.round(b.tile || 200)}px auto;`
    : `background-image:url('${esc(b.src)}');background-repeat:no-repeat;background-position:center center;background-size:cover;`);
  const bgAttr = (b) => (b && b.src ? ` background="${esc(b.src)}"` : '');
  const ed = (name) => (opts.editor ? ` data-rz="${name}"` : '');
  const vmlOpen = (b, color) => !b || !b.src ? '' :
    `<!--[if gte mso 9]><v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:600px;mso-fit-shape-to-text:true"><v:fill type="${b.mode === 'tile' ? 'tile' : 'frame'}" src="${esc(b.src)}" color="${color}" /><v:textbox inset="0,0,0,0" style="mso-fit-shape-to-text:true"><![endif]-->`;
  const vmlClose = (b) => (!b || !b.src ? '' : '<!--[if gte mso 9]></v:textbox></v:rect><![endif]-->');
  const vmlBody = !bg.outer || !bg.outer.src ? '' :
    `<!--[if gte mso 9]><v:background xmlns:v="urn:schemas-microsoft-com:vml" fill="t"><v:fill type="${bg.outer.mode === 'tile' ? 'tile' : 'frame'}" src="${esc(bg.outer.src)}" color="${outerColor}"/></v:background><![endif]-->`;

  return `<!DOCTYPE html><html lang="sl" xmlns:v="urn:schemas-microsoft-com:vml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><title>${esc(opts.subject)}</title>
<style>
  @media (max-width:620px){ .px{padding-left:22px !important;padding-right:22px !important} .h1{font-size:23px !important} }
  a{color:${C.navy}}
</style>${opts.editor && opts.editorCss ? `<style>${opts.editorCss}</style>` : ''}</head>
<body style="margin:0;padding:0;background-color:${outerColor}">${vmlBody}
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${pre}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${outerColor}">
<tr><td align="center" valign="top" bgcolor="${outerColor}"${bgAttr(bg.outer)}${ed('outer')} style="${bgCss(bg.outer)}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:${cardColor}" bgcolor="${cardColor}">
    <tr><td style="padding:0"><img src="${esc(opts.headerSrc)}" alt="Ipavčev kulturni center Šentjur" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>
    <tr><td valign="top" bgcolor="${cardColor}"${bgAttr(bg.card)}${ed('card')} style="${bgCss(bg.card)}">${vmlOpen(bg.card, cardColor)}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td class="px" style="padding:36px 40px 8px">
          <h1 class="h1" style="margin:0;font-family:${FONT};font-size:27px;line-height:1.25;font-weight:bold;color:${C.ink}">${esc(opts.subject)}</h1>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:14px 0 24px"><tr><td width="46" height="5" bgcolor="${C.terra}" style="font-size:0;line-height:0">&nbsp;</td></tr></table>
          ${body}
        </td></tr>
        ${imgs}
      </table>${vmlClose(bg.card)}
    </td></tr>
    <tr><td class="px" bgcolor="${C.navy}" style="background:${C.navy};padding:26px 40px">
      <p style="margin:0;font-family:${FONT};font-size:13px;line-height:1.6;color:${C.light}">${footer}</p>
      ${optOut}
    </td></tr>
  </table>
</td></tr></table>
</td></tr>
</table>
</body></html>`;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { render };
else window.EmailTpl = { render };
})();
