// Emberkeep — tiny static dev server. Serves this repository's root on
// port 8080 so the game plays at http://localhost:8080/game/ with no build
// step and no network requests. Plain Node standard library only.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url)).replace(/[/\\]+$/, '');
const port = Number(process.env.PORT || 8080);

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.ts': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    // Keep relative module imports under /game/ and preserve ?shot= and ?seed=.
    if (url.pathname === '/' || url.pathname === '/game') {
      res.writeHead(302, { location: '/game/' + url.search }).end();
      return;
    }
    const path = decodeURIComponent(url.pathname);
    let file = join(root, normalize(path).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(root + sep) && file !== root) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    // A directory serves its index.html.
    if (url.pathname.endsWith('/')) file = join(file, 'index.html');
    const bytes = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
    res.end(bytes);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(port, () => {
  console.log(`Emberkeep dev server: http://localhost:${port}/game/`);
});
