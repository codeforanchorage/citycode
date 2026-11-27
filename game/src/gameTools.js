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
 * Modified for Plat & Ballot (Brendan Babb, November 2026): added the apartments tool, and gave each tool the permit it must ask for.
 *
 */

import { BuildingTool } from './buildingTool.js';
import { BulldozerTool } from './bulldozerTool.js';
import { EventEmitter } from './eventEmitter.js';
import { QUERY_WINDOW_NEEDED } from './messages.ts';
import { MiscUtils } from './miscUtils.js';
import { ParkTool } from './parkTool.js';
import { RailTool } from './railTool.js';
import { RoadTool } from './roadTool.js';
import { QueryTool } from './queryTool.js';
import * as TileValues from "./tileValues.ts";
import { WireTool } from './wireTool.js';

function GameTools(map) {
  var tools = EventEmitter({
    airport: new BuildingTool(10000, TileValues.AIRPORT, map, 6, false),
    apartments: new BuildingTool(200, TileValues.RZB, map, 3, false),
    bulldozer: new BulldozerTool(map),
    coal: new BuildingTool(3000, TileValues.POWERPLANT, map, 4, false),
    commercial: new BuildingTool(100, TileValues.COMCLR, map, 3, false),
    fire: new BuildingTool(500, TileValues.FIRESTATION, map, 3, false),
    industrial: new BuildingTool(100, TileValues.INDCLR, map, 3, false),
    nuclear: new BuildingTool(5000, TileValues.NUCLEAR, map, 4, true),
    park: new ParkTool(map),
    police: new BuildingTool(500, TileValues.POLICESTATION, map, 3, false),
    port: new BuildingTool(3000, TileValues.PORT, map, 4, false),
    rail: new RailTool(map),
    residential: new BuildingTool(100, TileValues.FREEZ, map, 3, false),
    road: new RoadTool(map),
    query: new QueryTool(map),
    stadium: new BuildingTool(5000, TileValues.STADIUM, map, 4, false),
    wire: new WireTool(map),
  });

  // What each tool asks the permit office for. The query tool builds nothing, so asks for nothing.
  var permitRequests = {
    airport: {use: 'port', label: 'an airport'},
    apartments: {use: 'residential', density: 2},
    bulldozer: {use: 'bulldoze'},
    coal: {use: 'utility', label: 'a coal power plant'},
    commercial: {use: 'commercial', density: 1},
    fire: {use: 'civic', label: 'a fire station'},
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

  Object.keys(permitRequests).forEach(function(name) {
    tools[name].permitRequest = permitRequests[name];
  });

  tools.query.addEventListener(QUERY_WINDOW_NEEDED, MiscUtils.reflectEvent.bind(tools, QUERY_WINDOW_NEEDED));

  return tools;
}


export { GameTools };
