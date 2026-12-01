/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { renewalVote } from './ballot.ts';
import { autoLine, decodeLine, encodeLine, lineFromShapes, paintLine } from './growthLine.ts';
import { Projects } from './projects.js';
import { makeSeededSource } from './seededRandom.ts';
import * as TileValues from './tileValues.ts';

/*
 *
 * The ordinances of a town: which ordinance cards are in play, and what each has done so far.
 *
 * A card is data (see data/cards/<id>.json). What a card may do is decided by the sections its file has:
 *
 *   - "changes": rule changes, which are handed to the town's zoning (see zoning.ts). From then on the permit
 *     office refuses and approves by the changed rules, for the player and for the town's own growth alike.
 *   - "line": the card draws a growth line, which the player may redraw by hand. The card's changes say what
 *     each side of the line may build.
 *   - "tax": the card is a temporary tax. It collects into a fund of its own for a number of years, then pays
 *     cash for projects at a site the player picks, and then faces a renewal vote.
 *
 * Nothing here touches the page. The cards window and the ordinance tools show and change what is here.
 *
 */

var MOST_EVENTS_KEPT = 30;

// The line tools take in, or leave out, a 3x3 square of lots at a time
var LINE_BRUSH_RADIUS = 1;


function Ordinances(map, simulation, town, cards) {
  this._map = map;
  this._zoning = map.zoning;
  this._simulation = simulation;
  this._town = town;
  this._cards = cards;
  this._projects = new Projects(map);

  // The ids of the cards in play, in the order they were played
  this._inPlay = [];

  // The growth line, if a card in play draws one: true for each lot inside it. Its origin is 'today' (drawn
  // around the town as it stood when the card was played), 'founding' (the town was founded with it) or
  // 'hand' (the player has redrawn it).
  this._line = null;
  this._lineOrigin = 'today';

  // For each tax card in play: {since, years, fund, site}
  this._taxes = {};

  // Where the next projects will go. Kept when no tax is in play, so that the player's choice is not lost.
  // Until the player picks, it is the site the town file sets aside, or failing that the town centre.
  var centre = town.opening && town.opening.centre ? town.opening.centre : [map.width / 2, map.height / 2];
  var site = town.opening && town.opening.projectSite ? town.opening.projectSite : centre;
  this._centre = {x: Math.floor(centre[0]), y: Math.floor(centre[1])};
  this._site = {x: Math.floor(site[0]), y: Math.floor(site[1])};
  this._siteByHand = false;

  // What the town pays each year from its general fund to keep up the projects built so far
  this.upkeep = 0;

  // The town record: what the cards have done, as {year, text}, oldest first
  this.events = [];

  // Goes up whenever anything here changes, so that views know to redraw
  this.version = 0;

  // How many of the engine's yearly tax collections have been seen: see tick
  this._collectionsSeen = simulation.budget.taxCollections;
}


var money = function(amount) {
  return '$' + Math.round(amount);
};


// The cards a player can play, in order
Ordinances.prototype.cards = function() {
  var cards = this._cards;

  return Object.keys(cards).map(function(id) {
    return cards[id];
  }).filter(function(card) {
    return card.what !== undefined;
  }).sort(function(a, b) {
    return ((a.order || 0) - (b.order || 0)) || (a.id < b.id ? -1 : 1);
  });
};


Ordinances.prototype.isInPlay = function(id) {
  return this._inPlay.indexOf(id) !== -1;
};


// The card in play that draws the growth line, or null
Ordinances.prototype.lineCard = function() {
  for (var i = 0; i < this._inPlay.length; i++) {
    if (this._cards[this._inPlay[i]].line)
      return this._cards[this._inPlay[i]];
  }

  return null;
};


// The tax cards in play
Ordinances.prototype.taxCards = function() {
  return this._inPlay.map(function(id) {
    return this._cards[id];
  }, this).filter(function(card) {
    return card.tax;
  });
};


// Where the projects will go, or null if no tax is in play
Ordinances.prototype.site = function() {
  return this.taxCards().length > 0 ? this._site : null;
};


Ordinances.prototype._year = function() {
  return this._simulation.getDate().year;
};


