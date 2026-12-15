'use strict';
// Replaces the running Mac app with a newly downloaded one.
// 1. unpack the downloaded .zip next to the temp folder (ditto keeps the app's links and signature)
// 2. start a small script that waits until this app has quit, swaps the app bundle and opens it again
const { execFileSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

// The .app bundle this process runs from, e.g. /Applications/Razposlji.app
function currentBundle(execPath = process.execPath) {
  const m = execPath.match(/^(.*?\.app)\/Contents\/MacOS\//);
  return m ? m[1] : null;
}

// Can the app be swapped in place? Not when macOS runs it from a temporary read-only copy
// ("App Translocation", happens when it is opened from Downloads or a disk image).
function canReplace(bundle) {
  if (!bundle) return { ok: false, reason: 'not-bundle' };
  if (/\/AppTranslocation\//.test(bundle) || bundle.startsWith('/Volumes/')) return { ok: false, reason: 'translocated' };
  try {
    fs.accessSync(path.dirname(bundle), fs.constants.W_OK);
    fs.accessSync(bundle, fs.constants.W_OK);
  } catch { return { ok: false, reason: 'no-permission' }; }
  return { ok: true };
}

function unpack(zipPath, workDir) {
  fs.rmSync(workDir, { recursive: true, force: true });
  fs.mkdirSync(workDir, { recursive: true });
  execFileSync('/usr/bin/ditto', ['-x', '-k', zipPath, workDir]);
  const app = fs.readdirSync(workDir).find((n) => n.endsWith('.app'));
  if (!app) throw new Error('The download does not contain the app.');
  const full = path.join(workDir, app);
  try { execFileSync('/usr/bin/xattr', ['-cr', full]); } catch {}
  return full;
}

// Starts the swap script (detached) and returns; the caller then quits the app.
function scheduleSwap({ newApp, bundle, pid = process.pid, relaunch = true, log }) {
  const script = path.join(path.dirname(newApp), 'swap.sh');
  fs.writeFileSync(script, `#!/bin/bash
NEW="$1"; OLD="$2"; PID="$3"; RELAUNCH="$4"
for i in $(seq 1 120); do kill -0 "$PID" 2>/dev/null || break; sleep 0.5; done
rm -rf "$OLD.previous"
if mv "$OLD" "$OLD.previous" && /usr/bin/ditto "$NEW" "$OLD"; then
  rm -rf "$OLD.previous"; echo "updated"
else
  rm -rf "$OLD"; mv "$OLD.previous" "$OLD"; echo "failed"
fi
[ "$RELAUNCH" = "1" ] && /usr/bin/open "$OLD"
`, { mode: 0o755 });
  const out = log ? fs.openSync(log, 'w') : 'ignore';
  const child = spawn('/bin/bash', [script, newApp, bundle, String(pid), relaunch ? '1' : '0'], { detached: true, stdio: ['ignore', out, out] });
  child.unref();
  return child;
}

module.exports = { currentBundle, canReplace, unpack, scheduleSwap };
