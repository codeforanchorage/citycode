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
 * Modified for CityCode (Brendan Babb, November 2026): a game belongs to a town, whose zoning is attached to the map; permit results are shown to the player;
 * a new game opens with the town building itself while the player's tools are locked; the Zones view and
 * the permit panel; the ordinance cards, their window and their tools; the comparison of towns; the view opens on the middle of the town.
 * Modified for CityCode (Brendan Babb, December 2026): the Ghosts view, and the year that the zoning's ghosts are dated by;
 * the district tools; the town's builders carry on platting lots after the opening; no count of the player's permits;
 * the town's goals, shown in the panel, and the end report at the deadline; the cards the player had in play can
 * be taken from the end report to another town, and go into play when the turn begins there; the district rules
 * window, where the board changes a district's own rules within the limits its town file sets.
 *
 */

import $ from "jquery";

import { BaseTool } from './baseTool.js';
import { BudgetWindow } from './budgetWindow.js';
import { CardsWindow, CARDS_WINDOW_CLOSED } from './cardsWindow.js';
import { RulesWindow, RULES_WINDOW_CLOSED, editedLines } from './rulesWindow.js';
import { CompareWindow, COMPARE_WINDOW_CLOSED } from './compareWindow.js';
import { Config } from './config.js';
import { CongratsWindow } from './congratsWindow.js';
import { DebugWindow } from './debugWindow.js';
import { DisasterWindow } from './disasterWindow.js';
import { EndReportWindow, END_REPORT_CLOSED, TRY_AGAIN, CARRY_CARDS } from './endReportWindow.js';
import { EvaluationWindow } from './evaluationWindow.js';
import { GameCanvas } from './gameCanvas.js';
import { GameMap } from './gameMap.js';
import { InfoBar } from './infoBar.js';
import { InputStatus } from './inputStatus.js';
import * as Messages from './messages.ts';
import { MonsterTV } from './monsterTV.js';
import { mapChecksum, Opening } from './opening.js';
import { Notification } from './notification.js';
import { addOrdinanceTools, showOrdinanceTools } from './ordinanceTools.js';
import { Ordinances } from './ordinances.js';
import { PermitPanel } from './permitPanel.js';
import { GhostsView } from './ghostsView.js';
import { addDistrictButtons, addDistrictTools } from './districtTool.js';
import { QueryWindow } from './queryWindow.js';
import { Random } from './random.ts';
import { RCI } from './rci.js';
import { SaveWindow } from './saveWindow.js';
import { ScreenshotLinkWindow } from './screenshotLinkWindow.js';
import { ScreenshotWindow } from './screenshotWindow.js';
import { SettingsWindow } from './settingsWindow.js';
import { Simulation } from './simulation.js';
import { Storage } from './storage.js';
import { Text } from './text.js';
import { askedFor } from './permits.ts';
import { TouchWarnWindow } from './touchWarnWindow.js';
import { TownGoals } from './townGoals.ts';
import { Towns } from './towns.js';
import { ZonesView } from './zonesView.js';

var disasterTimeout = 20 * 1000;
// How long a message stays in the line at the top of the map before the standing line comes back (CityCode)
var STATUS_SECONDS = 8;


