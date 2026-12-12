'use strict';
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');

const { normalizePhone, isEmail } = require('./validate');

// Reads the first sheet of .xlsx/.xls/.ods or a .csv (comma or semicolon) into rows.
function readContacts(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  let wb;
  if (ext === '.csv' || ext === '.txt') {
    let text = fs.readFileSync(filePath, 'utf8').replace(/^﻿/, '');
    // Slovenian Excel saves CSV with ';' — detect it from the header line.
    const first = text.split(/\r?\n/)[0] || '';
    const fs_ = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
    wb = XLSX.read(text, { type: 'string', FS: fs_, raw: true });
  } else {
    wb = XLSX.read(fs.readFileSync(filePath), { type: 'buffer' });
  }
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });
  const columns = rows.length ? Object.keys(rows[0]) : (XLSX.utils.sheet_to_json(sheet, { header: 1 })[0] || []);
  const clean = rows
    .map((r) => {
      const o = {};
      for (const c of columns) o[String(c).trim()] = String(r[c] ?? '').trim();
      return o;
    })
    .filter((r) => Object.values(r).some((v) => v !== ''));
  return { columns: columns.map((c) => String(c).trim()), rows: clean };
}

// Guess which columns hold email and phone, from header names (sl/en) or content.
function guessColumns(columns, rows) {
  const find = (re) => columns.find((c) => re.test(c));
  let email = find(/e-?mail|e-?pošta|posta|mail/i);
  let phone = find(/phone|mobile|gsm|telefon|tel\.?$|mobitel|številka|stevilka/i);
  if (!email) email = columns.find((c) => rows.some((r) => isEmail(r[c])));
  if (!phone) phone = columns.find((c) => c !== email && rows.some((r) => normalizePhone(r[c]).ok));
  return { email: email || '', phone: phone || '' };
}

module.exports = { readContacts, guessColumns, normalizePhone, isEmail };
