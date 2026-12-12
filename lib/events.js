(function () {
'use strict';
// Reads upcoming events from the IKC events page
// (https://www.knjiznica-sentjur.si/ikc/dogodki/, a WordPress/JetEngine listing).
// parseEvents works on any DOM-like tree (browser DOM or node-html-parser).

const EVENTS_URL = 'https://www.knjiznica-sentjur.si/ikc/dogodki/';
const MONTHS = ['januar', 'februar', 'marec', 'april', 'maj', 'junij', 'julij', 'avgust', 'september', 'oktober', 'november', 'december'];
const DAYS = ['nedelja', 'ponedeljek', 'torek', 'sreda', 'četrtek', 'petek', 'sobota'];
const DATE_RE = new RegExp(
  '(' + DAYS.join('|') + '),\\s*(\\d{1,2})\\.\\s*(' + MONTHS.join('|') + ')\\s+(\\d{4}),?\\s*' +
  '(\\d{1,2}[:.]\\d{2}(?:\\s*(?:in|,|-|–)\\s*\\d{1,2}[:.]\\d{2})*)?', 'i');
const VENUE_RE = /^(IKC(?:\s+(?:velika|mala)\s+dvorana|\s+Šentjur|\s+avla|\s+galerija|\s+preddverje)?)/i;

const clean = (s) => String(s || '').replace(/[ \s]+/g, ' ').trim();
const visible = (el) => !(el.closest && el.closest('.elementor-hidden-desktop'));

function parseExcerpt(text) {
  const t = clean(text);
  const m = t.match(DATE_RE);
  if (!m) return { label: '', date: null, time: '', venue: '', price: '', description: t };
  const label = clean(t.slice(0, m.index));
  const [, , d, mon, y, time] = m;
  const date = `${y}-${String(MONTHS.indexOf(mon.toLowerCase()) + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  let rest = clean(t.slice(m.index + m[0].length));
  let venue = '';
  const v = rest.match(VENUE_RE);
  if (v) { venue = v[1]; rest = clean(rest.slice(v[0].length)); }
  let price = '';
  const p = rest.match(/Vstopnina:\s*(.+?)(?=\s*(?:\(Nakup|mojekarte|Eventim|https?:|Organizator:|\.\.\.$|$))/i);
  if (p) price = clean(p[1]).replace(/[.,;:\s]+$/, '');
  if ((price.match(/\(/g) || []).length > (price.match(/\)/g) || []).length) price = clean(price.slice(0, price.lastIndexOf('(')));
  if (!/\d/.test(price)) price = '';
  if (price.length > 70) price = price.slice(0, 67).replace(/\s+\S*$/, '') + '…';
  const description = clean(rest.replace(/Vstopnina:.*?(?=(Žanr:|$))/i, '').replace(/https?:\/\/\S+/g, '')).replace(/\.\.\.$/, '…');
  return { label, date, time: time ? clean(time).replace(/\./g, ':') : '', venue, price, description };
}

function parseEvents(root, baseUrl = EVENTS_URL) {
  const out = [];
  const seen = new Set();
  for (const it of root.querySelectorAll('.jet-listing-grid__item')) {
    const linkEl = it.querySelectorAll('a').find
      ? it.querySelectorAll('a').find((a) => /\/ikc_vabi\//.test(a.getAttribute('href') || ''))
      : [...it.querySelectorAll('a')].find((a) => /\/ikc_vabi\//.test(a.getAttribute('href') || ''));
    if (!linkEl) continue;
    const url = new URL(linkEl.getAttribute('href'), baseUrl).href;
    if (seen.has(url)) continue;
    seen.add(url);
    const pick = (sel) => { const all = [...it.querySelectorAll(sel)]; return all.find(visible) || all[0]; };
    const titleEl = pick('h1, h2, h3, h4');
    let title = clean(titleEl ? titleEl.textContent : linkEl.textContent);
    const cancelled = /^(ODPOVEDANO|PRESTAVLJENO)\b/i.test(title);
    const status = cancelled ? (title.match(/^(\w+)/)[1].toUpperCase()) : '';
    title = title.replace(/^(ODPOVEDANO|PRESTAVLJENO)\s*:\s*/i, '');
    const pEl = pick('p');
    const info = parseExcerpt(pEl ? pEl.textContent : '');
    const img = pick('img');
    let image = img ? (img.getAttribute('src') || img.getAttribute('data-src') || '') : '';
    if (image) image = new URL(image, baseUrl).href;
    out.push({ id: url, url, title, cancelled, status, image, ...info });
  }
  return out;
}

const SHORT_DAYS = ['ned', 'pon', 'tor', 'sre', 'čet', 'pet', 'sob'];
function formatWhen(ev) {
  if (!ev.date) return '';
  const [y, m, d] = ev.date.split('-').map(Number);
  const wd = SHORT_DAYS[new Date(y, m - 1, d).getDay()];
  return `${wd} ${d}. ${m}. ${y}` + (ev.time ? ' · ' + ev.time : '');
}

const api = { EVENTS_URL, parseEvents, parseExcerpt, formatWhen };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else window.IkcEvents = api;
})();
