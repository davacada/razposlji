'use strict';
// Microsoft 365 sign-in (OAuth 2.0 authorization code + PKCE, loopback redirect)
// and sending through Microsoft Graph (/me/sendMail with a ready-made MIME message).
//
// Needs an app registration in Microsoft Entra ID (see README):
//   platform "Mobile and desktop applications", redirect URI http://localhost,
//   delegated permissions User.Read and Mail.Send.

const http = require('http');
const crypto = require('crypto');
const MailComposer = require('nodemailer/lib/mail-composer');

const SCOPES = 'offline_access openid profile User.Read Mail.Send';
const cfg = {
  authority: process.env.RZ_MS_AUTHORITY || 'https://login.microsoftonline.com',
  graph: process.env.RZ_MS_GRAPH || 'https://graph.microsoft.com',
};

const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function page(title, text, ok) {
  return `<!DOCTYPE html><html lang="sl"><meta charset="utf-8"><title>${title}</title>
<body style="margin:0;font-family:Arial,sans-serif;background:#e6d8c5;display:grid;place-items:center;height:100vh">
<div style="background:#fbf7f1;padding:32px 40px;border-top:6px solid ${ok ? '#c87c59' : '#8c5e65'};max-width:440px">
<h1 style="margin:0 0 8px;font-size:22px;color:#2b2622">${title}</h1><p style="color:#5a5048;line-height:1.5">${text}</p></div></body></html>`;
}

async function tokenRequest(tenant, params) {
  const res = await fetch(`${cfg.authority}/${tenant}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(data.error_description ? data.error_description.split('\r\n')[0] : `Sign-in failed (HTTP ${res.status})`);
    e.code = data.error || 'token_error';
    throw e;
  }
  return data;
}

async function me(accessToken) {
  const res = await fetch(`${cfg.graph}/v1.0/me?$select=displayName,mail,userPrincipalName`, { headers: { Authorization: 'Bearer ' + accessToken } });
  if (!res.ok) throw new Error(`Could not read the account (HTTP ${res.status})`);
  const d = await res.json();
  return { name: d.displayName || '', email: d.mail || d.userPrincipalName || '' };
}

// Opens the Microsoft sign-in page in the browser and waits for the answer.
// Resolves { account, refreshToken, accessToken, expiresAt }.
function login({ clientId, tenant = 'organizations', openUrl, timeoutMs = 5 * 60 * 1000, texts = {} }) {
  if (!clientId) return Promise.reject(Object.assign(new Error('Missing application (client) ID.'), { code: 'no_client_id' }));
  tenant = tenant || 'organizations';
  const verifier = b64url(crypto.randomBytes(32));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const state = b64url(crypto.randomBytes(16));
  const T = { okTitle: 'Signed in', okText: 'You can close this tab and return to Razpošlji.', badTitle: 'Sign-in failed', ...texts };

  return new Promise((resolve, reject) => {
    let done = false;
    const server = http.createServer(async (req, res) => {
      const u = new URL(req.url, 'http://localhost');
      if (u.pathname !== '/') { res.writeHead(404); return res.end(); }
      const finish = (err, val) => {
        if (done) return; done = true; clearTimeout(timer);
        setTimeout(() => server.close(), 200);
        err ? reject(err) : resolve(val);
      };
      if (u.searchParams.get('state') !== state) { res.writeHead(400); return res.end('state mismatch'); }
      const err = u.searchParams.get('error');
      if (err) {
        const msg = (u.searchParams.get('error_description') || err).split('\r\n')[0];
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(page(T.badTitle, msg, false));
        return finish(Object.assign(new Error(msg), { code: err }));
      }
      try {
        const redirect = `http://localhost:${server.address().port}`;
        const tok = await tokenRequest(tenant, {
          client_id: clientId, grant_type: 'authorization_code', code: u.searchParams.get('code'),
          redirect_uri: redirect, code_verifier: verifier, scope: SCOPES,
        });
        const account = await me(tok.access_token);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(page(T.okTitle, T.okText, true));
        finish(null, { account, refreshToken: tok.refresh_token, accessToken: tok.access_token, expiresAt: Date.now() + (tok.expires_in - 120) * 1000 });
      } catch (e) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(page(T.badTitle, e.message, false));
        finish(e);
      }
    });
    const timer = setTimeout(() => { if (!done) { done = true; server.close(); reject(Object.assign(new Error('Sign-in timed out.'), { code: 'timeout' })); } }, timeoutMs);
    server.listen(0, '127.0.0.1', () => {
      const redirect = `http://localhost:${server.address().port}`;
      const url = `${cfg.authority}/${tenant}/oauth2/v2.0/authorize?` + new URLSearchParams({
        client_id: clientId, response_type: 'code', redirect_uri: redirect, response_mode: 'query',
        scope: SCOPES, state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account',
      });
      Promise.resolve(openUrl(url)).catch((e) => { if (!done) { done = true; clearTimeout(timer); server.close(); reject(e); } });
    });
  });
}

// Keeps a fresh access token. onRefresh(newRefreshToken) lets the caller save the rotated token.
function tokenManager({ clientId, tenant = 'organizations', refreshToken, onRefresh = () => {} }) {
  let access = null, expiresAt = 0, rt = refreshToken;
  return {
    async get() {
      if (access && Date.now() < expiresAt) return access;
      if (!rt) throw Object.assign(new Error('Not signed in to Microsoft 365.'), { code: 'not_signed_in' });
      const tok = await tokenRequest(tenant || 'organizations', { client_id: clientId, grant_type: 'refresh_token', refresh_token: rt, scope: SCOPES });
      access = tok.access_token; expiresAt = Date.now() + (tok.expires_in - 120) * 1000;
      if (tok.refresh_token && tok.refresh_token !== rt) { rt = tok.refresh_token; onRefresh(rt); }
      return access;
    },
  };
}

function buildMime(mail) {
  return new Promise((resolve, reject) => new MailComposer(mail).compile().build((e, buf) => (e ? reject(e) : resolve(buf))));
}

// Sends a nodemailer-style mail object through Graph. Graph accepts up to 4 MB per message this way.
async function graphSend(tokens, mail) {
  const mime = await buildMime(mail);
  const body = mime.toString('base64');
  if (body.length > 4 * 1024 * 1024) throw Object.assign(new Error('Email is larger than 4 MB (with attachments). Use smaller pictures or fewer attachments.'), { code: 'too_large' });
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`${cfg.graph}/v1.0/me/sendMail`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + (await tokens.get()), 'Content-Type': 'text/plain' },
      body,
    });
    if (res.status === 202 || res.ok) return;
    if (res.status === 429 || res.status === 503) {
      const wait = Math.min(60, Number(res.headers.get('retry-after')) || 10);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    const d = await res.json().catch(() => ({}));
    throw new Error(`Microsoft refused the email (HTTP ${res.status})${d.error?.message ? ': ' + d.error.message : ''}`);
  }
  throw new Error('Microsoft is limiting sending right now. Try again in a few minutes.');
}

module.exports = { login, tokenManager, graphSend, me, buildMime, cfg, SCOPES };
