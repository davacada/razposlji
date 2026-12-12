'use strict';
// End-to-end test: fake SMTP server + fake Android SMS Gateway, real campaign run.
const assert = require('assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { SMTPServer } = require('smtp-server');
const { fill, missingFields, smsInfo } = require('../lib/template');
const { readContacts, guessColumns, normalizePhone } = require('../lib/contacts');
const { runCampaign, testSmtp, testPhone } = require('../lib/sender');

(async () => {
  // --- unit checks
  assert.strictEqual(fill('Pozdravljeni {Ime}, {{x}} {neznano}', { ime: 'Ana' }), 'Pozdravljeni Ana, {x} {neznano}');
  assert.deepStrictEqual(missingFields('{Ime} {Priimek} {Dvorana}', ['Ime', 'Priimek']), ['Dvorana']);
  assert.strictEqual(normalizePhone('041 123 456').value, '+38641123456');
  assert.strictEqual(normalizePhone('00386 31 555 666').value, '+38631555666');
  assert.strictEqual(normalizePhone('+43 664 1234567').value, '+436641234567');
  assert.strictEqual(normalizePhone('12').ok, false);
  assert.strictEqual(smsInfo('Hello').encoding, 'GSM-7');
  assert.strictEqual(smsInfo('Živjo').encoding, 'Unicode');
  assert.strictEqual(smsInfo('x'.repeat(161)).segments, 2);

  // --- contacts: semicolon CSV like Slovenian Excel exports
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rz-'));
  const csv = path.join(dir, 'kontakti.csv');
  fs.writeFileSync(csv, '﻿Ime;Priimek;E-pošta;Telefon\nAna;Novak;ana@example.si;041 123 456\nMarko;Kovač;;031-555-666\nNina;Zupan;nina@example;\n;;;\n');
  const c = readContacts(csv);
  assert.deepStrictEqual(c.columns, ['Ime', 'Priimek', 'E-pošta', 'Telefon']);
  assert.strictEqual(c.rows.length, 3);
  const g = guessColumns(c.columns, c.rows);
  assert.deepStrictEqual(g, { email: 'E-pošta', phone: 'Telefon' });

  // --- fake SMTP
  const mails = [];
  const smtp = new SMTPServer({
    authOptional: true, disabledCommands: ['STARTTLS'],
    onAuth(a, s, cb) { cb(null, { user: a.username }); },
    onData(stream, session, cb) { let d = ''; stream.on('data', (x) => (d += x)); stream.on('end', () => { mails.push({ to: session.envelope.rcptTo.map((r) => r.address), d }); cb(); }); },
  });
  await new Promise((r) => smtp.listen(2525, '127.0.0.1', r));

  // --- fake phone (current /messages API)
  const sms = [];
  const phone = http.createServer((req, res) => {
    if (req.headers.authorization !== 'Basic ' + Buffer.from('sms:geslo').toString('base64')) { res.writeHead(401); return res.end(); }
    if (req.url === '/health') { res.writeHead(200); return res.end('{"status":"pass"}'); }
    let b = ''; req.on('data', (x) => (b += x));
    req.on('end', () => { sms.push(JSON.parse(b)); res.writeHead(202, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ id: 'm' + sms.length })); });
  });
  await new Promise((r) => phone.listen(8089, '127.0.0.1', r));

  const settings = {
    smtp: { host: '127.0.0.1', port: 2525, user: 'david', pass: 'x', fromName: 'IKC Šentjur', fromAddress: 'info@example.si' },
    sms: { address: '127.0.0.1:8089', user: 'sms', pass: 'geslo' },
    emailDelayMs: 0, smsDelayMs: 0,
  };
  assert.strictEqual((await testSmtp(settings.smtp)).ok, true);
  assert.strictEqual((await testPhone(settings.sms)).ok, true);
  assert.strictEqual((await testPhone({ ...settings.sms, pass: 'narobe' })).ok, false);

  const attach = path.join(dir, 'plakat.txt');
  fs.writeFileSync(attach, 'poster');
  const events = [];
  const { done } = runCampaign({
    rows: c.rows, columns: { email: 'E-pošta', phone: 'Telefon', name: 'Ime' },
    channels: { email: true, sms: true },
    email: { subject: 'Vabilo za {Ime}', body: 'Pozdravljeni {Ime} {Priimek},\n\nvabimo vas.\nhttps://ikc-sentjur.si', attachments: [attach] },
    smsText: 'Zivjo {Ime}, vabljeni!', settings,
  }, (e) => events.push(e));
  const { results } = await done;

  const summary = results.map((r) => `${r.who}/${r.channel}/${r.status}`);
  console.log(summary.join('\n'));
  assert.deepStrictEqual(summary, [
    'Ana/email/sent', 'Ana/sms/sent',
    'Marko/email/skipped', 'Marko/sms/sent',
    'Nina/email/skipped', 'Nina/sms/skipped',
  ]);
  assert.strictEqual(mails.length, 1);
  assert.deepStrictEqual(mails[0].to, ['ana@example.si']);
  assert.ok(/plakat\.txt/.test(mails[0].d), 'attachment present');
  assert.ok(/cid:header@razposlji/.test(mails[0].d) && /Content-ID: <header@razposlji>/i.test(mails[0].d), 'designed email with embedded header');
  assert.ok(/IKC/.test(mails[0].d) || /=\?UTF-8\?/.test(mails[0].d), 'from name present');
  assert.deepStrictEqual(sms.map((s) => [s.phoneNumbers[0], s.textMessage.text]), [
    ['+38641123456', 'Zivjo Ana, vabljeni!'], ['+38631555666', 'Zivjo Marko, vabljeni!'],
  ]);
  assert.strictEqual(events.at(-1).done, events.at(-1).total);

  smtp.close(); phone.close();
  console.log('\nAll tests passed.');
})().catch((e) => { console.error(e); process.exit(1); });
