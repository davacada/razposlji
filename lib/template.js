(function () {
'use strict';
// Fills {Column name} placeholders with values from one contact row.
// Matching is case-insensitive and ignores spaces around the name.
// {{ and }} produce literal braces.

function norm(key) {
  return String(key).trim().toLowerCase();
}

function fill(template, row) {
  if (!template) return '';
  const lookup = {};
  for (const [k, v] of Object.entries(row || {})) lookup[norm(k)] = v == null ? '' : String(v);
  return String(template)
    .replace(/\{\{/g, '\u0000L')
    .replace(/\}\}/g, '\u0000R')
    .replace(/\{([^{}]+)\}/g, (whole, name) => {
      const key = norm(name);
      return Object.prototype.hasOwnProperty.call(lookup, key) ? lookup[key] : whole;
    })
    .replace(/\u0000L/g, '{')
    .replace(/\u0000R/g, '}');
}

// Placeholders in the template that no column provides.
function missingFields(template, columns) {
  const have = new Set((columns || []).map(norm));
  const out = new Set();
  String(template || '')
    .replace(/\{\{|\}\}/g, '')
    .replace(/\{([^{}]+)\}/g, (_, name) => {
      if (!have.has(norm(name))) out.add(name.trim());
    });
  return [...out];
}

// GSM-7 vs Unicode SMS segment count (č, š, ž are NOT in GSM-7 → Unicode).
const GSM7 =
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';
const GSM7_EXT = '^{}\\[~]|€';

function smsInfo(text) {
  text = String(text || '');
  let unicode = false;
  let units = 0;
  for (const ch of text) {
    if (GSM7.includes(ch)) units += 1;
    else if (GSM7_EXT.includes(ch)) units += 2;
    else { unicode = true; break; }
  }
  if (unicode) {
    const len = [...text].length;
    return { encoding: 'Unicode', length: len, segments: len <= 70 ? 1 : Math.ceil(len / 67) };
  }
  return { encoding: 'GSM-7', length: units, segments: units <= 160 ? 1 : Math.ceil(units / 153) };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { fill, missingFields, smsInfo };
else window.Tpl = { fill, missingFields, smsInfo };
})();