// carriedCards (optional) are the ids of cards the player took from another town's end report
function Game(gameMap, tileSet, snowTileSet, spriteSheet, difficulty, name, townId, carriedCards) {
  difficulty = difficulty || 0;
  var savedGame;

  if (!gameMap.isSavedGame) {
    this.gameMap = gameMap;
    savedGame = null;
  } else {
    this.gameMap = new GameMap(120, 100);
    savedGame = gameMap;
  }

  // Every game is played in a town. The town's zoning travels with the map, so that the tools and the
  // simulation can both ask for permits.
  this.townId = Towns.getTown(savedGame ? savedGame.townId : townId).id;
  this.gameMap.zoning = Towns.getZoning(this.townId, this.gameMap);
  if (savedGame && savedGame.districts)
    this.gameMap.zoning.setPaintedDistricts(savedGame.districts);
  if (savedGame && savedGame.districtEdits)
    this.gameMap.zoning.setDistrictEdits(savedGame.districtEdits);

  this.tileSet = tileSet;
  this.snowTileSet = snowTileSet;
  this.defaultSpeed = Simulation.SPEED_MED;
  this.simulation = new Simulation(this.gameMap, difficulty, this.defaultSpeed, savedGame);

  this.name = name || 'MyTown';
  this.everClicked = false;

  if (savedGame)
    this.load(savedGame);

  // The ordinance cards in play change the town's zoning, so they are set up before anything asks for a permit
  // A new town is founded with the cards its town file names; a saved game brings its own back.
  var town = Towns.getTown(this.townId);
  this.simulation.budget.roadUpkeep = town.roadUpkeep || 1;
  this.ordinances = new Ordinances(this.gameMap, this.simulation, town, Towns.getCards());
  if (savedGame)
    this.ordinances.load(savedGame);
  else
    this.ordinances.found();
  this._ordinancesShown = -1;

  this.rci = new RCI('RCIContainer', this.simulation);

  // Note: must init canvas before inputStatus
  this.gameCanvas = new GameCanvas('canvasContainer');
  this.gameCanvas.init(this.gameMap, this.tileSet, spriteSheet);

  // Open the view on the middle of the town, which is not always the middle of the map
  if (town.opening && town.opening.centre)
    this.gameCanvas.centreOn(town.opening.centre[0], town.opening.centre[1]);
  // The planning board paints districts. Its buttons must be in the palette before the palette is wired up.
  addDistrictButtons(this.gameMap.zoning);
  this.inputStatus = new InputStatus(this.gameMap, tileSet.tileWidth);
  addOrdinanceTools(this.inputStatus.gameTools, this.ordinances);
  addDistrictTools(this.inputStatus.gameTools, this.gameMap.zoning, function(x, y) {
    return this.builders ? this.builders.lotContaining(x, y) : null;
  }.bind(this));

  this.dialogOpen = false;
  this._openWindow = null;
  this.mouse = null;
  this.lastCoord = null;
  this.simNeededBudget = false;
  this.isPaused = false;
  this.lastBadMessageTime = null;

  var self = this;

  // Initialise monsterTV
  this.monsterTV = new MonsterTV(this.gameMap, tileSet, spriteSheet, this.gameCanvas.animationManager);

  var opacityLayerID = 'opaque';

  this.genericDialogClosure = genericDialogClosure.bind(this);

  // Hook up listeners to open/close evaluation window
  this.handleEvalRequest = makeWindowOpenHandler('eval', function() {
    return [this.simulation.evaluation];
  }.bind(this));

  this.evalWindow = new EvaluationWindow(opacityLayerID, 'evalWindow');
  this.evalWindow.addEventListener(Messages.EVAL_WINDOW_CLOSED, this.genericDialogClosure);
  this.inputStatus.addEventListener(Messages.EVAL_REQUESTED, this.handleEvalRequest.bind(this));

  // ... and similarly for the budget window
  this.handleBudgetRequest = makeWindowOpenHandler('budget', function() {
    var budgetData = {
      roadMaintenanceBudget: this.simulation.budget.roadMaintenanceBudget,
      roadRate: Math.floor(this.simulation.budget.roadPercent * 100),
      fireMaintenanceBudget: this.simulation.budget.fireMaintenanceBudget,
      fireRate: Math.floor(this.simulation.budget.firePercent * 100),
      policeMaintenanceBudget: this.simulation.budget.policeMaintenanceBudget,
      policeRate: Math.floor(this.simulation.budget.policePercent * 100),
      taxRate: this.simulation.budget.cityTax,
      totalFunds: this.simulation.budget.totalFunds,
      taxesCollected: this.simulation.budget.taxFund
    };

    return [budgetData];
  }.bind(this));

  this.budgetWindow = new BudgetWindow(opacityLayerID, 'budget');
  this.budgetWindow.addEventListener(Messages.BUDGET_WINDOW_CLOSED, this.handleBudgetWindowClosure.bind(this));
  this.inputStatus.addEventListener(Messages.BUDGET_REQUESTED, this.handleBudgetRequest.bind(this));

  // ... and also the disaster window
  this.disasterWindow = new DisasterWindow(opacityLayerID, 'disasterWindow');
  this.disasterWindow.addEventListener(Messages.DISASTER_WINDOW_CLOSED, this.handleDisasterWindowClosure.bind(this));
  this.inputStatus.addEventListener(Messages.DISASTER_REQUESTED, this.handleDisasterRequest.bind(this));

  // ... the debug window
  this.debugWindow = new DebugWindow(opacityLayerID, 'debugWindow');
  this.debugWindow.addEventListener(Messages.DEBUG_WINDOW_CLOSED, this.handleDebugWindowClosure.bind(this));
  this.inputStatus.addEventListener(Messages.DEBUG_WINDOW_REQUESTED, this.handleDebugRequest.bind(this));

  // ... the settings window
  this.handleSettingsRequest = makeWindowOpenHandler('settings', function() {
    return [{autoBudget: this.simulation.budget.autoBudget, autoBulldoze: BaseTool.getAutoBulldoze(),
             speed: this.defaultSpeed, disasters: this.simulation.disasterManager.disastersEnabled}];
  }.bind(this));
  this.settingsWindow = new SettingsWindow(opacityLayerID, 'settingsWindow');
  this.settingsWindow.addEventListener(Messages.SETTINGS_WINDOW_CLOSED, this.handleSettingsWindowClosure.bind(this));
  this.inputStatus.addEventListener(Messages.SETTINGS_WINDOW_REQUESTED, this.handleSettingsRequest.bind(this));

  // ... the screenshot window
  this.screenshotWindow = new ScreenshotWindow(opacityLayerID, 'screenshotWindow');
  this.screenshotWindow.addEventListener(Messages.SCREENSHOT_WINDOW_CLOSED, this.handleScreenshotWindowClosure.bind(this));
  this.inputStatus.addEventListener(Messages.SCREENSHOT_WINDOW_REQUESTED, this.handleScreenshotRequest.bind(this));

  // ... the screenshot link window
  this.screenshotLinkWindow = new ScreenshotLinkWindow(opacityLayerID, 'screenshotLinkWindow');
  this.screenshotLinkWindow.addEventListener(Messages.SCREENSHOT_LINK_CLOSED, this.genericDialogClosure);

  // ... the save confirmation window
  this.saveWindow = new SaveWindow(opacityLayerID, 'saveWindow');
  this.saveWindow.addEventListener(Messages.SAVE_WINDOW_CLOSED, this.genericDialogClosure);

  // ... the touch warn window
  this.touchWindow = new TouchWarnWindow(opacityLayerID, 'touchWarnWindow');
  this.touchWindow.addEventListener(Messages.TOUCH_WINDOW_CLOSED, this.genericDialogClosure);

  // ... and finally the query window
  this.queryWindow = new QueryWindow(opacityLayerID, 'queryWindow');
  this.queryWindow.addEventListener(Messages.QUERY_WINDOW_CLOSED, this.genericDialogClosure);
  this.inputStatus.addEventListener(Messages.QUERY_WINDOW_NEEDED, this.handleQueryRequest.bind(this));

  // Listen for clicks on the save button
  this.inputStatus.addEventListener(Messages.SAVE_REQUESTED, this.handleSave.bind(this));

  // Listen for front end messages
  this.simulation.addEventListener(Messages.FRONT_END_MESSAGE, this.processFrontEndMessage.bind(this));

  // Listen for budget messages
  this.simulation.addEventListener(Messages.BUDGET_NEEDED, this.handleMandatoryBudget.bind(this));

  // Listen for tool clicks
  this.inputStatus.addEventListener(Messages.TOOL_CLICKED, this.handleTool.bind(this));

  // And pauses
  this.inputStatus.addEventListener(Messages.SPEED_CHANGE, this.handlePause.bind(this));

  // And date changes
  // XXX Not yet activated
  //this.simulation.addEventListener(Messages.DATE_UPDATED, this.onDateChange.bind(this));

  this.infoBar = InfoBar('cclass', 'population', 'score', 'funds', 'date', 'name');
  var initialValues = {
    classification: this.simulation.evaluation.cityClass,
    population: this.simulation.evaluation.cityPop,
    score: this.simulation.evaluation.cityScore,
    funds: this.simulation.budget.totalFunds,
    date: this.simulation.getDate(),
    name: this.name
  };
  this.infoBar(this.simulation, initialValues);

  this._notificationBar = new Notification('#notifications', this.gameCanvas, Text.messageText[Messages.WELCOME]);

  // Track when various milestones are first reached
  this._reachedTown = this._reachedCity = this._reachedCapital = this._reachedMetropolis = this._reacedMegalopolis = false;
  this.congratsWindow = new CongratsWindow(opacityLayerID, 'congratsWindow');
  this.congratsWindow.addEventListener(Messages.CONGRATS_WINDOW_CLOSED, this.genericDialogClosure);

  // The Zones view tints the map by district, and the permit panel counts the player's permits
  this.zonesView = new ZonesView(this.gameCanvas, GameCanvas.DEFAULT_ID, this.gameMap.zoning, tileSet.tileWidth,
                                 this.ordinances, this.gameMap);
  this.permitPanel = new PermitPanel(this.zonesView, this.gameMap.zoning, this.ordinances);
  if (savedGame)
    this.permitPanel.load(savedGame);

  // The Ghosts view draws what the rules held back. Each ghost is dated by the game year of its refusal.
  var simulation = this.simulation;
  this.gameMap.zoning.setClock(function() {
    return simulation.getDate().year;
  });
  if (savedGame && savedGame.ghosts)
    this.gameMap.zoning.setGhostLog(savedGame.ghosts);
  this.ghostsView = new GhostsView(this.gameCanvas, GameCanvas.DEFAULT_ID, this.gameMap.zoning, this.gameMap);

  // The ordinance cards window
  this.handleCardsRequest = makeWindowOpenHandler('cards', function() {
    return [this.ordinances];
  }.bind(this));
  this.cardsWindow = new CardsWindow(opacityLayerID, 'cardsWindow');
  this.cardsWindow.addEventListener(CARDS_WINDOW_CLOSED, this.handleCardsWindowClosure.bind(this));
  $('#cardsRequest').click(this.handleCardsRequest.bind(this));

  // Zones that painting turned on go off again when the player picks a tool that does not paint
  this._zonesShownForPainting = false;
  $('.toolButton').on('click', function(e) {
    var name = $(e.currentTarget).attr('data-tool') || '';
    if (this._zonesShownForPainting && name.indexOf('district-') !== 0) {
      this._zonesShownForPainting = false;
      this.permitPanel.showZones(false);
    }
  }.bind(this));
  $('#zonesToggle').on('click', function() { this._zonesShownForPainting = false; }.bind(this));

  // The district rules window: the board's own changes to a district's rules, within the town's limits
  this.handleRulesRequest = makeWindowOpenHandler('rules', function() {
    return [this.gameMap.zoning];
  }.bind(this));
  this.rulesWindow = new RulesWindow(opacityLayerID, 'rulesWindow');
  this.rulesWindow.addEventListener(RULES_WINDOW_CLOSED, this.handleRulesWindowClosure.bind(this));
  $('#rulesIntro').text(Text.districtRules.intro);
  $('#rulesRequest').click(this.handleRulesRequest.bind(this))
    .toggleClass('hidden', this.gameMap.zoning.editableDistricts().length === 0);

  // The "same card, different town" window
  this.handleCompareRequest = makeWindowOpenHandler('compare', function() {
    return [Towns.list(), Towns.getComparisons(), this.ordinances.cards(), this.townId];
  }.bind(this));
  this.compareWindow = new CompareWindow(opacityLayerID, 'compareWindow');
  this.compareWindow.addEventListener(COMPARE_WINDOW_CLOSED, this.genericDialogClosure);
  $('#compareRequest').click(this.handleCompareRequest.bind(this));

  // The town's two goals. Their clock starts when the player's turn does; a saved game brings it back.
  this.goals = new TownGoals(town, this.simulation, this.gameMap);
  if (savedGame)
    this.goals.load(savedGame);
  this._loadedGame = !!savedGame;
  this._goalsShownAt = null;
  // The line at the top of the map: a message stays until this time (by the clock on the wall, not the
  // game's), and then the standing line of town, year and deadline comes back
  this._statusUntil = 0;
  this._standingStatus = '';
  this._carriedCards = savedGame ? [] : (carriedCards || []);
  this._reportCards = [];
  this.endReportWindow = new EndReportWindow(opacityLayerID, 'endReportWindow');
  this.endReportWindow.addEventListener(END_REPORT_CLOSED, this.handleEndReportClosure.bind(this));

  // A new game opens with the town building itself. The player's tools stay locked until it has finished.
  // The town's builders (this.builders) then carry on platting lots under the player's rules. A saved game
  // has had its opening, so its builders take the town up as it was left.
  this.opening = null;
  this.builders = null;
  this.toolsLocked = false;
  if (!savedGame && town.opening)
    this.startOpening();
  else if (savedGame && town.opening)
    this.builders = new Opening(this.simulation, this.gameMap, town, true);

  // Listen for touches, so we can warn tablet users
  this.touchListener = touchListener.bind(this);
  window.addEventListener('touchstart', this.touchListener, false);

  // Unhide controls
  this.revealControls();

  // Run the sim
  this.tick = tick.bind(this);
  this.tick();

  // Paint the map
  var debug = Config.debug || Config.gameDebug;
  if (debug) {
    $('#debug').toggle();
    this.frameCount = 0;
    this.animStart = new Date();
    this.lastElapsed = -1;
  }

  this.commonAnimate = commonAnimate.bind(this);
  this.animate = (debug ? debugAnimate : this.commonAnimate).bind(this);
  this.animate();
}


