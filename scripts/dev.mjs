import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import access from '../api/access.js';

const publicDir = new URL('../public/', import.meta.url);
const types = {html:'text/html', js:'text/javascript', css:'text/css', jpg:'image/jpeg'};
createServer(async (req, res) => {
  if (req.url === '/api/access') {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 4096) return res.writeHead(413).end();
    }
    try { req.body = JSON.parse(raw); } catch {}
    res.status = code => { res.statusCode = code; return res; };
    res.json = body => res.setHeader('Content-Type','application/json').end(JSON.stringify(body));
    return access(req, res);
  }
  const path = req.url === '/' ? '/index.html' : req.url;
  if (!/^\/[\w.-]+\.(html|css|js|jpg)$/.test(path)) return res.writeHead(404).end();
  try {
    const file = await readFile(new URL(path.slice(1), publicDir));
    res.writeHead(200, {'Content-Type': types[path.split('.').at(-1)], 'Cache-Control':'no-store'}).end(file);
  } catch {
    res.writeHead(404).end();
  }
}).listen(Number(process.env.PORT || 4180), '127.0.0.1', () => {
  console.log('DAY MART · http://127.0.0.1:' + (process.env.PORT || 4180));
});
