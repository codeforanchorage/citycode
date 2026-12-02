/* micropolisJS. Adapted by Graeme McCutcheon from Micropolis.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details. Alternatively,
 * consult http://micropolisjs.graememcc.co.uk/LICENSE and
 * http://micropolisjs.graememcc.co.uk/COPYING
 *
 * The name/term "MICROPOLIS" is a registered trademark of Micropolis (https://www.micropolis.com) GmbH
 * (Micropolis Corporation, the "licensor") and is licensed here to the authors/publishers of the "Micropolis"
 * city simulation game and its source code (the project or "licensee(s)") as a courtesy of the owner.
 *
 * Modified for CityCode (Brendan Babb, November 2026): added the permit messages and the ordinance tool messages; the welcome names our game.
 * Modified for CityCode (Brendan Babb, December 2026): the turn opens with the player as the planning board; how a goal stands, in a line; what happens to cards taken to another town.
 *
 */

import { Evaluation } from './evaluation.js';
import * as Messages from './messages.ts';
import { Simulation } from './simulation.js';

// TODO Some kind of rudimentary L20N based on navigator.language?

// Query tool strings
var densityStrings = ['Low', 'Medium', 'High', 'Very High'];
var landValueStrings = ['Slum', 'Lower Class', 'Middle Class', 'High'];
var crimeStrings = ['Safe', 'Light', 'Moderate', 'Dangerous'];
var pollutionStrings = ['None', 'Moderate', 'Heavy', 'Very Heavy'];
var rateStrings = ['Declining', 'Stable', 'Slow Growth', 'Fast Growth'];
var zoneTypes = ['Clear', 'Water', 'Trees', 'Rubble', 'Flood', 'Radioactive Waste',
                 'Fire', 'Road', 'Power', 'Rail', 'Residential', 'Commercial',
                 'Industrial', 'Seaport', 'Airport', 'Coal Power', 'Fire Department',
                 'Police Department', 'Stadium', 'Nuclear Power', 'Draw Bridge',
                 'Radar Dish', 'Fountain', 'Industrial', 'Steelers 38  Bears 3',
                 'Draw Bridge', 'Ur 238'];

// Evaluation window
var gameLevel = {};
gameLevel['' + Simulation.LEVEL_EASY] = 'Easy';
gameLevel['' + Simulation.LEVEL_MED] = 'Medium';
gameLevel['' + Simulation.LEVEL_HARD] = 'Hard';

var cityClass = {};
cityClass[Evaluation.CC_VILLAGE] = 'VILLAGE';
cityClass[Evaluation.CC_TOWN] = 'TOWN';
cityClass[Evaluation.CC_CITY] = 'CITY';
cityClass[Evaluation.CC_CAPITAL] = 'CAPITAL';
cityClass[Evaluation.CC_METROPOLIS] = 'METROPOLIS';
cityClass[Evaluation.CC_MEGALOPOLIS] = 'MEGALOPOLIS';

var problems = {};
problems[Evaluation.CRIME] = 'Crime';
problems[Evaluation.POLLUTION] = 'Pollution';
problems[Evaluation.HOUSING] = 'Housing';
problems[Evaluation.TAXES] = 'Taxes';
problems[Evaluation.TRAFFIC] = 'Traffic';
problems[Evaluation.UNEMPLOYMENT] = 'Unemployment';
problems[Evaluation.FIRE] = 'Fire';

// months
var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
              'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Tool strings