var lockedDuringOpening = '.toolButton, #budgetRequest, #disasterRequest, #saveRequest, #settingsRequest, #cardsRequest, #rulesRequest, #compareRequest';


// Locks or unlocks the player's tools, and the buttons that could change the course of the town
Game.prototype.setToolsLocked = function(locked) {
  this.toolsLocked = locked;

  if (locked)
    this.inputStatus.clearTool();

  $(lockedDuringOpening).prop('disabled', locked);
  $('#controls').toggleClass('locked', locked);

  if (!locked)
    $('#saveRequest').prop('disabled', !Storage.canStore);

  // The ordinance tools stay disabled until their cards are in play
  showOrdinanceTools(this.ordinances, locked);
};


// Call when the ordinance cards may have changed the rules: shows the new rules wherever they are shown
Game.prototype.showOrdinances = function() {
  if (this.ordinances.version === this._ordinancesShown)
    return;
  this._ordinancesShown = this.ordinances.version;

  this.zonesView.refresh();
  this.permitPanel.refresh();

  // A tool whose card has left play is put down
  if (showOrdinanceTools(this.ordinances, this.toolsLocked))
    this.inputStatus.clearTool();
};


// Puts a message in the line at the top of the map for a few seconds, after which the standing line returns
Game.prototype.setStatus = function(text, seconds) {
  $('#permitStatusText').text(text);
  this._statusUntil = Date.now() + (seconds || STATUS_SECONDS) * 1000;
  this._standingStatus = '';
};


