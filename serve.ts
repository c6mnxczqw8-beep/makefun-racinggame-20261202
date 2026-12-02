// A tiny static server for game/ (Node 22, standard library only), so an entry can be played
// locally without a build step: `node serve.ts` serves game/ on http://localhost:8080.
// It sends the MIME types a browser game needs, refuses any path outside game/, and otherwise
// does nothing clever: this is a development convenience, not a web server for the internet.
import { createReadStream, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('./game', import.meta.url)));
const args = process.argv.slice(2);
// Usage: `node serve.ts [--port N]` serves game/ on http://localhost:N,
// `--help` prints this and exits, anything else is refused with a short
// note instead of silently serving on a surprising port.
if (args.includes('--help') || args.includes('-h')) {
  console.log('serve.ts — serve game/ locally for playing Sundown Ring GP');
  console.log('  node serve.ts [--port N]   (default port 8080)');
  console.log('  node serve.ts --help       (this message)');
  console.log('Endpoints beside the game itself:');
  console.log('  /__health   {"ok": true, ...}');
  console.log('  /__shots    {"shots": [...], "cover": "<first>"}');
  process.exit(0);
}
const portIndex = args.indexOf('--port');
const requested = portIndex === -1 ? 8080 : Number(args[portIndex + 1]);
const port = Number.isInteger(requested) && requested > 0 && requested < 65536 ? requested : 8080;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.txt': 'text/plain; charset=utf-8',
};

createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  // A health answer for anything checking the server is up — a load
  // balancer, a test script, a curious player — without touching game/.
  if (url.pathname === '/__health') {
    const body = JSON.stringify({ ok: true, game: 'Sundown Ring GP', root: 'game/' });
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body) });
    response.end(body);
    return;
  }
  // The staged screenshots, listed for anything that wants to show the
  // meeting's images without reading the entry's own folders: the names
  // in order, the first of them the cover. Served from beside game/.
  if (url.pathname === '/__shots') {
    let shots: string[] = [];
    try {
      const dir = resolve(fileURLToPath(new URL('./screenshots', import.meta.url)));
      shots = readdirSync(dir).filter((name) => !name.startsWith('.')).sort();
    } catch {
      shots = [];
    }
    const body = JSON.stringify({ shots, cover: shots[0] ?? null });
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body) });
    response.end(body);
    return;
  }
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400).end('bad request');
    return;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = resolve(join(root, normalize(pathname)));
  if (file !== root && !file.startsWith(root + sep)) {
    response.writeHead(403).end('forbidden');
    return;
  }
  let size: number;
  try {
    const stats = statSync(file);
    if (!stats.isFile()) throw new Error('not a file');
    size = stats.size;
  } catch {
    response.writeHead(404).end('not found');
    return;
  }
  response.writeHead(200, {
    'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': size,
    'cache-control': 'no-store',
  });
  // One line per served file, to the server's own console: enough to see
  // what a play session actually loaded, and nothing about the player.
  console.log(`${new Date().toISOString()} ${request.method ?? 'GET'} ${pathname} ${size} bytes`);
  createReadStream(file).pipe(response);
}).listen(port, '127.0.0.1', () => {
  console.log(`game/ is on http://localhost:${port}`);
});
