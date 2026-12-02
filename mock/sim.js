// The prototype of CityCode, from when the game was called Plat & Ballot. Kept as it was: see CLAUDE.md.
/* ---------- toy simulation: deterministic, no forecasts ---------- */
const W = 28, H = 18, YEARS = 20;
const T = { WATER: 0, LAND: 1, HILL: 2, RESERVE: 3 };
const UNITS = [0, 1, 3, 8];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Each start is a fictional town. `paint` lays out terrain and the opening city. */
const CITIES = [
  {
    id: "alder", name: "Alder Bend", kind: "The Boundary",
    constraint: "A compact river town ringed by farmland it has promised to keep.",
    rule: "Starts with a growth line already drawn.",
    cx: 15, cy: 9, seed: 11, growth: 0.026, buildRate: 12, taxBase: 0.92, svc: 1.0, amen0: 0.3, upBase: 0.5, fringe: -0.012,
    defaults: { boundary: true, penny: false },
    paint(m, r) {
      for (let y = 0; y < H; y++) { const x = 12 + Math.round(1.6 * Math.sin(y / 2.6)); m.t[y * W + x] = T.WATER; }
      for (let y = 0; y < H; y++) for (let x = 0; x < 4; x++) if (x < 2 + r() * 2.2) m.t[y * W + x] = T.HILL;
      m.fill((d) => d < 1.3 ? 3 : d < 2.4 ? 2 : d < 4.6 ? 1 : 0);
      m.cap = (d) => d < 2.5 ? 3 : d < 5 ? 2 : 1;
    }
  },
  {
    id: "redbud", name: "Redbud Flats", kind: "The Sprawl",
    constraint: "Flat land in every direction, spread thin, with a small tax base to maintain it.",
    rule: "Nothing stops the next subdivision.",
    cx: 14, cy: 9, seed: 23, growth: 0.027, buildRate: 14, taxBase: 0.86, svc: 1.0, amen0: 0.1, upBase: 0.5, fringe: 0.012,
    defaults: { boundary: false, penny: false },
    paint(m, r) {
      m.blob(21, 4, 1.5, T.WATER);
      m.fill((d, x, y) => {
        const e = Math.hypot((x - 14) * 0.72, y - 9);
        if (d < 1.3) return 2;
        return e < 6.2 && r() < 0.7 ? 1 : 0;
      });
      m.cap = (d) => d < 2 ? 3 : d < 4 ? 2 : 1;
    }
  },
  {
    id: "gullwick", name: "Gullwick", kind: "The Old Port",
    constraint: "Built out to the water generations ago. Almost no empty land, and a protected old core.",
    rule: "Preservation districts cannot change.",
    cx: 14, cy: 9, seed: 37, growth: 0.026, buildRate: 12, taxBase: 0.8, svc: 1.0, amen0: 0.8, upBase: 0.5, fringe: -0.03,
    defaults: { boundary: false, penny: false },
    paint(m, r) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const coast = 19 + Math.round(1.4 * Math.sin(y / 2.1) + r() * 0.8);
        if (x >= coast) m.t[y * W + x] = T.WATER;
        if (x < 7 + Math.round(1.2 * Math.cos(y / 3))) m.t[y * W + x] = T.HILL;
      }
      m.blob(18, 9, 1.3, T.WATER);
      for (let x = 0; x < W; x++) if (m.t[x] !== T.HILL) m.t[x] = T.WATER;
      m.fill((d) => d < 2.6 ? 3 : d < 6 ? 2 : (r() < 0.9 ? 1 : 0));
      m.cap = () => 2;
      m.freezeWithin = 3.6;
    }
  },
  {
    id: "mill", name: "Mill Lakes", kind: "The Grid",
    constraint: "Block after block of single houses on identical lots, between the lakes.",
    rule: "One house per lot outside downtown.",
    cx: 14, cy: 8, seed: 41, growth: 0.022, buildRate: 12, taxBase: 0.9, svc: 1.05, amen0: 0.5, upBase: 0.5, fringe: -0.03,
    defaults: { boundary: false, penny: false },
    paint(m) {
      m.blob(8, 5, 1.7, T.WATER); m.blob(20, 12, 1.9, T.WATER); m.blob(8, 14, 1.4, T.WATER); m.blob(21, 3, 1.2, T.WATER);
      m.fill((d) => d < 1.6 ? 3 : d < 6.6 ? 1 : 0);
      m.cap = (d) => d < 2 ? 3 : 1;
    }
  },
  {
    id: "pelican", name: "Pelican Junction", kind: "The Sandbox",
    constraint: "Fast-growing lowland laced with bayous. Few rules about what goes where.",
    rule: "Any lot may be built to any density.",
    cx: 13, cy: 9, seed: 53, growth: 0.03, buildRate: 16, taxBase: 0.86, svc: 1.0, amen0: 0.3, upBase: 0.72, fringe: -0.02,
    defaults: { boundary: false, penny: false },
    paint(m, r) {
      for (let x = 0; x < W; x++) { const y = 4 + Math.round(1.5 * Math.sin(x / 3.2)); m.t[y * W + x] = T.WATER; }
      for (let x = 6; x < W; x++) { const y = 14 + Math.round(1.3 * Math.cos(x / 2.7)); m.t[y * W + x] = T.WATER; }
      m.fill((d) => d < 1.4 ? 3 : d < 6.2 ? (r() < 0.78 ? (r() < 0.25 ? 2 : 1) : 0) : 0);
      m.cap = () => 3;
    }
  }
];

