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
 * Modified for CityCode (Brendan Babb, November 2026): saved games are kept under our own key, apart from those of micropolisJS;
 * a game saved under the key the game had before it was renamed still loads;
 * a browser that refuses storage, or holds a save that cannot be read, no longer stops the game.
 *
 */

import { MiscUtils } from './miscUtils.js';

// A very thin wrapper around localStorage, in case we wish to move to some other storage mechanism
// (such as indexedDB) in the future

// Some browsers throw on any touch of localStorage: private windows, blocked site data, a page opened from a
// file. The game then runs without saving.
var storageWorks = function() {
  try {
    var probe = 'cityCodeProbe';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return true;
  } catch (e) {
    return false;
  }
};


// Returns the saved game, or null if there is none or it cannot be read
var getSavedGame = function() {
  var savedGame = null;

  try {
    savedGame = window.localStorage.getItem(this.KEY);
    if (savedGame === null)
      savedGame = window.localStorage.getItem(this.OLD_KEY);

    if (savedGame !== null) {
      savedGame = JSON.parse(savedGame);

      if (savedGame.version !== this.CURRENT_VERSION)
        this.transitionOldSave(savedGame);

      // Flag as a saved game for Game/Simulation etc...
      savedGame.isSavedGame = true;
    }
  } catch (e) {
    return null;
  }

  return savedGame;
};


var saveGame = function(gameData) {
  gameData.version = this.CURRENT_VERSION;
  gameData = JSON.stringify(gameData);

  // Returns whether the game was kept: storage can be full, or switched off since the page loaded
  try {
    window.localStorage.setItem(this.KEY, gameData);
    return true;
  } catch (e) {
    return false;
  }
};


var transitionOldSave = function(savedGame) {
  switch (savedGame.version) {
    case 1:
      savedGame.everClicked = false;

      /* falls through */
    case 2:
      savedGame.pollutionMaxX = Math.floor(savedGame.width / 2);
      savedGame.pollutionMaxY = Math.floor(savedGame.height / 2);
      savedGame.cityCentreX = Math.floor(savedGame.width / 2);
      savedGame.cityCentreY = Math.floor(savedGame.height / 2);

      break;

    default:
      throw new Error('Unknown save version!');
  }
};


var Storage = {
  getSavedGame: getSavedGame,
  saveGame: saveGame,
  transitionOldSave: transitionOldSave
};


Object.defineProperty(Storage, 'CURRENT_VERSION', MiscUtils.makeConstantDescriptor(3));
Object.defineProperty(Storage, 'KEY', MiscUtils.makeConstantDescriptor('cityCodeGame'));
// The key the game used before it was called CityCode: a game saved then still loads, and is saved again under KEY
Object.defineProperty(Storage, 'OLD_KEY', MiscUtils.makeConstantDescriptor('platAndBallotGame'));
Object.defineProperty(Storage, 'canStore', MiscUtils.makeConstantDescriptor(storageWorks()));


export { Storage };
