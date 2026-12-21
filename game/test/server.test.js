import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import http from 'node:http';

// Live-server regression test: the kiosk boot URL carries a query string on
// `/` (game/?autoplay=1&...), and any directory/traversal path must not kill
// the process. Spawns the real server on a test-only port; localhost only.
const PORTS = [4179, 4181, 4183]; // first free wins (a just-crashed run can hold one in TIME_WAIT)
let BASE = '';
let proc = null;

function get(path) {
  return new Promise((resolve, reject) => {
    const req = http.get(BASE + path, res => {
      let body = '';
      res.on('data', c => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', reject);
    req.setTimeout(5000, () => req.destroy(new Error('timeout')));
  });
}

async function waitForBoot() {
  const deadline = Date.now() + 10000;
  for (;;) {
    try {
      const r = await get('/');
      if (r.status === 200) return;
    } catch { /* not up yet */ }
    if (Date.now() > deadline) throw new Error('server did not boot in time');
    await new Promise(r => setTimeout(r, 200));
  }
}

before(async () => {
  const serverPath = fileURLToPath(new URL('../server.js', import.meta.url));
  let lastErr = null;
  for (const port of PORTS) {
    proc = spawn(process.execPath, [serverPath], {
      env: { ...process.env, PORT: String(port) },
      stdio: 'ignore',
    });
    BASE = `http://127.0.0.1:${port}`;
    try {
      await waitForBoot();
      return;
    } catch (e) {
      lastErr = e;
      proc.kill();
      proc = null;
    }
  }
  throw lastErr ?? new Error('server did not boot in time');
});

after(() => { if (proc) proc.kill(); });

test('root URL with kiosk query string serves the game, not a crash', async () => {
  const r = await get('/?autoplay=1&bpm=120&minutes=1&meter=5');
  assert.equal(r.status, 200);
  assert.match(r.body, /<title>HyperBeat<\/title>/);
});

test('unknown path is a 404 and the server stays up', async () => {
  const r = await get('/no-such-file.js');
  assert.equal(r.status, 404);
  const again = await get('/');
  assert.equal(again.status, 200);
});

test('directory and traversal paths cannot escape the game root', async () => {
  for (const p of ['/test/', '/..%2f..%2fpackage.json', '/..%5c..%5cpackage.json']) {
    const r = await get(p);
    assert.ok(r.status === 404 || r.status === 500, `${p} -> ${r.status}`);
    assert.doesNotMatch(r.body, /hyperbeat-game/);
  }
  const again = await get('/');
  assert.equal(again.status, 200);
});
