// Zero-dependency static server for the HyperBeat web game.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('.', import.meta.url));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const port = Number(process.env.PORT || 4175);
createServer(async (req, res) => {
  const pathname = (req.url || '/').split('?')[0];
  const rel = (pathname === '/' || pathname === '') ? 'index.html' : pathname.replace(/^\//, '');
  const file = normalize(join(ROOT, rel));
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end('not found'); }
  let body;
  try { body = await readFile(file); }
  catch { res.writeHead(500); return res.end('read error'); } // e.g. directory path: never crash the process
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
  res.end(body);
}).listen(port, () => console.log(`HyperBeat game on http://localhost:${port}`));