function buildMap(city) {
  const r = mulberry(city.seed), n = W * H;
  const m = { t: new Array(n).fill(T.LAND), dens0: new Array(n).fill(0), dist: new Array(n), noise: new Array(n), cap: () => 1, freezeWithin: 0 };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) m.dist[y * W + x] = Math.hypot(x - city.cx, y - city.cy);
  m.blob = (bx, by, rad, type) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.hypot(x - bx, y - by) <= rad) m.t[y * W + x] = type;
  };
  m.fill = (fn) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (m.t[i] === T.LAND) m.dens0[i] = fn(m.dist[i], x, y);
    }
  };
  city.paint(m, r);
  const nr = mulberry(city.seed * 7 + 1);
  for (let i = 0; i < n; i++) m.noise[i] = nr();
  m.baseCap = m.dist.map((d, i) => Math.max(m.cap(d), m.dens0[i]));
  m.frozen = m.dist.map((d) => d < m.freezeWithin);
  return m;
}
CITIES.forEach((c) => { c.map = buildMap(c); });

function margin(support) {
  if (support >= 56) return "comfortably";
  if (support >= 50) return "narrowly";
  return null;
}

/* The automatic growth line: hugs most of today's town, not its farthest outpost. */
function autoLine(city) {
  const m = city.map, ds = [];
  for (let i = 0; i < W * H; i++) if (m.dens0[i] > 0) ds.push(m.dist[i]);
  ds.sort((a, b) => a - b);
  const edge = ds[Math.floor(ds.length * 0.8)] + 1.0;
  return m.dist.map((d) => d <= edge);
}

/* What the zoning allows on one lot: the densest building permitted, and whether it is a frozen preservation lot. */
function zoneAt(city, i, inside) {
  const m = city.map, frozen = m.frozen[i];
  return { frozen, cap: frozen ? m.dens0[i] : Math.min(3, m.baseCap[i] + (inside && inside[i] ? 1 : 0)) };
}

/* cards: {boundary, penny}; resp: how readily builders add density (0.6 cautious .. 1.4 eager)
   opts.inside: a hand-drawn line (true = inside); opts.site: {x, y} where the penny projects go */