Ordinances.prototype._record = function(card, text) {
  this.events.push({year: this._year(), text: card.name + ': ' + text});
  if (this.events.length > MOST_EVENTS_KEPT)
    this.events.shift();
};


// Hands the rules now in force to the town's zoning and to its budget
Ordinances.prototype._apply = function() {
  this._zoning.setOrdinances(this._inPlay, this.lineCard() === null ? null : this._line);

  var points = 0;
  var raises = 0;
  this.taxCards().forEach(function(card) {
    points += card.tax.points;
    raises += card.tax.raises;
  });
  this._simulation.budget.extraTaxPoints = points;
  this._simulation.budget.extraTaxRaises = raises;

  this.version++;
};


// Every tile with a building or a zoned lot on it
Ordinances.prototype._builtTiles = function() {
  var built = [];

  for (var y = 0; y < this._map.height; y++) {
    for (var x = 0; x < this._map.width; x++) {
      var value = this._map.getTileValue(x, y);
      if (value >= TileValues.RESBASE && value <= TileValues.LASTZONE)
        built.push({x: x, y: y});
    }
  }

  return built;
};


// Puts in play the cards that the town is founded with. Call once, for a new game, before the town builds itself.
Ordinances.prototype.found = function() {
  (this._town.startingCards || []).forEach(function(id) {
    this.play(id, true);
  }, this);
};


// Would this card change nothing in this town? A card of rule changes for named districts does nothing in a
// town where no district names it.
Ordinances.prototype.changesNothingHere = function(id) {
  var card = this._cards[id];
  if (card === undefined || card.line || card.tax)
    return false;

  var districts = this._town.districts || {};
  var named = Object.keys(districts).some(function(key) {
    var cards = districts[key].cards || {};
    return Object.keys(cards).some(function(rule) { return cards[rule] === id; });
  });

  return !named && (card.changes || []).every(function(change) {
    return change.where === 'named-districts';
  });
};


// Was the town founded with this card in play?
Ordinances.prototype.isStartingCard = function(id) {
  return (this._town.startingCards || []).indexOf(id) !== -1;
};


// Plays a card. Returns a sentence to tell the player what happened, or null if the card cannot be played.
// founding is true for a card that the town is founded with.
Ordinances.prototype.play = function(id, founding) {
  var card = this._cards[id];
  if (card === undefined || card.what === undefined || this.isInPlay(id))
    return null;

  var text = founding ? 'The town is founded with this card in play.' : 'In play.';

  if (card.line) {
    // One line at a time
    if (this.lineCard() !== null)
      return null;

    if (founding && this._town.growthLine) {
      this._line = lineFromShapes(this._map.width, this._map.height, this._town.growthLine);
      this._lineOrigin = 'founding';
      text = 'The town is founded with a growth line already drawn. New building stays inside it.';
    } else {
      this._line = autoLine(this._map.width, this._map.height, this._centre, this._builtTiles(),
                            card.line.coversShareOfTown, card.line.margin);
      this._lineOrigin = 'today';
      text = 'The growth line is drawn around most of today\'s town. New building stays inside it.';
    }
  }

  if (card.tax) {
    this._taxes[id] = {since: this._year(), years: 0, fund: 0, counted: this._year()};
    text = 'Voters approve the tax. It collects for ' + card.tax.years + ' years, then pays for projects at the site.';
  }

  if (card.changes && !card.line && !card.tax && !founding)
    text = this.changesNothingHere(id) ? 'In play, but no district in ' + this._town.name +
      ' has the rule it changes. Nothing is different.' : 'The new rules are in force.';

  this._inPlay.push(id);
  this._apply();
  this._record(card, text);
  return card.name + ': ' + text;
};


// Takes a card back. Returns a sentence to tell the player what happened, or null if the card is not in play.
Ordinances.prototype.withdraw = function(id) {
  var card = this._cards[id];
  if (card === undefined || !this.isInPlay(id))
    return null;

  var text = 'Taken back. The old rules are in force again.';

  if (card.line) {
    this._line = null;
    this._lineOrigin = 'today';
    text = 'Taken back. The growth line is gone.';
  }

  if (card.tax) {
    var fund = this._taxes[id].fund;
    delete this._taxes[id];
    text = 'Taken back. The tax ends' + (fund > 0 ? ', and the ' + money(fund) + ' it had collected is handed back to shoppers.' : '.');
  }

  this._inPlay.splice(this._inPlay.indexOf(id), 1);
  this._apply();
  this._record(card, text);
  return card.name + ': ' + text;
};