// Once the player's turn has begun and the last message has had its time: the town, the year and the deadline
Game.prototype.showStandingStatus = function() {
  if (this.opening !== null || Date.now() < this._statusUntil)
    return;

  var timed = this.goals.exist() && this.goals.hasStarted();
  var status = Text.toolMessages.standing(this.name, this.simulation.getDate().year,
    timed ? this.goals.deadline : null, timed ? this.goals.yearsLeft() : null);

  if (status !== this._standingStatus) {
    this._standingStatus = status;
    $('#permitStatusText').text(status);
  }
};


Game.prototype.handleCardsWindowClosure = function(message) {
  this.dialogOpen = false;
  this._openWindow = null;

  if (message)
    this.setStatus(message);

  this.showOrdinances();
};


Game.prototype.handleRulesWindowClosure = function(message) {
  this.dialogOpen = false;
  this._openWindow = null;

  if (message) {
    this.setStatus(message);
    this.zonesView.refresh();
    this.permitPanel.refresh();
  }
};


Game.prototype.startOpening = function() {
  var town = Towns.getTown(this.townId);

  this.opening = new Opening(this.simulation, this.gameMap, town);
  this.builders = this.opening;
  this._openingTown = town;
  this._openingLastYear = this.simulation.getDate().year + town.opening.years;
  this._openingLastFrame = null;
  this._openingPhasesOwed = 0;
  this._openingSkipped = false;
  this._openingStatus = '';

  this.setToolsLocked(true);

  $('#openingSkip').removeClass('hidden').click(function() {
    this._openingSkipped = true;
  }.bind(this));
};