var toolMessages = {
  noMoney: 'Insufficient funds to build that',
  needsDoze: 'Area must be bulldozed first',
  permitApproved: 'PERMIT APPROVED.',
  permitDenied: 'PERMIT DENIED.',
  // A click that changed nothing, for a reason that has nothing to do with the zoning
  nothingDone: 'NOTHING DONE. That tool cannot be used on this spot. No permit was asked for.',
  nothingToClear: 'NOTHING DONE. There is nothing to clear on this spot.',
  nothingNeedsClearing: 'NOTHING DONE. The zoning would allow that here, but the ground is not clear: there is water or something built in the way. Bulldoze it first.',
  nothingNoMoney: 'NOTHING DONE. The town cannot afford that.',
  // firstTry is the town's own suggestion for a first build, one that shows the player its zoning at work
  openingOver: function(year, firstTry) {
    return 'YOUR TURN. It is ' + year + '. You are the planning board now: the builders follow your rules. ' +
      (firstTry || 'Paint a district or play a card.') + ' The arrow keys move the map.';
  },
  openingRunning: function(townName, year, lastYear, news) {
    return 'WATCH IT BUILD. ' + townName + ', ' + year + '. Your turn comes in ' + lastYear + '. ' + news;
  },
  permitCard: function(cardName) {
    return 'A rule change could allow it: the card "' + cardName + '".';
  },
  permitCardInPlay: function(cardName, hasLine) {
    return 'That rule comes from the card "' + cardName + '", which is in play. ' +
      (hasLine ? 'Redraw the line or take the card back to change it.' : 'Take the card back to change it.');
  },
  // After a refusal of public works: the districts where what was asked for would be allowed. names is a list
  // of district names; insideLine is true when a growth line keeps new building inside it
  allowedIn: function(what, names, insideLine) {
    if (names.length === 0)
      return 'No district in this town allows ' + what + ' now.';
    return 'Here ' + what + ' is allowed only in ' + listOf(names) + (insideLine ? ', inside the growth line' : '') +
      '. Paint lots as ' + names[0] + ' to build it where you want it, or find room there.';
  },
  lineTakenIn: 'GROWTH LINE REDRAWN. This land is now inside the line. Building is allowed here, one step denser.',
  lineLeftOut: 'GROWTH LINE REDRAWN. This land is now outside the line. Nothing new gets built here.',
  lineUnchangedIn: 'This land is already inside the growth line.',
  lineUnchangedOut: 'This land is already outside the growth line.',
  // The line at the top of the map once a message has had its moment. yearsLeft is null for a town with
  // no deadline.
  standing: function(townName, year, deadline, yearsLeft) {
    var clock = '';
    if (yearsLeft !== null && yearsLeft > 0)
      clock = ' ' + yearsLeft + (yearsLeft === 1 ? ' year' : ' years') + ' to the goals in ' + deadline + '.';
    else if (yearsLeft !== null)
      clock = ' The goals were due in ' + deadline + '.';
    return townName + ', ' + year + '.' + clock + ' Paint a district or play a card. The builders follow your rules.';
  }
};

// How one of the town's goals stands, for the Goals panel (goal is a GoalStatus: see townGoals.ts). A goal
// that counts what still stands says out of how many.
var goalNumber = function(n) {
  return Math.abs(n).toLocaleString('en-US');
};

var goalLine = function(goal) {
  var p = goal.prefix;
  if (goal.gain)
    return goal.name + ': ' + (goal.now < 0 ? '\u2212' : '+') + p + goalNumber(goal.now) + ' so far. Wanted: +' +
           p + goalNumber(goal.target) + '.';

  var now = p + goalNumber(goal.now) + (goal.measure.indexOf('standingIn:') === 0 ? ' of ' + goalNumber(goal.start) : '');
  var wanted = goal.start >= goal.target ? 'Keep at least ' : 'Wanted: at least ';
  return goal.name + ': ' + now + '. ' + wanted + p + goalNumber(goal.target) + '.';
};


// "A", "A and B", "A, B and C"
var listOf = function(names) {
  if (names.length <= 1)
    return names.join('');
  return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
};


// Cards taken from the end report to another town: on the town picker, and when the player's turn begins
var carriedCards = {
  picker: function(names) {
    return 'You are taking ' + (names.length === 1 ? 'this card' : 'these cards') + ' to another town: ' +
      listOf(names) + '. Pick a town and play it. ' + (names.length === 1 ? 'The card goes' : 'The cards go') +
      ' into play when your turn begins, wherever ' + (names.length === 1 ? 'it changes' : 'they change') + ' something.';
  },
  turn: function(played, already, nothing) {
    var parts = [];
    if (played.length > 0)
      parts.push(listOf(played) + (played.length === 1 ? ' is' : ' are') + ' now in play');
    if (already.length > 0)
      parts.push(listOf(already) + (already.length === 1 ? ' was' : ' were') + ' in play already');
    if (nothing.length > 0)
      parts.push(listOf(nothing) + ' would change nothing here, so ' + (nothing.length === 1 ? 'it stays' : 'they stay') +
                 ' out of play');
    return parts.length === 0 ? '' : 'Your cards from the last town: ' + parts.join('; ') + '.';
  }
};