// Redraws the growth line by hand around (x, y): takes land in, or leaves it out. Returns true if the line moved.
Ordinances.prototype.redrawLine = function(x, y, inside) {
  if (this.lineCard() === null || this._line === null)
    return false;

  if (!paintLine(this._line, this._map.width, this._map.height, x, y, LINE_BRUSH_RADIUS, inside))
    return false;

  this._lineOrigin = 'hand';
  this._apply();
  return true;
};


// What would happen to a stadium at the site if it were built today, in a sentence
Ordinances.prototype.siteOutlook = function() {
  if (this._projects.stadiumStands(this._site))
    return 'A stadium already stands there, so the next round of money would go to parks.';

  var outlook = this._projects.stadiumOutlook(this._site);

  if (outlook === null)
    return 'There is no clear land for a stadium near the site.';

  if (outlook.permit.ok)
    return 'A stadium there would get its permit today.';

  return 'A stadium there would be refused its permit today. ' + outlook.permit.reason;
};


// Picks where the projects will go. Returns a sentence to tell the player what that means.
Ordinances.prototype.setSite = function(x, y) {
  if (!this._map.testBounds(x, y))
    return null;

  this._site = {x: x, y: y};
  this._siteByHand = true;
  this.version++;
  return 'Project site picked. ' + this.siteOutlook();
};


// Builds a tax card's projects and holds its renewal vote
Ordinances.prototype._deliver = function(card, year) {
  var tax = card.tax;
  var state = this._taxes[card.id];
  var collected = state.fund;
  var built = this._projects.build(this._site, state.fund, tax.parkTiles);
  var sentences = [];

  state.fund -= built.spent;
  this.upkeep += Math.round(built.spent * tax.upkeepShare);

  var park = built.parkTiles > 0;

  switch (built.stadium) {
    case 'built':
      sentences.push('The stadium opens' + (park ? ', with a park beside it' : '') + ', paid for in cash: ' +
                     money(built.spent) + '.');
      break;

    case 'refused':
      sentences.push('The stadium was refused its permit. ' + built.refusal.reason);
      break;

    case 'no land':
      sentences.push('There was no clear land for a stadium near the site.');
      break;

    case 'standing':
      sentences.push('A stadium already stands on the site, so this round of money was for parks.');
      break;

    default:
      sentences.push('The fund, ' + money(collected) + ', could not pay for a stadium (' +
                     money(Projects.STADIUM_COST) + ').');
  }

  if (built.stadium !== 'built') {
    if (park)
      sentences.push('A park was planted, for ' + money(built.spent) + '.');
    else if (built.parkRefusal !== null)
      sentences.push('The park was refused too. ' + built.parkRefusal.reason);
    else
      sentences.push('Nothing was built.');
  }

  // The mood of the day comes from the town's seed and the year, so the same history votes the same way
  var mood = makeSeededSource(this._town.seed * 7919 + year).random();
  var delivered = collected > 0 ? built.spent / collected : 0;
  var vote = renewalVote(tax.vote, delivered, this._simulation.budget.cityTax, mood);

  if (vote.renewed) {
    state.years = 0;
    sentences.push('Voters renew the tax, ' + vote.yes + ' to ' + vote.no + '. It collects for another ' +
                   tax.years + ' years.');
  } else {
    sentences.push('Voters decline to renew the tax, ' + vote.yes + ' to ' + vote.no + '. It ends.');

    if (state.fund > 0) {
      sentences.push('The ' + money(state.fund) + ' left in its fund goes to the general fund.');
      this._simulation.budget.spend(-state.fund);
    }

    delete this._taxes[card.id];
    this._inPlay.splice(this._inPlay.indexOf(card.id), 1);
  }

  this._apply();
  this._record(card, sentences.join(' '));
  return card.name + ': ' + sentences.join(' ');
};


