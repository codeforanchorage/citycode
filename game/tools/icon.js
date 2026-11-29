/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Draws the site's icon, a house on its lot, and writes it to images/ at the sizes the pages ask for. The
// drawing is ours: it is the grid of letters below, not a tile from the game. Run `npm run icon` after a change.

import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));

const colours = {
  '.': [0x5a, 0x9e, 0x48], // grass
  'r': [0x55, 0x55, 0x5a], // road
  'l': [0xe8, 0xe8, 0xe0], // lane marking
  'R': [0x7a, 0x4a, 0x2e], // roof
  'w': [0xf2, 0xe8, 0xc8], // wall
  'b': [0x3c, 0x6e, 0xa8], // window
  'd': [0x3a, 0x2a, 0x1c], // door
};

const drawing = [
  '................',
  '.......RR.......',
  '......RRRR......',
  '.....RRRRRR.....',
  '....RRRRRRRR....',
  '...RRRRRRRRRR...',
  '..RRRRRRRRRRRR..',
  '...wwwwwwwwww...',
  '...wbbwwwwbbw...',
  '...wbbwwwwbbw...',
  '...wwwwwwwwww...',
  '...wwwwddwwww...',
  '...wwwwddwwww...',
  '................',
  'rrrrrrrrrrrrrrrr',
  'rllrrllrrllrrllr',
];

if (drawing.length !== 16 || drawing.some(row => row.length !== 16)) throw new Error('The drawing must be 16 by 16.');

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(body));
  return Buffer.concat([length, body, crc]);
}

// Each letter of the drawing becomes a square of `scale` by `scale` pixels
function png(scale) {
  const size = 16 * scale;
  const rows = Buffer.alloc(size * (1 + size * 3));
  let at = 0;

  for (let y = 0; y < size; y++) {
    rows[at++] = 0; // no filter on this row
    for (let x = 0; x < size; x++) {
      const colour = colours[drawing[Math.floor(y / scale)][Math.floor(x / scale)]];
      rows[at++] = colour[0];
      rows[at++] = colour[1];
      rows[at++] = colour[2];
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bits per channel
  header[9] = 2; // red, green, blue

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(rows, {level: 9})),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const [name, scale] of [['favicon.png', 2], ['icon-192.png', 12]]) {
  const file = path.resolve(here, '..', 'images', name);
  fs.writeFileSync(file, png(scale));
  console.log(`Wrote images/${name}, ${16 * scale} pixels square.`);
}
