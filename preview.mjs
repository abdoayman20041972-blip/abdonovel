// سيرفر محلي بسيط لمعاينة dist/ — من غير أي مكتبات.
// التشغيل: node preview.mjs  ثم افتح http://localhost:4173
// لو حبيت تجرب القفل محليًا: PREVIEW_USER=salma PREVIEW_PASS=1234 node preview.mjs

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const port = Number(process.env.PORT || 4173);
const user = process.env.PREVIEW_USER || '';
const pass = process.env.PREVIEW_PASS || '';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};

function authorized(request) {
  if (!user && !pass) return true;
  const header = request.headers.authorization || '';
  if (!header.startsWith('Basic ')) return false;
  const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  return decoded === `${user}:${pass}`;
}

// أول ملف موجود من القايمة (Pages بيعمل نفس الحاجة: /x ← x/index.html)
async function pick(candidates) {
  for (const candidate of candidates) {
    try {
      const info = await fs.stat(candidate);
      if (info.isFile()) return candidate;
    } catch (error) { /* جرّب اللي بعده */ }
  }
  throw new Error('مش موجود');
}

const server = http.createServer(async (request, response) => {
  if (!authorized(request)) {
    response.writeHead(401, {
      'WWW-Authenticate': 'Basic realm="salma", charset="UTF-8"',
      'Content-Type': 'text/plain; charset=utf-8',
    });
    response.end('محتاج كلمة سر.');
    return;
  }

  const url = new URL(request.url, `http://localhost:${port}`);
  const base = path.join(root, decodeURIComponent(url.pathname));
  const candidates = url.pathname.endsWith('/')
    ? [path.join(base, 'index.html')]
    : [base, `${base}.html`, path.join(base, 'index.html')];
  if (!base.startsWith(root)) {
    response.writeHead(403).end('ممنوع');
    return;
  }

  try {
    const file = await pick(candidates);
    const data = await fs.readFile(file);
    response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    response.end(data);
  } catch (error) {
    try {
      const data = await fs.readFile(path.join(root, 'index.html'));
      response.writeHead(200, { 'Content-Type': TYPES['.html'] });
      response.end(data);
    } catch (inner) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('مش موجود');
    }
  }
});

server.listen(port, () => {
  console.log(`المعاينة شغالة على http://localhost:${port}`);
});
