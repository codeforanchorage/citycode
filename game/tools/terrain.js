/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Prints a town's terrain and district map as text, for laying out districts by hand.
//
//   node tools/out/terrain.cjs mill          the town as its data file defines it
//   node tools/out/terrain.cjs mill 1234     the same town with a different terrain seed
//   node tools/out/terrain.cjs mill - trees  show trees as ^ rather than by district
//
// Water is ~, open land shows the letter of its district, and land under trees shows it in lower case. Where
// the town is founded with a growth line, land outside the line is shown as a dot.

import { readTown } from './data.js';
import { lineFromShapes } from '../src/growthLine.ts';
import { MapGenerator } from '../src/mapGenerator.js';
import { Random } from '../src/random.ts';
import { makeSeededSource } from '../src/seededRandom.ts';
import { CHANNEL, RIVER, WOODS_HIGH, WOODS_LOW } from '../src/tileValues.ts';
import { TownZoning } from '../src/zoning.ts';

var id = process.argv[2] || 'mill';
var town = readTown(id);
var seed = process.argv[3] === undefined || process.argv[3] === '-' ? town.seed : process.argv[3] - 0;

Random.setSource(makeSeededSource(seed));
var map = MapGenerator(undefined, undefined, town.terrain);
var zoning = new TownZoning(town, {}, map.width, map.height);
var line = town.growthLine ? lineFromShapes(map.width, map.height, town.growthLine) : null;

var water = 0;
var lines = [];
for (var y = 0; y < map.height; y++) {
  var text = '';
  for (var x = 0; x < map.width; x++) {
    var tile = map.getTileValue(x, y);
    if (tile >= RIVER && tile <= CHANNEL + 16 && tile < WOODS_LOW) {
      text += '~';
      water++;
    } else if (line !== null && !line[y * map.width + x]) {
      text += '.';
    } else if (tile >= WOODS_LOW && tile <= WOODS_HIGH) {
      text += process.argv[4] === 'trees' ? '^' : zoning.districtKeyAt(x, y).toLowerCase();
    } else {
      text += zoning.districtKeyAt(x, y);
    }
  }
  lines.push((y < 10 ? ' ' : '') + y + ' ' + text);
}

console.log(town.name + ', seed ' + seed + ', water ' + Math.round(100 * water / (map.width * map.height)) + '%');
console.log('   ' + '0123456789'.repeat(12));
console.log(lines.join('\n'));