// Called on every tick while the town is building itself. Runs as much of the opening as is due.
Game.prototype.runOpening = function() {
  var plan = this._openingTown.opening;
  var now = Date.now();
  var phases;

  if (this._openingSkipped) {
    phases = 2000;
  } else {
    // Spread the opening evenly over the time the town file allows for it. If the page was in the background
    // or paused, carry on from where it stopped rather than jumping ahead.
    var elapsed = this._openingLastFrame === null ? 0 : Math.min(now - this._openingLastFrame, 100);
    this._openingPhasesOwed += this.opening.totalPhases() * elapsed / (plan.seconds * 1000);
    phases = Math.floor(this._openingPhasesOwed);
    this._openingPhasesOwed -= phases;
  }

  this._openingLastFrame = now;

  var over = this.opening.run(phases);
  var year = this.simulation.getDate().year;
  var status = over ? Text.toolMessages.openingOver(year, this._openingTown.firstTry) :
    Text.toolMessages.openingRunning(this.name, year, this._openingLastYear, this.opening.news);

  if (status !== this._openingStatus) {
    this._openingStatus = status;
    $('#permitStatusText').text(status);
  }

  if (over) {
    if (Config.debug)
      console.log('Opening over. Map checksum: ' + mapChecksum(this.gameMap));

    this.opening = null;
    $('#openingSkip').addClass('hidden').off('click');
    this.setToolsLocked(false);

    // Cards brought from another town go into play as the turn begins
    // The first words of the player's turn stay up longer than other messages
    var carried = this.playCarriedCards();
    this.setStatus(carried !== '' ? status + ' ' + carried : status, 30);

    // Preservation comes into force as the opening ends, so the key to the zones has a rule to add
    this.permitPanel.refresh();

    // The player's turn begins, and with it the clock on the town's goals
    this.goals.start();
    this.showGoals(true);
  }
};


// Plays the cards the player brought from another town's end report, wherever they change something here.
// Returns a sentence saying what became of them, or '' if none were brought.
Game.prototype.playCarriedCards = function() {
  var played = [];
  var already = [];
  var nothing = [];
  var cards = {};
  this.ordinances.cards().forEach(function(card) { cards[card.id] = card; });

  this._carriedCards.forEach(function(id) {
    var card = cards[id];
    if (card === undefined)
      return;
    if (this.ordinances.isInPlay(id))
      already.push(card.name);
    else if (this.ordinances.changesNothingHere(id) || this.ordinances.play(id) === null)
      nothing.push(card.name);
    else
      played.push(card.name);
  }, this);

  this._carriedCards = [];
  this.showOrdinances();
  return Text.carriedCards.turn(played, already, nothing);
};


// The cards the player has in play, apart from those the town was founded with
Game.prototype.playerCards = function() {
  return this.ordinances.cards().filter(function(card) {
    return this.ordinances.isInPlay(card.id) && !this.ordinances.isStartingCard(card.id);
  }, this);
};


// Can the town be measured against its goals? A loaded game has to wait for its first tax collection in
// January: until then the simulation has not counted the town's people and taxes again.
Game.prototype.goalsCounted = function() {
  return !this._loadedGame || this.simulation.budget.taxCollections > 0;
};


// Shows the town's goals in the panel: the brief while the town builds itself, and then how the town stands
// against each goal. The town is measured once a game week at most, unless force is true.
Game.prototype.showGoals = function(force) {
  if (!this.goals.exist())
    return;

  var cityTime = this.simulation.getCityTime();
  if (!force && cityTime === this._goalsShownAt)
    return;
  this._goalsShownAt = cityTime;

  $('#goalsPanel').removeClass('hidden');
  var list = $('#goalsList').empty();

  if (!this.goals.hasStarted()) {
    // A game saved before its town had goals waits for its first count
    $('#goalsDeadline').text((this.opening === null ? 'They start when the town is counted in January. ' :
      'They start when your turn does. ') + this.goals.brief());
    return;
  }

  var left = this.goals.yearsLeft();
  $('#goalsDeadline').text(left > 0 ?
    'By ' + this.goals.deadline + ': ' + left + (left === 1 ? ' year' : ' years') + ' left.' :
    'The deadline was ' + this.goals.deadline + '.');

  if (!this.goalsCounted()) {
    $('<li>').text('The town is counted in January.').appendTo(list);
    return;
  }

  this.goals.status().forEach(function(goal) {
    $('<li>').text(Text.goalLine(goal)).appendTo(list);
  });
};


Game.prototype.handleEndReportClosure = function(choice) {
  this.dialogOpen = false;
  this._openWindow = null;

  if (choice === TRY_AGAIN) {
    // Back to the town picker, with this town picked
    window.location.hash = 'town=' + this.townId;
    window.location.reload();
  } else if (choice === CARRY_CARDS) {
    // Back to the town picker, with the cards to take to the next town
    window.location.hash = 'cards=' + this._reportCards.join(',');
    window.location.reload();
  }
};


Game.prototype.save = function() {
  var saveData = {name: this.name, everClicked: this.everClicked, townId: this.townId};
  BaseTool.save(saveData);
  this.permitPanel.save(saveData);
  saveData.ghosts = this.gameMap.zoning.getGhostLog();
  saveData.districts = this.gameMap.zoning.getPaintedDistricts();
  saveData.districtEdits = this.gameMap.zoning.getDistrictEdits();
  this.goals.save(saveData);
  this.ordinances.save(saveData);
  this.simulation.save(saveData);

  Storage.saveGame(saveData);
};


Game.prototype.load = function(saveData) {
  this.name = saveData.name;
  this.everClicked = saveData.everClicked;
  BaseTool.load(saveData);
  this.simulation.load(saveData);
};


var nextFrame =
  window.requestAnimationFrame ||
  window.mozRequestAnimationFrame ||
  window.webkitRequestAnimationFrame;


Game.prototype.revealControls = function() {
 $('.initialHidden').each(function(e) {
   $(this).removeClass('initialHidden');
 });

 this._notificationBar.news({subject: Messages.WELCOME});
 this.rci.update({residential: 750, commercial: 750, industrial: 750});
};


