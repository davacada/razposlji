'use strict';
process.env.RZ_MS_AUTHORITY = 'http://127.0.0.1:8091';
process.env.RZ_MS_GRAPH = 'http://127.0.0.1:8092';
process.env.RZ_SMS_CLOUD = 'http://127.0.0.1:8096/3rdparty/v1';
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

  // --- SMS through the cloud relay
  const cloudGot = [];
  const cloud = http.createServer((req, res) => {
    if (req.headers.authorization !== 'Basic ' + Buffer.from('CLOUDU:cloudp').toString('base64')) { res.writeHead(401); return res.end(); }
    if (req.url === '/3rdparty/v1/devices') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('[{"id":"d1","name":"IKC phone"}]'); }
    let b = ''; req.on('data', (x) => (b += x)); req.on('end', () => { cloudGot.push([req.url, JSON.parse(b)]); res.writeHead(202, { 'Content-Type': 'application/json' }); res.end('{"id":"c1"}'); });
  });
  await new Promise((r) => cloud.listen(8096, '127.0.0.1', r));
  const cloudSms = { mode: 'cloud', cloudUser: 'CLOUDU', cloudPass: 'cloudp', address: '' };
  assert.deepStrictEqual(await testPhone(cloudSms), { ok: true, devices: 1 });
  assert.strictEqual((await testPhone({ ...cloudSms, cloudPass: 'x' })).code, 'auth');
  const cr = await runCampaign({ rows: [c.rows[0]], columns: { email: 'E-pošta', phone: 'Telefon', name: 'Ime' }, channels: { email: false, sms: true },
    email: {}, smsText: 'Živjo {Ime}', settings: { ...settings, sms: cloudSms } }).done;
  assert.deepStrictEqual(cr.results.map((r) => r.status), ['sent']);
  assert.deepStrictEqual(cloudGot[0], ['/3rdparty/v1/messages', { textMessage: { text: 'Živjo Ana' }, phoneNumbers: ['+38641123456'] }]);
  cloud.close();

  // --- IKC events page
  const { parse } = require('node-html-parser');
  const E = require('../lib/events');
  const evs = E.parseEvents(parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'dogodki.html'), 'utf8')));
  assert.strictEqual(evs.length, 4);
  assert.deepStrictEqual([evs[0].title, evs[0].cancelled], ['Gospodarji neumnosti', true]);
  assert.deepStrictEqual([evs[1].date, evs[1].time, evs[1].venue, evs[1].price, evs[1].label], ['2026-12-15', '19:00', 'IKC velika dvorana', '23,90 €', 'Romantična komedija']);
  assert.strictEqual(evs[2].url, 'https://www.knjiznica-sentjur.si/ikc_vabi/stirje-neustrasni/');
  assert.strictEqual(evs[2].time, '09:00 in 10:30');
  assert.strictEqual(evs[2].price, '');
  assert.strictEqual(E.formatWhen(evs[1]), 'tor 15. 12. 2026 · 19:00');

  // --- Microsoft 365: fake sign-in server + fake Graph
  const msauth = require('../lib/msauth');
  let lastRefresh = 'rt-1', graphMails = [];
  const authority = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname.endsWith('/authorize')) {
      assert.strictEqual(u.searchParams.get('code_challenge_method'), 'S256');
      assert.ok(u.searchParams.get('scope').includes('Mail.Send'));
      res.writeHead(302, { Location: `${u.searchParams.get('redirect_uri')}/?code=abc&state=${u.searchParams.get('state')}` });
      return res.end();
    }
    let b = ''; req.on('data', (x) => (b += x));
    req.on('end', () => {
      const q = new URLSearchParams(b);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (q.get('grant_type') === 'authorization_code') {
        assert.strictEqual(q.get('code'), 'abc'); assert.ok(q.get('code_verifier'));
        return res.end(JSON.stringify({ access_token: 'at-1', refresh_token: 'rt-1', expires_in: 3600 }));
      }
      assert.strictEqual(q.get('refresh_token'), lastRefresh);
      lastRefresh = 'rt-2';
      res.end(JSON.stringify({ access_token: 'at-2', refresh_token: 'rt-2', expires_in: 3600 }));
    });
  });
  await new Promise((r) => authority.listen(8091, '127.0.0.1', r));
  const graph = http.createServer((req, res) => {
    if (req.url.startsWith('/v1.0/me?')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ displayName: 'David Mosquera', mail: 'david@ikc.example' })); }
    let b = ''; req.on('data', (x) => (b += x));
    req.on('end', () => { assert.strictEqual(req.headers.authorization, 'Bearer at-2'); graphMails.push(Buffer.from(b, 'base64').toString()); res.writeHead(202); res.end(); });
  });
  await new Promise((r) => graph.listen(8092, '127.0.0.1', r));

  const login = await msauth.login({ clientId: 'cid', tenant: 'tid', openUrl: async (url) => {
    const r1 = await fetch(url, { redirect: 'manual' });       // the "browser" visits Microsoft
    await fetch(r1.headers.get('location'));                     // and is sent back to the app
  } });
  assert.deepStrictEqual(login.account, { name: 'David Mosquera', email: 'david@ikc.example' });
  assert.strictEqual(login.refreshToken, 'rt-1');

  let saved = null;
  const msRun = runCampaign({
    rows: [c.rows[0]], columns: { email: 'E-pošta', phone: 'Telefon', name: 'Ime' },
    channels: { email: true, sms: false },
    email: { subject: 'Vabilo {Ime}', body: 'Pozdravljeni {Ime},\n\n{Dogodki}\n\nLep pozdrav', attachments: [],
      sections: { footer: { color: '#e6d8c5', dark: false }, body: { src: 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app-icon.png')).toString('base64'), mode: 'cover', color: '#efe6d8', dark: false } },
      events: [{ ...evs[1], imageData: 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '..', 'renderer', 'ikc-logo.png')).toString('base64') }] },
    smsText: '', onTokenRefresh: (rt) => { saved = rt; },
    email2: null,
    settings: { ...settings, mailMode: 'microsoft', ms: { clientId: 'cid', tenant: 'tid', refreshToken: 'rt-1', account: login.account } },
  });
  msRun.done.then(() => {});
  const msOut = await msRun.done;
  assert.deepStrictEqual(msOut.results.map((r) => r.status), ['sent'], JSON.stringify(msOut.results));
  assert.strictEqual(saved, 'rt-2', 'rotated refresh token is handed back for saving');
  const m = graphMails[0];
  assert.ok(/From: .*david@ikc\.example/.test(m), 'sent from the signed-in account');
  assert.ok(m.includes('Sam prjatla') && m.includes('cid:ev0@razposlji') && /Content-ID: <ev0@razposlji>/i.test(m), 'event with embedded picture');
  assert.ok(/PRIHAJAJO/.test(m), 'plain-text part lists events');
  assert.ok(/background-color:#e6d8c5|bgcolor=3D"#e6d8c5"|bgcolor="#e6d8c5"/.test(m.replace(/=\r?\n/g, '')), 'footer colour');
  assert.ok(/url\('cid:bgbody@razposlji'\)/.test(m.replace(/=\r?\n/g, '')) && /Content-ID: <bgbody@razposlji>/i.test(m), 'background picture embedded');
  authority.close(); graph.close();

  smtp.close(); phone.close();
  console.log('\nAll tests passed.');
})().catch((e) => { console.error(e); process.exit(1); });
