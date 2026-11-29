/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Serves the built site in dist/ from a subfolder, the way GitHub Pages or a shared host would, so that an
// address which only works at the root of a host shows up as a 404 here and not after publishing.
//
//   npm run build && npm run preview      then open http://localhost:8081/games/city/
//   node tools/preview.js 9000 /city/     another port, another folder

import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '..', 'dist');
const port = Number(process.argv[2]) || 8081;
const base = `/${(process.argv[3] || '/games/city/').replace(/^\/+|\/+$/g, '')}/`;

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.woff': 'font/woff',
  '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
};

http.createServer((request, response) => {
  const asked = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  const send = (status, type, body) => {
    console.log(`${status} ${asked}`);
    response.writeHead(status, {'Content-Type': type, 'Cache-Control': 'no-store'});
    response.end(body);
  };

  if (!asked.startsWith(base)) return send(404, 'text/plain', `Nothing here. The site is at ${base}\n`);

  let file = path.join(dist, asked.slice(base.length));
  if (!file.startsWith(dist)) return send(404, 'text/plain', 'Not found\n');
  if (asked.endsWith('/')) file = path.join(file, 'index.html');

  fs.readFile(file, (error, body) => {
    if (error) return send(404, 'text/plain', 'Not found\n');
    send(200, types[path.extname(file)] || 'application/octet-stream', body);
  });
}).listen(port, () => console.log(`Serving dist/ at http://localhost:${port}${base}`));
