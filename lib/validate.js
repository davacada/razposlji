(function () {
'use strict';
// Shared by the app window and the sender.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isEmail(v) {
  return EMAIL_RE.test(String(v || '').trim());
}

// Turns local numbers into international format. Default country +386 (Slovenia):
// "041 123 456" → "+38641123456", "00386 41..." → "+38641...".
function normalizePhone(raw, countryCode) {
  countryCode = String(countryCode || '386').replace(/\D/g, '');
  let s = String(raw || '').trim();
  if (!s) return { ok: false, value: '', reason: 'empty' };
  s = s.replace(/[\s\-().\/]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  else if (s.startsWith('0')) s = '+' + countryCode + s.slice(1);
  else if (!s.startsWith('+') && s.startsWith(countryCode) && s.length > 9) s = '+' + s;
  else if (!s.startsWith('+')) s = '+' + countryCode + s;
  if (!/^\+\d{8,15}$/.test(s)) return { ok: false, value: s, reason: 'not a valid number' };
  return { ok: true, value: s };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { isEmail, normalizePhone };
else window.Valid = { isEmail, normalizePhone };
})();
