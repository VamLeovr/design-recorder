import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
};

function safePathFromUrl(rootDir, urlPath) {
  const clean = String(urlPath ?? '/').split('?')[0].split('#')[0];
  const relativePath = clean === '/' ? '/index.html' : clean;
  const fullPath = normalize(join(rootDir, relativePath));
  if (!fullPath.startsWith(rootDir)) {
    return null;
  }
  return fullPath;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => {
      chunks.push(chunk);
    });
    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', reject);
  });
}

function isHttpUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeHeaders(headersLike) {
  const result = {};
  if (!headersLike || typeof headersLike !== 'object') return result;
  for (const [key, value] of Object.entries(headersLike)) {
    if (!key) continue;
    result[String(key)] = String(value ?? '');
  }
  return result;
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

export async function proxyCloudRequest(payload, fetchImpl = fetch) {
  const targetUrl = String(payload?.url ?? '').trim();
  const init = payload?.init && typeof payload.init === 'object' ? payload.init : {};

  if (!isHttpUrl(targetUrl)) {
    throw new Error('invalid target url');
  }

  const method = String(init.method ?? 'POST').toUpperCase();
  const headers = sanitizeHeaders(init.headers);
  const body = typeof init.body === 'string' ? init.body : '';

  const response = await fetchImpl(targetUrl, {
    method,
    headers,
    body
  });
  const responseText = await response.text();
  const contentType = response.headers.get('content-type') || 'application/json; charset=utf-8';

  return {
    status: response.status,
    contentType,
    body: responseText
  };
}

async function handleCloudProxy(req, res, fetchImpl) {
  try {
    const raw = await readBody(req);
    const payload = raw ? JSON.parse(raw) : {};
    const proxied = await proxyCloudRequest(payload, fetchImpl);

    res.writeHead(proxied.status, { 'Content-Type': proxied.contentType });
    res.end(proxied.body);
  } catch (error) {
    const status = error?.message === 'invalid target url' ? 400 : 502;
    sendJson(res, status, {
      error: error?.message || 'proxy request failed'
    });
  }
}

export function createDemoServer({
  rootDir,
  fetchImpl = fetch
}) {
  return createServer(async (req, res) => {
    const reqPath = String(req.url ?? '/').split('?')[0];

    if (req.method === 'POST' && reqPath === '/api/cloud-proxy') {
      await handleCloudProxy(req, res, fetchImpl);
      return;
    }

    const requestedPath = safePathFromUrl(rootDir, req.url ?? '/');
    if (!requestedPath) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    let filePath = requestedPath;
    if (existsSync(filePath) && statSync(filePath).isDirectory()) {
      filePath = join(filePath, 'index.html');
    }

    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const ext = extname(filePath).toLowerCase();
    const contentType = mimeTypes[ext] ?? 'application/octet-stream';
    const body = readFileSync(filePath);

    res.writeHead(200, { 'Content-Type': contentType });
    res.end(body);
  });
}
