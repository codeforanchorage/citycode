/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// A small seeded random number generator (the Park-Miller "minimal standard" generator). It has the two
// functions that Random expects of a source, so Random.setSource(makeSeededSource(seed)) makes everything
// that follows repeatable.

export interface RandomSource {
  random(): number;
  floor(n: number): number;
}

const MODULUS = 2147483647;
const MULTIPLIER = 48271;

export function makeSeededSource(seed: number): RandomSource {
  // The state must lie in the range 1 to MODULUS - 1
  let state = Math.floor(Math.abs(seed)) % (MODULUS - 1) + 1;

  // Early values of nearby seeds resemble each other, so discard a few
  for (let i = 0; i < 8; i++) {
    state = (state * MULTIPLIER) % MODULUS;
  }

  return {
    floor: Math.floor,
    random(): number {
      state = (state * MULTIPLIER) % MODULUS;
      return (state - 1) / (MODULUS - 1);
    },
  };
}
