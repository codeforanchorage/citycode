/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// A growth line divides the map into the lots inside it and the lots outside. It is kept as one entry for
// every lot, row by row: true if the lot is inside. A card that draws a line says what each side may build
// (see zoning.ts); this module only draws the line, lets it be redrawn, and packs it for a saved game.

export interface Point {
  x: number;
  y: number;
}

function distance(x: number, y: number, centre: Point): number {
  return Math.sqrt((x - centre.x) * (x - centre.x) + (y - centre.y) * (y - centre.y));
}

// The line a town gets when the card is first played: a circle about the town centre that takes in most of
// today's town, not its farthest outpost.
//
// built lists every tile that has something on it. coversShareOfTown is the share of those tiles, nearest the
// centre first, that the line must take in (0.8 for four fifths). margin is how many tiles of room to leave
// beyond the last of them.
export function autoLine(width: number, height: number, centre: Point, built: Point[], coversShareOfTown: number,
                         margin: number): boolean[] {
  const distances = built.map((tile) => distance(tile.x, tile.y, centre));
  distances.sort((a, b) => a - b);

  let reach = margin;
  if (distances.length > 0) {
    const share = Math.max(0, Math.min(coversShareOfTown, 1));
    reach = distances[Math.min(distances.length - 1, Math.floor(distances.length * share))] + margin;
  }

  const line: boolean[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      line.push(distance(x, y, centre) <= reach);
    }
  }

  return line;
}

// A shape in a town file: a rect of [left, top, right, bottom], inclusive, or a circle of [centreX, centreY, radius]
export interface LineShape {
  rect?: number[];
  circle?: number[];
}

// The line a town is founded with, from the shapes in its town file: a lot is inside the line if it is inside
// any of the shapes.
export function lineFromShapes(width: number, height: number, shapes: LineShape[]): boolean[] {
  const line: boolean[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let inside = false;

      for (const shape of shapes) {
        if (shape.rect !== undefined && shape.rect.length === 4) {
          inside = inside || (x >= shape.rect[0] && y >= shape.rect[1] && x <= shape.rect[2] && y <= shape.rect[3]);
        } else if (shape.circle !== undefined && shape.circle.length === 3) {
          inside = inside || distance(x, y, { x: shape.circle[0], y: shape.circle[1] }) <= shape.circle[2];
        }
      }

      line.push(inside);
    }
  }

  return line;
}

// Redraws the line by hand: takes the square of lots around (x, y) inside the line, or leaves it out. radius 1
// is a 3x3 square. Returns true if any lot changed sides.
export function paintLine(line: boolean[], width: number, height: number, x: number, y: number, radius: number,
                          inside: boolean): boolean {
  let changed = false;

  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const px = x + dx;
      const py = y + dy;
      if (px < 0 || py < 0 || px >= width || py >= height) {
        continue;
      }

      if (line[py * width + px] !== inside) {
        line[py * width + px] = inside;
        changed = true;
      }
    }
  }

  return changed;
}

// Packs a line into a short piece of text for a saved game: the lengths of its runs of lots, first a run of
// lots outside the line, then a run inside, and so on. "5,3,4" is five lots outside, three inside, four outside.
export function encodeLine(line: boolean[]): string {
  const runs: number[] = [];
  let current = false;
  let length = 0;

  for (const inside of line) {
    if (inside === current) {
      length++;
    } else {
      runs.push(length);
      current = inside;
      length = 1;
    }
  }

  runs.push(length);
  return runs.join(",");
}

// Unpacks a line. Returns null if the text does not describe a line of exactly the given number of lots.
export function decodeLine(text: unknown, lots: number): boolean[] | null {
  if (typeof text !== "string" || text === "") {
    return null;
  }

  const line: boolean[] = [];
  let current = false;

  for (const run of text.split(",")) {
    const length = Number(run);
    if (!(length >= 0) || Math.floor(length) !== length || line.length + length > lots) {
      return null;
    }

    for (let i = 0; i < length; i++) {
      line.push(current);
    }

    current = !current;
  }

  return line.length === lots ? line : null;
}