var genericDialogClosure = function() {
  this.dialogOpen = false;
  this._openWindow = null;
};


Game.prototype.onDateChange = function(date) {
  // Snow is only for show, so it does not draw on the seeded random numbers that the town's growth uses
  var unseeded = function() { return Math.floor(Math.random() * 65536); };

  if (date.month === 10 && Random.getChance(10, unseeded))
    this.gameCanvas.changeTileSet(this.snowTileSet);
  else if (date.month === 1)
    this.gameCanvas.changeTileSet(this.tileSet);
};


Game.prototype.handleDisasterWindowClosure = function(request) {
  this.dialogOpen = false;

  if (request === DisasterWindow.DISASTER_NONE)
    return;

  switch (request) {
    case DisasterWindow.DISASTER_MONSTER:
      this.simulation.spriteManager.makeMonster();
      break;

    case DisasterWindow.DISASTER_FIRE:
      this.simulation.disasterManager.makeFire();
      break;

    case DisasterWindow.DISASTER_FLOOD:
      this.simulation.disasterManager.makeFlood();
      break;

    case DisasterWindow.DISASTER_CRASH:
      this.simulation.disasterManager.makeCrash();
      break;

    case DisasterWindow.DISASTER_MELTDOWN:
      this.simulation.disasterManager.makeMeltdown();
      break;

    case DisasterWindow.DISASTER_TORNADO:
      this.simulation.spriteManager.makeTornado();
  }
};


Game.prototype.handleSettingsWindowClosure = function(actions) {
  this.dialogOpen = false;

  for (var i = 0, l = actions.length; i < l; i++) {
    var a = actions[i];

    switch (a.action) {
      case SettingsWindow.AUTOBUDGET:
        this.simulation.budget.setAutoBudget(a.data);
        break;

      case SettingsWindow.AUTOBULLDOZE:
        BaseTool.setAutoBulldoze(a.data);
        break;

      case SettingsWindow.SPEED:
        this.defaultSpeed = a.data;
        this.simulation.setSpeed(this.defaultSpeed);
        break;

      case SettingsWindow.DISASTERS_CHANGED:
        this.simulation.disasterManager.disastersEnabled = a.data;
        break;

      default:
        console.warn('Unexpected action', a);
    }
  }
};


Game.prototype.handleDebugWindowClosure = function(actions) {
  this.dialogOpen = false;

  for (var i = 0, l = actions.length; i < l; i++) {
    var a = actions[i];

    switch (a.action) {
      case DebugWindow.ADD_FUNDS:
        this.simulation.budget.spend(-20000);
        break;

      default:
        console.warn('Unexpected action', a);
    }
  }
};


Game.prototype.handleScreenshotWindowClosure = function(action) {
  this.dialogOpen = false;

  if (action === null)
    return;

  var dataURI;
  if (action === ScreenshotWindow.SCREENSHOT_VISIBLE)
    dataURI = this.gameCanvas.screenshotVisible();
  else if (action === ScreenshotWindow.SCREENSHOT_ALL)
    dataURI = this.gameCanvas.screenshotMap();

  this.dialogOpen = true;
  this._openWindow = 'screenshotLinkWindow';
  this.screenshotLinkWindow.open(dataURI);
};


Game.prototype.handleBudgetWindowClosure = function(data) {
  this.dialogOpen = false;

  if (!data.cancelled) {
    this.simulation.budget.roadPercent = data.roadPercent / 100;
    this.simulation.budget.firePercent = data.firePercent / 100;
    this.simulation.budget.policePercent = data.policePercent / 100;
    this.simulation.budget.setTax(data.taxPercent - 0);
    if (this.simNeededBudget) {
      this.simulation.budget.doBudgetWindow();
      this.simNeededBudget = false;
    } else {
      this.simulation.budget.updateFundEffects();
    }
  }
};


var makeWindowOpenHandler = function(winName, customFn) {
  customFn = customFn || null;

  return function() {
    if (this.dialogOpen) {
      console.warn('Request made to open ' + winName + ' window. There is a dialog open!');
      return;
    }

    this.dialogOpen = true;
    this._openWindow = winName + 'Window';
    var win = winName + 'Window';
    var data = [];

    if (customFn)
      data = customFn();

    this[win].open.apply(this[win], data);
  };
};


Game.prototype.handleDebugRequest = makeWindowOpenHandler('debug');
Game.prototype.handleDisasterRequest = makeWindowOpenHandler('disaster');
Game.prototype.handleQueryRequest = makeWindowOpenHandler('query');
Game.prototype.handleScreenshotRequest = makeWindowOpenHandler('screenshot');


Game.prototype.handleMandatoryBudget = function() {
  this.simNeededBudget = true;
  this.handleBudgetRequest();
};