// The planning board's own changes to a district's rules (see rulesWindow.js). Every change says who gains,
// who pays and when, as a card does. district is the district's name.
var districtRules = {
  intro: "The planning board may change some of a district's own rules, as far as the town allows. A card " +
    'changes the rules across the town; these change one district. A toy, not a forecast.',
  // names: the districts the board may not change; byCard: those of them a card would change
  fixed: function(names, byCard) {
    return 'Here the board may not change the rules of ' + listOf(names) + '.' +
      (byCard.length > 0 ? ' A card can change ' + listOf(byCard) + '.' : '');
  },
  zonedFor: function(words) {
    return 'Zoned for ' + words + '.';
  },
  densityHeading: 'What may be built',
  preservationHeading: 'What stands',
  mayReplace: 'Owners may rebuild',
  preserved: 'Preserved: nothing may be replaced',
  townsRule: "the town's rule",
  ifChanged: 'If you change it',
  yourChange: 'Your change',
  raise: {
    gains: function(district) {
      return 'Owners who want to build more on their lot. People looking for a home or a shop in ' + district + '.';
    },
    pays: function() {
      return 'Neighbours who chose these streets for what they were. The streets and parks that serve more people on the same blocks.';
    },
    when: 'Slowly, a lot at a time, as owners rebuild.'
  },
  lower: {
    gains: function(district) {
      return 'Neighbours who want ' + district + ' to stay as it is.';
    },
    pays: function() {
      return 'People who would have lived or worked in what can no longer be built here. Owners who planned to build more.';
    },
    when: 'At once for new building. What stands now stays.'
  },
  preserve: {
    gains: function(district) {
      return 'Everyone who values ' + district + ' as it stands.';
    },
    pays: function() {
      return 'Owners who want to rebuild. People who would have lived or worked in what would have gone up.';
    },
    when: 'At once. Nothing standing here may be knocked down or built over.'
  },
  unpreserve: {
    gains: function() {
      return 'Owners who want to rebuild. People who would live or work in what gets built.';
    },
    pays: function(district) {
      return 'Everyone who valued ' + district + ' as it stood. What comes down does not come back.';
    },
    when: 'At once for the rule, a building at a time for the streets.'
  },
  // One district's rules as the board has set them, for the status line and the end report
  edited: function(district, words, preserved) {
    var parts = [];
    if (words !== null)
      parts.push(words);
    if (preserved !== null)
      parts.push(preserved ? 'preserved' : 'owners may rebuild');
    return district + ': ' + parts.join(', ');
  },
  changed: function(line) {
    return 'RULES CHANGED. ' + line + '. The builders follow the new rules from now on.';
  },
  restored: function(district) {
    return 'RULES CHANGED. ' + district + " is back to the town's own rules.";
  },
  report: function(lines) {
    return 'Your changes to district rules: ' + lines.join('; ') + '.';
  },
  // Added to a ghost's story when the board could let it be built
  ghost: function(hasCard) {
    return hasCard ? " So would a change to this district's rules." : " A change to this district's rules would change this.";
  }
};


// Message strings
var neutralMessages = {};
neutralMessages[Messages.FIRE_STATION_NEEDS_FUNDING] = true;
neutralMessages[Messages.NEED_AIRPORT] = true;
neutralMessages[Messages.NEED_FIRE_STATION] = true;
neutralMessages[Messages.NEED_ELECTRICITY] = true;
neutralMessages[Messages.NEED_MORE_INDUSTRIAL] = true;
neutralMessages[Messages.NEED_MORE_COMMERCIAL] = true;
neutralMessages[Messages.NEED_MORE_RESIDENTIAL] = true;
neutralMessages[Messages.NEED_MORE_RAILS] = true;
neutralMessages[Messages.NEED_MORE_ROADS] = true;
neutralMessages[Messages.NEED_POLICE_STATION] = true;
neutralMessages[Messages.NEED_SEAPORT] = true;
neutralMessages[Messages.NEED_STADIUM] = true;
neutralMessages[Messages.ROAD_NEEDS_FUNDING] = true;
neutralMessages[Messages.POLICE_NEEDS_FUNDING] = true;
neutralMessages[Messages.WELCOME] = true;

var badMessages = {};
badMessages[Messages.BLACKOUTS_REPORTED] = true;
badMessages[Messages.EARTHQUAKE] = true;
badMessages[Messages.EXPLOSION_REPORTED] = true;
badMessages[Messages.FLOODING_REPORTED] = true;
badMessages[Messages.FIRE_REPORTED] = true;
badMessages[Messages.HEAVY_TRAFFIC] = true;
badMessages[Messages.HELICOPTER_CRASHED] = true;
badMessages[Messages.HIGH_CRIME] = true;
badMessages[Messages.HIGH_POLLUTION] = true;
badMessages[Messages.MONSTER_SIGHTED] = true;
badMessages[Messages.NO_MONEY] = true;
badMessages[Messages.NOT_ENOUGH_POWER] = true;
badMessages[Messages.NUCLEAR_MELTDOWN] = true;
badMessages[Messages.PLANE_CRASHED] = true;
badMessages[Messages.SHIP_CRASHED] = true;
badMessages[Messages.TAX_TOO_HIGH] = true;
badMessages[Messages.TORNADO_SIGHTED] = true;
badMessages[Messages.TRAFFIC_JAMS] = true;
badMessages[Messages.TRAIN_CRASHED] = true;

