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
//
// Water is ~, trees are ^, open land shows the letter of its district.

import { MapGenerator } from '../src/mapGenerator.js';
import { Random } from '../src/random.ts';
import { makeSeededSource } from '../src/seededRandom.ts';
import { CHANNEL, RIVER, WOODS_HIGH, WOODS_LOW } from '../src/tileValues.ts';
import { TownZoning } from '../src/zoning.ts';

var fs = require('fs');
var path = require('path');

var id = process.argv[2] || 'mill';
var town = JSON.parse(fs.readFileSync(path.join('data', 'towns', id + '.json'), 'utf8'));
var seed = process.argv[3] === undefined ? town.seed : process.argv[3] - 0;

Random.setSource(makeSeededSource(seed));
var map = MapGenerator();
var zoning = new TownZoning(town, {}, map.width, map.height);

var water = 0;
var lines = [];
for (var y = 0; y < map.height; y++) {
  var line = '';
  for (var x = 0; x < map.width; x++) {
    var tile = map.getTileValue(x, y);
    if (tile >= RIVER && tile <= CHANNEL + 16 && tile < WOODS_LOW) {
      line += '~';
      water++;
    } else if (tile >= WOODS_LOW && tile <= WOODS_HIGH) {
      line += process.argv[4] === 'trees' ? '^' : zoning.districtKeyAt(x, y).toLowerCase();
    } else {
      line += zoning.districtKeyAt(x, y);
    }
  }
  lines.push((y < 10 ? ' ' : '') + y + ' ' + line);
}

console.log(town.name + ', seed ' + seed + ', water ' + Math.round(100 * water / (map.width * map.height)) + '%');
console.log('   ' + '0123456789'.repeat(12));
console.log(lines.join('\n'));
