import http from 'node:http';
import { loadEnvFile } from 'node:process';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADDRESS, CHAINS, FEEDS } from '../src/chains.js';
import { createActivityLoader, ProviderError, readCursor } from './blockscout.js';

try { loadEnvFile(); } catch (error) { if (error.code !== 'ENOENT') throw error; }

const DIST = fileURLToPath(new URL('../dist', import.meta.url));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
};
const loadActivity = createActivityLoader();
const port = Number(process.env.PORT ?? 4173);
const host = '127.0.0.1';

function json(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

const server = http.createServer(async (request, response) => {
  const allowedHosts = [`${host}:${port}`, `localhost:${port}`];
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  if (!allowedHosts.includes(request.headers.host)) return json(response, 403, { error: 'Invalid local host.' });
  if (!['GET', 'HEAD'].includes(request.method)) return json(response, 405, { error: 'Method not allowed.' });

  try {
    const url = new URL(request.url, `http://${host}:${port}`);
    if (url.pathname === '/api/activity') {
      if (request.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(request.headers['sec-fetch-site'])) return json(response, 403, { error: 'Use the local app to query activity.' });
      const address = url.searchParams.get('address')?.trim().toLowerCase();
      const chainId = url.searchParams.get('chain');
      const feed = url.searchParams.get('feed');
      if (!ADDRESS.test(address) || !Object.hasOwn(CHAINS, chainId) || !FEEDS.includes(feed)) {
        return json(response, 400, { error: 'Enter a valid EVM address, network and history feed.' });
      }
      let cursor;
      try {
        cursor = readCursor(url.searchParams.get('cursor'));
      } catch {
        return json(response, 400, { error: 'Invalid history cursor.' });
      }
      return json(response, 200, await loadActivity(chainId, feed, address, cursor));
    }

    const name = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
    const file = resolve(DIST, '.' + name);
    if (!file.startsWith(DIST + sep)) return json(response, 404, { error: 'File not found.' });
    const details = await stat(file).catch(() => null);
    if (!details?.isFile()) return json(response, 404, { error: 'File not found.' });
    response.writeHead(200, {
      'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
      'Content-Length': details.size,
      'Cache-Control': name.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    if (request.method === 'HEAD') return response.end();
    createReadStream(file).on('error', () => response.destroy()).pipe(response);
  } catch (error) {
    if (response.headersSent) return response.destroy();
    return json(response, error instanceof ProviderError ? error.status : 500, {
      error: error instanceof ProviderError ? error.message : 'The local server could not complete the request.',
    });
  }
});

server.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use. Set PORT to use another port.` : error.message);
  process.exitCode = 1;
});
server.listen(port, host, () => console.log(`Wallet Graph is ready at http://${host}:${port}`));