Game.prototype.handleTool = function(data) {
  if (this.toolsLocked)
    return;

  var x = data.x;
  var y = data.y;

  // Were was the tool clicked?
  var tileCoords = this.gameCanvas.canvasCoordinateToTileCoordinate(x, y);

  if (tileCoords === null)
    return;

  var tool = this.inputStatus.currentTool;

  var budget = this.simulation.budget;
  var evaluation = this.simulation.evaluation;

  // do it!
  tool.doTool(tileCoords.x, tileCoords.y, this.simulation.blockMaps);

  tool.modifyIfEnoughFunding(budget);
  switch (tool.result) {
    case tool.TOOLRESULT_NEEDS_BULLDOZE:
      $('#toolOutput').text(Text.toolMessages.needsDoze);
      break;

    case tool.TOOLRESULT_NO_MONEY:
      $('#toolOutput').text(Text.toolMessages.noMoney);
      break;

    default:
      $('#toolOutput').html('Tools');
  }

  // Painting a district: show the districts, so the player sees what they painted. Zones shown this way are
  // hidden again when the player picks a tool that does not paint
  if (tool.paintsDistricts && tool.result === tool.TOOLRESULT_OK && !this.zonesView.isVisible()) {
    this.permitPanel.showZones(true);
    this._zonesShownForPainting = true;
  }

  // Tell the player what the permit office said about their public works
  if (tool.result === tool.TOOLRESULT_PERMIT_DENIED) {
    var message = Text.toolMessages.permitDenied + ' ' + tool.permit.reason;
    var card = tool.permit.cardThatWouldChangeIt;
    if (card !== null && card.inPlay)
      message += ' ' + Text.toolMessages.permitCardInPlay(card.name, !!Towns.getCards()[card.id].line);
    else if (card !== null)
      message += ' ' + Text.toolMessages.permitCard(card.name);

    // Say where it may go instead, when its use or size is what was refused
    var request = tool.permitRequest;
    var rule = tool.permit.rule;
    if (request && (rule === 'allows' || rule === 'maxDensity' || rule === 'newBuilding')) {
      var zoning = this.gameMap.zoning;
      var names = zoning.districtsAllowing(request.use, request.density)
        .map(function(key) { return zoning.districtRules(key).name; });
      message += ' ' + Text.toolMessages.allowedIn(askedFor(request), names, zoning.insideLine(0, 0) !== null);
    }
    this.setStatus(message, 14);
  } else if (tool.result === tool.TOOLRESULT_OK && tool.permit !== null) {
    this.setStatus(Text.toolMessages.permitApproved);

    // The Zones view leaves water untinted, and this build may have filled some in
    this.zonesView.refresh();
  } else if (tool.message) {
    // The ordinance tools build nothing and need no permit. They say what they did instead.
    this.setStatus(tool.message);
  } else if (tool.permitRequest !== null && tool.result !== tool.TOOLRESULT_OK) {
    // The click changed nothing and never reached the permit office. Say so, or the last permit's answer
    // stays on screen and reads as the answer to this click.
    var nothing = Text.toolMessages.nothingDone;
    if (tool.result === tool.TOOLRESULT_NO_MONEY)
      nothing = Text.toolMessages.nothingNoMoney;
    else if (tool.result === tool.TOOLRESULT_NEEDS_BULLDOZE)
      nothing = Text.toolMessages.nothingNeedsClearing;
    else if (tool.permitRequest.use === 'bulldoze')
      nothing = Text.toolMessages.nothingToClear;
    this.setStatus(nothing);
  }
};


Game.prototype.handleSave = function() {
  this.save();
  this.dialogOpen = true;
  this._openWindow = 'saveWindow';
  this.saveWindow.open();
};


Game.prototype.handlePause = function() {
  // XXX Currently only offer pause and run to the user
  // No real difference among the speeds until we optimise
  // the sim
  this.isPaused = !this.isPaused;

  if (this.isPaused)
    this.simulation.setSpeed(Simulation.SPEED_PAUSED);
  else
    this.simulation.setSpeed(this.defaultSpeed);
};


Game.prototype.handleInput = function() {
  if (!this.dialogOpen) {
    // Handle keyboard movement

    if (this.inputStatus.left)
      this.gameCanvas.moveWest();
    else if (this.inputStatus.up)
      this.gameCanvas.moveNorth();
    else if (this.inputStatus.right)
      this.gameCanvas.moveEast();
    else if (this.inputStatus.down)
      this.gameCanvas.moveSouth();
  }

  if (this.inputStatus.escape) {
    // We need to handle escape, as InputStatus won't know what dialogs are showing
    if (this.dialogOpen) {
      this.dialogOpen = false;
      this[this._openWindow].close();
      this._openWindow = null;
    } else
      this.inputStatus.clearTool();
  }
};


// Will be bound on construction
var touchListener = function(e) {
  window.removeEventListener('touchstart', this.touchListener, false);
  this._openWindow = 'touchWindow';
  this.dialogOpen = true;
  this.touchWindow.open();
};


Game.prototype.processFrontEndMessage = function(message) {
  var subject = message.subject;
  var d = new Date();

  if (Text.goodMessages[subject] !== undefined) {
    var cMessage = this.name + ' is now a ';

    switch (subject) {
      case Messages.REACHED_CAPITAL:
        if (!this._reachedCapital) {
          this._reachedCapital = true;
          cMessage += 'capital!';
        }
        break;

      case Messages.REACHED_CITY:
        if (!this._reachedCity) {
          this._reachedCity = true;
          cMessage += 'city!';
        }
        break;

      case Messages.REACHED_MEGALOPOLIS:
        if (!this._reachedMegalopolis) {
          this._reachedMegalopolis = true;
          cMessage += 'megalopolis!';
        }
        break;

      case Messages.REACHED_METROPOLIS:
        if (!this._reachedMetropolis) {
          this._reachedMetropolis = true;
          cMessage += 'metropolis!';
        }
        break;

      case Messages.REACHED_TOWN:
        if (!this._reachedTown) {
          this._reachedTown = true;
          cMessage += 'town!';
        }
        break;
    }

    if (this.lastBadMessageTime === null || d - this.lastBadMessageTime > disasterTimeout) {
      this.lastBadMessageTime = null;
      this._notificationBar.goodNews(message);
    }

    // No interruptions while the town is building itself
    if (cMessage !== (this.name + ' is now a ') && this.opening === null) {
      this.dialogOpen = true;
      this._openWindow = 'congratsWindow';
      this.congratsWindow.open(cMessage);
    }

    return;
  }

  // Show disaster if applicable
  if (message.data) {
    if (message.data.showable)
    this.monsterTV.show(message.data.x, message.data.y);
    else if (message.data.trackable)
    this.monsterTV.track(message.data.x, message.data.y, message.data.sprite);
  }

  if (Text.badMessages[subject] !== undefined) {
    this._notificationBar.badNews(message);
    if (Messages.DISASTER_MESSAGES.indexOf(message.subject) !== -1)
      this.lastBadMessageTime = d;
    return;
  }

  if (Text.neutralMessages[subject] !== undefined) {
    if (this.lastBadMessageTime === null || d - this.lastBadMessageTime > disasterTimeout) {
      this.lastBadMessageTime = null;
      this._notificationBar.news(message);
    }
    return;
  }

  console.warn('Unexpected message: ', subject);
};


