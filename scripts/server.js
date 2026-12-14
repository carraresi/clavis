import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const root = new URL('../web/', import.meta.url);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};

export function localServer() {
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    const route = req.url.split('?')[0];
    const path = route === '/' ? 'index.html' : route.slice(1);
    const type = types[extname(path)];
    if (!type || !/^(locales\/)?[\w-]+\.\w+$/.test(path)) {
      res.writeHead(404).end();
      return;
    }
    try {
      const file = await readFile(new URL(path, root));
      res.writeHead(200, { 'Content-Type': type }).end(file);
    } catch (error) {
      res.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
    }
  });
}
