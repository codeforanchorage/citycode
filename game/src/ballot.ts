/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// The renewal vote on a temporary tax. The numbers that shape the vote are data, in the card's file; this
// module only does the sum. It is a toy vote in a made-up town, not a forecast of any real one.

// From the "vote" section of a card's "tax"
export interface VoteRules {
  // The share of voters, out of 100, who vote yes whatever happens
  base: number;

  // How many more vote yes if every dollar collected became a project. Less if the projects were refused
  // their permits or found no room, and the money sat unspent
  forProjects: number;

  // How many fewer vote yes for each point of the town's ordinary tax rate above 7, and how many more for
  // each point below it
  perTaxPoint: number;

  // The most that the mood of the day can move the vote, either way
  swing: number;
}

export interface VoteResult {
  yes: number;
  no: number;
  renewed: boolean;
}

const USUAL_TAX_RATE = 7;
const MOST_TAX_POINTS_COUNTED = 3;

// delivered is the share of the money collected that became projects, from 0 to 1. cityTax is the town's
// ordinary tax rate. mood is a number from 0 up to (but not including) 1, drawn from the town's own seeded
// random numbers, so that the same town with the same history votes the same way.
export function renewalVote(rules: VoteRules, delivered: number, cityTax: number, mood: number): VoteResult {
  const share = Math.max(0, Math.min(delivered, 1));
  const taxPoints = Math.max(-MOST_TAX_POINTS_COUNTED, Math.min(cityTax - USUAL_TAX_RATE, MOST_TAX_POINTS_COUNTED));
  const swing = Math.round((mood * 2 - 1) * rules.swing);

  let yes = Math.round(rules.base + rules.forProjects * share - rules.perTaxPoint * taxPoints) + swing;
  yes = Math.max(1, Math.min(yes, 99));

  // A tie does not renew a tax
  return { yes, no: 100 - yes, renewed: yes > 50 };
}