var goodMessages = {};
goodMessages[Messages.REACHED_CAPITAL] = true;
goodMessages[Messages.REACHED_CITY] = true;
goodMessages[Messages.REACHED_MEGALOPOLIS] = true;
goodMessages[Messages.REACHED_METROPOLIS] = true;
goodMessages[Messages.REACHED_TOWN] = true;

var messageText = {};
messageText[Messages.FIRE_STATION_NEEDS_FUNDING] = 'Fire departments need funding';
messageText[Messages.NEED_AIRPORT] = 'Commerce requires an Airport';
messageText[Messages.NEED_FIRE_STATION] = 'Citizens demand a Fire Department';
messageText[Messages.NEED_ELECTRICITY] = 'Build a Power Plant';
messageText[Messages.NEED_MORE_INDUSTRIAL] = 'More industrial zones needed';
messageText[Messages.NEED_MORE_COMMERCIAL] = 'More commercial zones needed';
messageText[Messages.NEED_MORE_RESIDENTIAL] = 'More residential zones needed';
messageText[Messages.NEED_MORE_RAILS] = 'Inadequate rail system';
messageText[Messages.NEED_MORE_ROADS] = 'More roads required';
messageText[Messages.NEED_POLICE_STATION] = 'Citizens demand a Police Department';
messageText[Messages.NEED_SEAPORT] = 'Industry requires a Sea Port';
messageText[Messages.NEED_STADIUM] = 'Residents demand a Stadium';
messageText[Messages.ROAD_NEEDS_FUNDING] = 'Roads deteriorating, due to lack of funds';
messageText[Messages.POLICE_NEEDS_FUNDING] = 'Police departments need funding';
messageText[Messages.WELCOME] = 'Welcome to CityCode';
messageText[Messages.BLACKOUTS_REPORTED] = 'Brownouts, build another Power Plant';
messageText[Messages.EARTHQUAKE] = 'Major earthquake reported !!';
messageText[Messages.EXPLOSION_REPORTED] = 'Explosion detected ';
messageText[Messages.FLOODING_REPORTED] = 'Flooding reported !';
messageText[Messages.FIRE_REPORTED] = 'Fire reported ';
messageText[Messages.HEAVY_TRAFFIC] = 'Heavy Traffic reported';
messageText[Messages.HELICOPTER_CRASHED] = 'A helicopter crashed ';
messageText[Messages.HIGH_CRIME] = 'Crime very high';
messageText[Messages.HIGH_POLLUTION] = 'Pollution very high';
messageText[Messages.MONSTER_SIGHTED] = 'A Monster has been sighted !';
messageText[Messages.NO_MONEY] = 'YOUR CITY HAS GONE BROKE';
messageText[Messages.NOT_ENOUGH_POWER] = 'Blackouts reported: insufficient power capacity';
messageText[Messages.NUCLEAR_MELTDOWN] = 'A Nuclear Meltdown has occurred !!';
messageText[Messages.PLANE_CRASHED] = 'A plane has crashed ';
messageText[Messages.SHIP_CRASHED] = 'Shipwreck reported ';
messageText[Messages.TAX_TOO_HIGH] = 'Citizens upset. The tax rate is too high';
messageText[Messages.TORNADO_SIGHTED] = 'Tornado reported !';
messageText[Messages.TRAFFIC_JAMS] = 'Frequent traffic jams reported';
messageText[Messages.TRAIN_CRASHED] = 'A train crashed ';
messageText[Messages.REACHED_CAPITAL] = 'Population has reached 50,000';
messageText[Messages.REACHED_CITY] = 'Population has reached 10,000';
messageText[Messages.REACHED_MEGALOPOLIS] = 'Population has reached 500,000';
messageText[Messages.REACHED_METROPOLIS] = 'Population has reached 100,000';
messageText[Messages.REACHED_TOWN] = 'Population has reached 2,000';

var Text = {
  badMessages: badMessages,
  carriedCards: carriedCards,
  cityClass: cityClass,
  goalLine: goalLine,
  crimeStrings: crimeStrings,
  districtRules: districtRules,
  densityStrings: densityStrings,
  gameLevel: gameLevel,
  goodMessages: goodMessages,
  landValueStrings: landValueStrings,
  messageText: messageText,
  months: months,
  neutralMessages: neutralMessages,
  problems: problems,
  pollutionStrings: pollutionStrings,
  rateStrings: rateStrings,
  toolMessages: toolMessages,
  zoneTypes: zoneTypes
};

export { Text };
