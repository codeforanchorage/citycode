/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Bundles the scripts in tools/ so that they can run under Node, with no browser. They use the game's own
// modules, so they need the same loader settings as the game.
//
//   npx webpack --config tools/webpack.headless.config.js && node tools/out/terrain.cjs mill

import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));

export default {
  mode: 'development',
  devtool: false,
  target: 'node',
  entry: {
    terrain: path.resolve(here, 'terrain.js'),
    growth: path.resolve(here, 'growth.js'),
    opening: path.resolve(here, 'opening.js'),
    cards: path.resolve(here, 'cards.js'),
    compare: path.resolve(here, 'compare.js'),
    goals: path.resolve(here, 'goals.js'),
    explore: path.resolve(here, 'explore.js'),
  },
  resolve: {
    extensions: ['.ts', '.tsx', '.js'],
    extensionAlias: {'.js': ['.js', '.ts']},
  },
  module: {
    rules: [{test: /\.([cm]?ts|tsx)$/, loader: 'ts-loader', options: {transpileOnly: true}}],
  },
  output: {
    path: path.resolve(here, 'out'),
    filename: '[name].cjs',
  },
};
