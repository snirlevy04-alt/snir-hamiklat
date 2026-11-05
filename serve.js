#!/usr/bin/env node
/* Snir HaMiklat — zero-dependency static server for local use.
   Usage:  node serve.js [port]        (default 8080) */

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.argv[2]) || 8080;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0].split('#')[0]);

  let file = path.join(ROOT, path.normalize(rel).replace(/^([\\/])+/, ''));
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  // Serve index.html for any directory URL, the way GitHub Pages does.
  if (rel.endsWith('/') || isDir(file)) file = path.join(file, 'index.html');

  fs.readFile(file, (err, buf) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    }).end(buf);
  });
});

function isDir(p) {
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
}

server.listen(PORT, () => {
  console.log(`שניר מלך המקלט → http://localhost:${PORT}`);
  console.log('Ctrl+C to stop.');
});