// One year of city time has passed
Ordinances.prototype._yearPassed = function(year, news) {
  var budget = this._simulation.budget;

  if (this.upkeep > 0)
    budget.spend(this.upkeep);

  // The engine has just collected the year's taxes. Each temporary tax takes its share into its own fund.
  var cards = this.taxCards();
  var raises = budget.extraTaxRaises;

  cards.forEach(function(card) {
    var state = this._taxes[card.id];
    state.fund += raises > 0 ? Math.round(budget.extraTaxFund * card.tax.raises / raises) : 0;
    state.years++;
    state.counted = year;
    this.version++;

    if (state.years >= card.tax.years)
      news.push(this._deliver(card, year));
  }, this);
};


// Call often. Each time the engine has collected a year's taxes, does what the cards in play do each year.
// Returns the news, as a list of sentences: empty in most years.
Ordinances.prototype.tick = function() {
  var collections = this._simulation.budget.taxCollections;
  var news = [];

  while (this._collectionsSeen < collections) {
    this._collectionsSeen++;
    this._yearPassed(this._year(), news);
  }

  return news;
};


// Where a card stands, in a sentence or two, for the cards window
Ordinances.prototype.status = function(id) {
  var card = this._cards[id];
  if (!this.isInPlay(id))
    return this.changesNothingHere(id) ? 'Not in play. It would change nothing here: no district in ' +
      this._town.name + ' has the rule it changes.' : 'Not in play.';

  if (card.line) {
    if (this._lineOrigin === 'hand')
      return 'In play, along the line you drew.';

    return (this._lineOrigin === 'founding' ? 'In play since the town was founded, along the line it was founded with.' :
            'In play, along a line around most of the town as it stood when the card was played.') +
           ' Use the Line tools to redraw it.';
  }

  if (card.tax) {
    var state = this._taxes[id];
    var setAside = this._town.opening && this._town.opening.projectSite;
    return 'In play since ' + state.since + '. ' + money(state.fund) + ' in its fund. Projects and a renewal vote in ' +
      // The date turns to January a little before the year's taxes are counted, so count on from the last
      // year that was counted and not from the calendar
      (state.counted + card.tax.years - state.years) + '. ' +
      (this._siteByHand ? 'The site is where you put it. ' :
       'The site is ' + (setAside ? 'the block the town set aside' : 'the town centre') +
       '. Use the Project site tool to move it. ') +
      this.siteOutlook();
  }

  return this.isStartingCard(id) ? 'In play since the town was founded.' : 'In play.';
};


Ordinances.prototype.save = function(saveData) {
  saveData.ordinances = {
    events: this.events,
    inPlay: this._inPlay,
    line: this._line === null ? null : encodeLine(this._line),
    lineOrigin: this._lineOrigin,
    site: this._site,
    siteByHand: this._siteByHand,
    taxes: this._taxes,
    upkeep: this.upkeep
  };
};


Ordinances.prototype.load = function(saveData) {
  var saved = saveData.ordinances;
  if (!saved)
    return;

  // A saved game may name a card that this version of the game no longer has
  this._inPlay = (saved.inPlay || []).filter(function(id) {
    return this._cards[id] !== undefined;
  }, this);

  this._line = decodeLine(saved.line, this._map.width * this._map.height);
  this._lineOrigin = saved.lineOrigin || (saved.lineByHand === true ? 'hand' : 'today');

  this._taxes = {};
  this.taxCards().forEach(function(card) {
    var state = (saved.taxes || {})[card.id] || {};
    this._taxes[card.id] = {since: state.since || this._year(), years: state.years || 0, fund: state.fund || 0,
                            counted: state.counted || this._year()};
  }, this);

  if (saved.site && this._map.testBounds(saved.site.x, saved.site.y)) {
    this._site = {x: saved.site.x, y: saved.site.y};
    this._siteByHand = saved.siteByHand === true;
  }

  this.upkeep = saved.upkeep || 0;
  this.events = saved.events || [];

  // A line card with no line to go with it cannot stay in play
  if (this._line === null) {
    this._inPlay = this._inPlay.filter(function(id) {
      return !this._cards[id].line;
    }, this);
  }

  this._apply();
};


export { Ordinances };