Game.prototype.calculateMouseForPaint = function() {
  // Determine whether we need to draw a tool outline in the
  // canvas
  var mouse = null;

  if (this.inputStatus.mouseX !== -1 && this.inputStatus.toolWidth > 0) {
    var tileCoords = this.gameCanvas.canvasCoordinateToTileOffset(this.inputStatus.mouseX, this.inputStatus.mouseY);
    if (tileCoords !== null) {
      mouse = {};

      mouse.x = tileCoords.x;
      mouse.y = tileCoords.y;

      // The inputStatus fields came from DOM attributes, so will be strings.
      // Coerce back to numbers.
      mouse.width = this.inputStatus.toolWidth - 0;
      mouse.height = this.inputStatus.toolWidth - 0;
      mouse.colour = this.inputStatus.toolColour || 'yellow';
    }
  }

  return mouse;
};


Game.prototype.calculateSpritesForPaint = function(canvas) {
  var origin = canvas.getTileOrigin();
  var spriteList = this.simulation.spriteManager.getSpritesInView(origin.x, origin.y, canvas.canvasWidth, canvas.canvasHeight);

  if (spriteList.length === 0)
    return null;

  return spriteList;
};


var tick = function() {
  this.handleInput();

  if (this.dialogOpen) {
    window.setTimeout(this.tick, 0);
    return;
  }

  if (!this.simulation.isPaused() && !$('#tooSmall').is(':visible')) {
    // Run the sim: at the opening's own pace while the town builds itself, and at the game's after that
    if (this.opening !== null)
      this.runOpening();
    else
      this.simulation.simTick();

    if (this.opening === null && this.builders !== null)
      this.builders.follow();
  }

  this.permitPanel.setGrowthRefused(this.gameMap.zoning.refusedGrowthLots);
  this.ghostsView.update();

  // Once a year the ordinance cards in play do their work: a tax collects, projects open, a vote is held
  var news = this.ordinances.tick();
  if (news.length > 0)
    this.setStatus(news.join(' '), 12);
  this.showStandingStatus();
  this.showOrdinances();
  // A game saved before its town had goals starts the clock at its first count after loading, so that the
  // goals are measured against a town that has been counted
  if (this.opening === null && this.goals.exist() && !this.goals.hasStarted() && this.goalsCounted()) {
    this.goals.start();
    this._goalsShownAt = null;
  }
  this.showGoals(false);

  // At the deadline, the end report. It is shown once; the player may keep playing after it.
  if (this.opening === null && this.goals.isDue() && !this.goals.reported && !this.dialogOpen && this.goalsCounted()) {
    this.goals.reported = true;
    this.dialogOpen = true;
    this._openWindow = 'endReportWindow';
    this.showGoals(true);
    var cards = this.playerCards();
    this._reportCards = cards.map(function(card) { return card.id; });
    this.endReportWindow.open(this.name, this.goals, Towns.getTown(this.townId).districts,
                              cards.map(function(card) { return card.name; }), editedLines(this.gameMap.zoning));
  }

  // Run this even when paused: you can still build when paused
  this.mouse = this.calculateMouseForPaint();

  window.setTimeout(this.tick, 0);
};


var commonAnimate = function() {
  if (this.dialogShowing) {
    nextFrame(this.animate);
    return;
  }

  // Sprites stay still during the opening: they draw random numbers, and how many they draw depends on how
  // fast the screen is painted, which would make the town build differently each time
  if (!this.isPaused && this.opening === null)
    this.simulation.spriteManager.moveObjects(this.simulation._constructSimData());

  var sprites = this.calculateSpritesForPaint(this.gameCanvas);
  this.gameCanvas.paint(this.mouse, sprites, this.isPaused);
  this.ghostsView.paint();
  this.zonesView.paint();

  sprites = this.calculateSpritesForPaint(this.monsterTV.canvas);
  this.monsterTV.paint(sprites, this.isPaused);

  nextFrame(this.animate);
};


var debugAnimate = function() {
  var date = new Date();
  var elapsed = Math.floor((date - this.animStart) / 1000);

  if (elapsed > this.lastElapsed && this.frameCount > 0) {
    $('#fpsValue').text(Math.floor(this.frameCount/elapsed));
    this.lastElapsed = elapsed;
  }

  this.frameCount++;
  this.commonAnimate();
};


export { Game };
