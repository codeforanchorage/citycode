/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// What each tool asks the permit office for. The player's tools and the town planner's tools both use this
// table, so they ask for the same things. The query tool builds nothing, so it is not here.
var PermitRequests = {
  airport: {use: 'port', label: 'an airport'},
  apartments: {use: 'residential', density: 2},
  bulldozer: {use: 'bulldoze'},
  coal: {use: 'utility', label: 'a coal power plant'},
  commercial: {use: 'commercial', density: 1},
  fire: {use: 'civic', label: 'a fire station'},
  house: {use: 'residential', density: 1, label: 'one more house on this block', addsHouse: true},
  industrial: {use: 'industrial', density: 1},
  nuclear: {use: 'utility', label: 'a nuclear power plant'},
  park: {use: 'park'},
  police: {use: 'civic', label: 'a police station'},
  port: {use: 'port', label: 'a seaport'},
  rail: {use: 'rail'},
  residential: {use: 'residential', density: 1},
  road: {use: 'road'},
  stadium: {use: 'commercial', density: 3, label: 'a stadium'},
  wire: {use: 'wire'}
};


export { PermitRequests };