function runCity(city, cards, resp, opts) {
  opts = opts || {};
  const m = city.map, n = W * H;
  const site = opts.site || { x: city.cx, y: city.cy };
  const sdist = m.dist.map((_, i) => Math.hypot((i % W) - site.x, ((i / W) | 0) - site.y));
  const where = opts.site ? "at the site you picked" : "downtown";
  const dens = m.dens0.slice();
  let amen = city.amen0, maint = 0, backlog = 0, pressure = 0, smooth = 0;
  let inside = null;
  if (cards.boundary) inside = opts.inside || autoLine(city);
  const penny = cards.penny ? { active: true, start: 1, delivered: 0 } : null;
  const capOf = (i) => m.frozen[i] ? m.dens0[i] : Math.min(3, m.baseCap[i] + (inside && inside[i] ? 1 : 0));
  const snaps = [];
  const measure = (year, events) => {
    let homes = 0, land = 0, road = 0;
    for (let i = 0; i < n; i++) if (dens[i] > 0) { homes += UNITS[dens[i]]; land++; road += city.svc * (0.55 + m.dist[i] / 11); }
    const revenue = homes * city.taxBase, cost = road + homes * 0.3 + maint;
    const s = { year, dens: dens.slice(), homes, land, revenue, budget: revenue / cost, pressure: smooth, amen, events, inside, pennyActive: !!(penny && penny.active) };
    snaps.push(s);
    return s;
  };
  let cur = measure(0, []);
  for (let y = 1; y <= YEARS; y++) {
    const events = [];
    if (y === 1 && cards.boundary) events.push("The growth line takes effect. New building stays inside it.");
    if (y === 1 && penny) events.push("Voters approve the penny " + margin(51 + 12 * (1 - city.amen0)) + ". Collections begin.");
    const sq = clamp(cur.budget, 0.5, 1.3);
    const drag = penny && penny.active ? 0.03 : 0;
    const attract = 0.75 + 0.25 * sq + 0.5 * (amen - city.amen0) - drag - 0.12 * Math.min(pressure, 1);
    let demand = cur.homes * city.growth * attract + backlog * 0.6;
    let actions = city.buildRate;
    while (demand >= 1 && actions > 0) {
      let best = -1, bestScore = 0.35, bestUp = false;
      for (let i = 0; i < n; i++) {
        if (m.t[i] !== T.LAND) continue;
        const d = m.dist[i], d0 = dens[i];
        let score;
        if (d0 === 0) {
          if (inside && !inside[i]) continue;
          const x = i % W, yy = (i / W) | 0;
          const adj = (x > 0 && dens[i - 1] > 0) || (x < W - 1 && dens[i + 1] > 0) || (yy > 0 && dens[i - W] > 0) || (yy < H - 1 && dens[i + W] > 0);
          if (!adj) continue;
          score = 1.0 + d * city.fringe + m.noise[i] * 0.15 + (sdist[i] < 4 ? (amen - city.amen0) * 0.3 : 0);
        } else {
          if (d0 >= capOf(i)) continue;
          /* the dial only scales responses to a card: new downtown projects, and density the line newly allows */
          const pull = ((d < 4 ? city.amen0 : 0) + (sdist[i] < 4 ? (amen - city.amen0) * resp : 0)) * 1.1;
          score = city.upBase + pull + Math.min(pressure, 1.5) * 0.6 - d * 0.04 - (d0 - 1) * 0.08;
          if (d0 >= m.baseCap[i]) score *= resp;
          score += m.noise[i] * 0.1;
          if (score < 0.75) continue;   /* redevelopment only pencils out once prices rise enough */
        }
        if (score > bestScore) { bestScore = score; best = i; bestUp = d0 > 0; }
      }
      if (best < 0) break;
      const before = UNITS[dens[best]];
      dens[best]++;
      demand -= UNITS[dens[best]] - before;
      actions--;
    }
    backlog = Math.max(0, demand);
    pressure = clamp(backlog / (cur.homes * 0.06), 0, 1.5);
    smooth = smooth * 0.65 + pressure * 0.35;   /* shown value: a few years' average, so one lumpy year does not swing the meter */
    if (penny && penny.active && y === penny.start + 7) {
      const gain = 0.5 * (1 - amen);
      amen += gain; maint += cur.revenue * 0.025; penny.delivered++;
      const support = 44 + 28 * gain + 10 * clamp(1 - cur.budget, 0, 0.4);
      const mg = margin(support);
      if (y + 8 > YEARS + 4) { penny.active = false; events.push("Penny projects open " + where + ", paid in cash."); }
      else if (mg) { penny.start = y + 1; events.push("Penny projects open " + where + ", paid in cash. Voters renew the tax " + mg + "."); }
      else { penny.active = false; events.push("Penny projects open " + where + ", paid in cash. Voters decline to renew, and the tax expires."); }
    }
    cur = measure(y, events);
  }
  return snaps;
}

if (typeof module !== "undefined") module.exports = { CITIES, runCity, autoLine, zoneAt, W, H, T, UNITS, YEARS };
