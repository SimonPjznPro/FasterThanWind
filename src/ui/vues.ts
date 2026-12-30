import { Crew, Ship, Side, deckOf } from '../sim/combat';
import { ROOMS_PER_DECK, T } from '../sim/data';
import { Game } from './game';
import { ICONS, IconName, paint, pirate } from './pixels';

/** Vues dessinées en vrais pixels dans une petite image, agrandie ensuite par la scène. */

export interface Pt { x: number; y: number }
type Ctx = CanvasRenderingContext2D;
type Poly = [number, number][];

export interface ShipView {
  w: number;
  h: number;
  /** Hauteur de mâture qui peut dépasser sous la barre du haut. */
  overflow: number;
  /** Tous les étages sont-ils visibles en même temps ? */
  allDecks: boolean;
  draw(g: Ctx, game: Game, side: Side, now: number): void;
  roomAt(p: Pt, side: Side, deck: number): number | null;
  /** Milieu de la salle, pour viser et pour les textes d'état. */
  middle(room: number, side: Side): Pt;
  /** Ancrage du nom de la salle (centré, texte au-dessus du point). */
  label(room: number, side: Side): Pt;
}

const col = (room: number) => room % ROOMS_PER_DECK;

const COLORS = {
  player: {
    dark: '#3a2116', hull: '#7a4a2a', plank: '#643a20', trim: '#e0a63a', wall: ['#a06a3c', '#80522f'],
    floor: ['#c98f55', '#b27a45', '#8f6040'], line: ['#b57d46', '#9c6838', '#7b5033'], sail: '#fff0cc', fold: '#e6cf9c', mark: '#1c1420',
  },
  enemy: {
    dark: '#1f1a28', hull: '#4a4152', plank: '#3b3443', trim: '#8f4bab', wall: ['#6b5f70', '#554b5b'],
    floor: ['#9a8a94', '#83747f', '#685c69'], line: ['#887882', '#72646e', '#584d59'], sail: '#5b5268', fold: '#473f53', mark: '#f3e6d0',
  },
};

// ---- Outils de dessin sans lissage ----

function rect(g: Ctx, x: number, y: number, w: number, h: number, c: string): void {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function fill(g: Ctx, pts: Poly, c: string): void {
  g.fillStyle = c;
  const ys = pts.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y < Math.max(...ys); y++) {
    const cut: number[] = [];
    pts.forEach(([x1, y1], i) => {
      const [x2, y2] = pts[(i + 1) % pts.length];
      const m = y + 0.5;
      if ((y1 <= m) !== (y2 <= m)) cut.push(x1 + ((m - y1) / (y2 - y1)) * (x2 - x1));
    });
    cut.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cut.length; i += 2) {
      const a = Math.round(cut[i]);
      g.fillRect(a, y, Math.max(1, Math.round(cut[i + 1]) - a), 1);
    }
  }
}

function line(g: Ctx, x1: number, y1: number, x2: number, y2: number, c: string, thick = 1): void {
  g.fillStyle = c;
  const n = Math.max(1, Math.round(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1))));
  for (let i = 0; i <= n; i++) {
    g.fillRect(Math.round(x1 + ((x2 - x1) * i) / n), Math.round(y1 + ((y2 - y1) * i) / n), thick, thick);
  }
}

function outline(g: Ctx, pts: Poly, c: string, thick = 1): void {
  pts.forEach(([x, y], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length];
    line(g, x, y, x2, y2, c, thick);
  });
}

const cache = new Map<string, HTMLCanvasElement>();
function memo(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
  let c = cache.get(key);
  if (!c) cache.set(key, (c = make()));
  return c;
}
const icon = (name: IconName) => memo(name, () => paint(ICONS[name]));
const sailor = (side: Side, id: number, step: 0 | 1) => memo(`${side}${id}${step}`, () => pirate(side, id, step));

function canvas(w: number, h: number, draw: (g: Ctx) => void): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  return cv;
}

function drawSailor(g: Ctx, game: Game, side: Side, c: Crew, at: Pt, now: number, left: boolean): void {
  const run = !game.paused;
  const walking = c.task === 'marche' && run;
  const busy = ['feu', 'breche', 'repare', 'releve'].includes(c.task) && run;
  const img = sailor(side, c.id, walking && Math.floor(now / 130) % 2 ? 1 : 0);
  const x = Math.round(at.x);
  const y = Math.round(at.y) - (busy ? Math.floor(now / 150) % 2 : 0);
  g.save();
  g.translate(x, y);
  if (c.task === 'a-terre') {
    g.rotate(Math.PI / 2);
    g.drawImage(img, -12, -7);
  } else {
    if (left) g.scale(-1, 1);
    g.drawImage(img, -6, -14);
  }
  g.restore();
  const down = c.task === 'a-terre';
  if (down || c.hp < T.crewHp) {
    rect(g, x - 6, y - 17, 12, 3, '#1c1420');
    const ratio = down ? c.downLeft / T.downTime : c.hp / T.crewHp;
    rect(g, x - 5, y - 16, Math.max(1, 10 * ratio), 1, down || c.hp < 35 ? '#ff5a46' : '#7fd069');
  }
  if (side === 'player' && game.crew === c.id) {
    fill(g, [[x - 4, y - 23], [x + 4, y - 23], [x, y - 18]], '#ffd23e');
  }
}

const selectable = (game: Game, side: Side) => (side === 'player' ? game.crew !== null : game.cannon !== null);
const targeted = (game: Game, side: Side, room: number) =>
  side === 'enemy' && game.combat.ships.player.cannons.some((c) => c.target === room);

function roomJob(ship: Ship, room: number): number {
  const r = ship.rooms[room];
  if (r.fire) return r.fireProgress / T.fireTime;
  if (r.breaches) return r.breachProgress / T.breachTime;
  return r.hp < r.maxHp ? r.repairProgress / T.repairTime : 0;
}

function reticle(g: Ctx, x: number, y: number): void {
  const c = '#ff4a36';
  for (const [dx, dy] of [[-8, 0], [5, 0]] as const) rect(g, x + dx, y + dy, 4, 1, c);
  for (const [dx, dy] of [[0, -8], [0, 5]] as const) rect(g, x + dx, y + dy, 1, 4, c);
  outline(g, [[x - 3, y - 6], [x + 3, y - 6], [x + 6, y - 3], [x + 6, y + 3], [x + 3, y + 6], [x - 3, y + 6], [x - 6, y + 3], [x - 6, y - 3]], c);
}

// ---- Vue de côté : le navire en coupe, tous les étages visibles ----

const S = { w: 204, h: 155, floors: [86, 114, 142], tall: 26, water: 120 };
/** Début et largeur des salles par étage : la coque se resserre vers le bas. */
const SPAN = [[18, 48], [18, 48], [27, 42]];
export const SIDE_WATERLINE = S.water;

function sideBox(room: number, side: Side): { x: number; y: number; w: number; h: number } {
  const d = deckOf(room);
  const [x0, w] = SPAN[d];
  const x = x0 + col(room) * w;
  return { x: side === 'enemy' ? S.w - x - w : x, y: S.floors[d] - S.tall, w, h: S.tall };
}

function sideMasts(side: Side): HTMLCanvasElement {
  return memo(`mats-cote-${side}`, () => canvas(S.w, S.h, (g) => {
    const c = COLORS[side];
    if (side === 'enemy') { g.translate(S.w, 0); g.scale(-1, 1); }
    for (const [x, top] of [[42, 24], [92, 6], [139, 18]]) {
      line(g, x, top + 4, x - 20, 86, c.dark);
      line(g, x, top + 4, x + 22, 86, c.dark);
      rect(g, x - 1, top, 3, 88 - top, c.dark);
      rect(g, x, top, 1, 88 - top, c.plank);
    }
    line(g, 180, 80, 202, 62, c.dark, 3);
    line(g, 140, 24, 201, 62, c.dark);
  }));
}

function sideHull(side: Side): HTMLCanvasElement {
  return memo(`coque-cote-${side}`, () => canvas(S.w, S.h, (g) => {
    const c = COLORS[side];
    if (side === 'enemy') { g.translate(S.w, 0); g.scale(-1, 1); }
    // Coque : bordé, liseré et figure de proue.
    const hull: Poly = [
      [4, 66], [16, 66], [16, 86], [166, 86], [176, 80], [192, 74], [188, 94], [180, 114],
      [170, 132], [158, 146], [144, 152], [40, 152], [24, 148], [14, 134], [9, 110], [6, 86],
    ];
    fill(g, hull, c.hull);
    // Les planches ne se dessinent que sur la coque déjà peinte.
    g.globalCompositeOperation = 'source-atop';
    for (const y of [94, 101, 108, 122, 129, 136, 147]) rect(g, 0, y, S.w, 1, c.plank);
    g.globalCompositeOperation = 'source-over';
    outline(g, hull, c.dark, 2);
    rect(g, 6, 88, 180, 2, c.trim);
    rect(g, 5, 66, 11, 2, c.trim);
    rect(g, 7, 71, 6, 6, '#ffd97a');
    rect(g, 9, 71, 1, 6, c.dark);
    fill(g, [[188, 74], [196, 70], [199, 74], [194, 80], [189, 84]], c.trim);
    rect(g, 195, 73, 1, 1, c.dark);
    rect(g, 40, 152, 105, 3, c.dark);
    // Intérieur en coupe.
    for (const d of [1, 2]) {
      const [x0, w] = SPAN[d];
      const y = S.floors[d];
      rect(g, x0 - 1, y - S.tall - 1, w * 3 + 2, S.tall + 3, c.dark);
      rect(g, x0, y - S.tall, w * 3, S.tall, c.wall[d - 1]);
      for (let i = x0 + 6; i < x0 + w * 3; i += 8) rect(g, i, y - S.tall, 1, S.tall, c.plank);
      rect(g, x0, y - S.tall, w * 3, 2, c.plank);
      for (const i of [1, 2]) {
        rect(g, x0 + w * i - 1, y - S.tall, 2, 9, c.dark);
        rect(g, x0 + w * i - 1, y - 2, 2, 2, c.dark);
      }
    }
    // Pont : plancher et garde-corps.
    rect(g, 16, 86, 152, 2, c.floor[0]);
    for (let x = 20; x < 164; x += 6) rect(g, x, 79, 1, 7, c.plank);
    rect(g, 16, 78, 150, 1, c.trim);
    // Échelles, à travers les trous des ponts.
    for (const d of [0, 1]) {
      const x = 90 - (d ? 3 : 0);
      const top = S.floors[d];
      rect(g, x - 7, top, 16, 3, d ? c.wall[0] : '#2a1a14');
      for (const dx of [-5, 5]) rect(g, x + dx, top - 2, 2, 30, c.dark);
      for (let y = top + 1; y < top + 27; y += 4) rect(g, x - 4, y, 10, 1, c.floor[0]);
    }
  }));
}

function sideSails(g: Ctx, side: Side, torn: boolean, now: number, still: boolean): void {
  const c = COLORS[side];
  const puff = still ? 0 : Math.round(Math.sin(now / 700));
  const X = (x: number) => (side === 'enemy' ? S.w - x : x);
  const dir = side === 'enemy' ? -1 : 1;
  for (const [x, top, half, tall] of [[42, 30, 17, 24], [139, 24, 18, 30], [92, 13, 24, 40]]) {
    const pts: Poly = [
      [X(x - half), top], [X(x + half), top], [X(x + half + (5 + puff) * dir * dir), top + tall / 2],
      [X(x + half - 1), top + tall], [X(x - half - 1), top + tall], [X(x - half + 4), top + tall / 2],
    ];
    fill(g, pts, c.sail);
    for (const f of [0.3, 0.65]) line(g, X(x - half + 4), top + tall * f, X(x + half + 1), top + tall * f, c.fold);
    line(g, X(x - half - 2), top - 1, X(x + half + 2), top - 1, c.dark, 2);
    if (torn) {
      fill(g, [[X(x - 9), top + 8], [X(x + 2), top + 12], [X(x - 4), top + 22]], c.dark);
      fill(g, [[X(x + 6), top + tall], [X(x + 10), top + tall - 12], [X(x + 14), top + tall]], c.dark);
    }
  }
  const skull = paintSkull(c.mark);
  g.drawImage(skull, X(94) - 5, 27);
  const wave = still ? 0 : Math.floor(now / 250) % 2;
  const fx = X(92);
  fill(g, [[fx, 2], [fx + 13 * dir, 3 + wave], [fx + 10 * dir, 5 + wave], [fx + 13 * dir, 8 - wave], [fx, 8]], side === 'enemy' ? '#8f4bab' : '#d8432f');
}
const paintSkull = (color: string) => memo(`crane${color}`, () => paint(ICONS.blesse, { w: color, k: 'transparent' }));

export const sideView: ShipView = {
  w: S.w, h: S.h, overflow: 42, allDecks: true,
  draw(g, game, side, now) {
    const { combat } = game;
    const ship = combat.ships[side];
    g.clearRect(0, 0, S.w, S.h);
    g.drawImage(sideMasts(side), 0, 0);
    sideSails(g, side, ship.rooms.some((r) => r.kind === 'voiles' && r.hp <= 0), now, game.paused);
    g.drawImage(sideHull(side), 0, 0);

    for (const r of ship.rooms) {
      const b = sideBox(r.index, side);
      const floor = b.y + b.h;
      const post = r.kind !== 'echelle';
      const on = combat.manned(ship, r.kind);
      if (post) {
        g.globalAlpha = on || r.kind === 'infirmerie' ? 1 : 0.6;
        // Sur le ciel clair, les icônes du pont passent en bois sombre.
        const img = deckOf(r.index) ? icon(r.kind) : memo(`${r.kind}-sombre`, () => paint(ICONS[r.kind], { a: '#8a4f24', d: '#3a2116' }));
        g.drawImage(img, b.x + b.w - 14, floor - 11);
        g.globalAlpha = 1;
        for (let i = 0; i < r.maxHp; i++) rect(g, b.x + 3 + i * 6, floor, 5, 2, i < r.hp ? '#7fd069' : '#ff4a36');
        if (r.hp <= 0) { g.globalAlpha = 0.4; rect(g, b.x + 1, b.y, b.w - 2, b.h, '#7d1420'); g.globalAlpha = 1; }
      }
      for (let i = 0; i < r.breaches; i++) {
        const x = b.x + 9 + i * 22;
        fill(g, [[x - 5, floor - 9], [x - 1, floor - 13], [x + 4, floor - 10], [x + 5, floor - 4], [x, floor - 1], [x - 4, floor - 3]], '#0f3b52');
        const j = game.paused ? 0 : Math.floor(now / 90) % 3;
        rect(g, x - 1, floor - 7, 3, 7, '#4fc3e8');
        rect(g, x - 3 + j, floor - 3, 5, 2, '#d8f1f8');
      }
    }
    for (const c of ship.crew) {
      if (c.task === 'mort') continue;
      const place = (room: number): Pt => {
        const b = sideBox(room, side);
        return { x: b.x + 8 + c.id * 11, y: b.y + b.h };
      };
      const at = place(c.room);
      const next = c.path[0];
      let left = side === 'enemy';
      if (next !== undefined) {
        const to = place(next);
        if (deckOf(next) !== deckOf(c.room)) {
          // Il rejoint l'échelle, la descend ou la monte, puis s'en écarte.
          const mid = sideBox(4, side).x + 24;
          const t = c.step;
          at.x = t < 0.2 ? at.x + (mid - at.x) * t * 5 : t > 0.8 ? mid + (to.x - mid) * (t - 0.8) * 5 : mid;
          at.y += (to.y - at.y) * Math.min(1, Math.max(0, (t - 0.2) / 0.6));
        } else {
          left = to.x < at.x;
          at.x += (to.x - at.x) * c.step;
        }
      }
      drawSailor(g, game, side, c, at, now, left);
    }
    for (const r of ship.rooms) {
      const b = sideBox(r.index, side);
      const floor = b.y + b.h;
      if (r.fire) {
        for (let i = 0; i < 4; i++) {
          const f = Math.floor(now / 150 + i * 1.3) % 2 ? 'feu' : 'feu2';
          g.drawImage(icon(f), b.x + 1 + i * 11, floor - 10 - (i % 2) * 2);
        }
      }
      if (r.water > 1 && deckOf(r.index) > 0) {
        const top = Math.round(floor - (b.h * r.water) / 100);
        g.globalAlpha = 0.55;
        rect(g, b.x, top, b.w, floor - top, '#1d9fd0');
        g.globalAlpha = 1;
        const drift = game.paused ? 0 : Math.floor(now / 220);
        for (let x = 0; x < b.w; x++) if ((x + drift) % 8 < 5) rect(g, b.x + x, top, 1, 1, '#d8f1f8');
      }
      const job = roomJob(ship, r.index);
      if (job > 0) {
        rect(g, b.x + 3, b.y + 12, b.w - 6, 3, '#1c1420');
        rect(g, b.x + 4, b.y + 13, (b.w - 8) * Math.min(1, job), 1, '#ffd23e');
      }
      const frame: Poly = [[b.x + 1, b.y], [b.x + b.w - 2, b.y], [b.x + b.w - 2, floor - 1], [b.x + 1, floor - 1]];
      if (combat.manned(ship, r.kind)) outline(g, frame, '#ffd23e');
      if (selectable(game, side) && Math.floor(now / 300) % 2) outline(g, frame, '#ffffff');
      if (targeted(game, side, r.index)) reticle(g, b.x + b.w / 2, b.y + 14);
    }
  },
  roomAt(p, side) {
    for (let i = 0; i < 9; i++) {
      const b = sideBox(i, side);
      // Le pont est à l'air libre : on accepte aussi un toucher un peu plus haut.
      const extra = i < 3 ? 12 : 1;
      if (p.x >= b.x && p.x < b.x + b.w && p.y >= b.y - extra && p.y < b.y + b.h + 1) return i;
    }
    return null;
  },
  middle(room, side) {
    const b = sideBox(room, side);
    return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  },
  label(room, side) {
    const b = sideBox(room, side);
    return { x: b.x + b.w / 2, y: b.y + 9 };
  },
};

// ---- Vue isométrique : la coque en volume, coupée à l'étage affiché ----

const I = { w: 218, h: 196, ox: 52, oy: 58, len: 48, beam: 48, bow: 42, wall: 13 };
/** Plus on descend, plus la coupe est basse et la coque visible courte. */
const DROP = [0, 9, 17];
const DEPTH = [30, 21, 13];

const iso = (u: number, v: number, z: number, d: number): [number, number] =>
  [I.ox + u - v, I.oy + (u + v) / 2 + DROP[d] - z];

function isoRoom(room: number, z = 0): Poly {
  const d = deckOf(room);
  const u = col(room) * I.len;
  return [iso(u, 0, z, d), iso(u + I.len, 0, z, d), iso(u + I.len, I.beam, z, d), iso(u, I.beam, z, d)];
}

function isoHull(side: Side, d: number): HTMLCanvasElement {
  return memo(`coque-iso-${side}-${d}`, () => canvas(I.w, I.h, (g) => {
    const c = COLORS[side];
    const L = I.len * 3;
    const B = I.beam;
    const tip = L + I.bow;
    const P = (u: number, v: number, z = 0) => iso(u, v, z, d);
    const low = -DEPTH[d];
    // Étrave en courbe : le bord de proue passe par ce point intermédiaire.
    const cu = L + 26;
    const near = B - 8;
    // Écume le long de la ligne d'eau.
    fill(g, [P(2, B, low - 2), P(L - 3, B, low - 2), P(cu - 2, near + 3, low - 2), P(tip - 9, B / 2, low - 2), P(tip - 12, B / 2, low), P(4, B / 2, low)], '#8fd3dc');
    // Flancs visibles, resserrés vers l'eau.
    fill(g, [P(0, B), P(L, B), P(L - 3, B - 3, low), P(4, B - 3, low)], c.hull);
    fill(g, [P(L, B), P(cu, near), P(cu - 6, near - 3, low), P(L - 3, B - 3, low)], c.hull);
    fill(g, [P(cu, near), P(tip, B / 2, 8), P(tip - 12, B / 2, low), P(cu - 6, near - 3, low)], c.plank);
    for (let z = -5; z > low; z -= 5) {
      const k = z / low;
      line(g, ...P(4 * k, B - 3 * k, z), ...P(L - 3 * k, B - 3 * k, z), c.plank);
      line(g, ...P(L - 3 * k, B - 3 * k, z), ...P(cu - 6 * k, near - 3 * k, z), c.plank);
      line(g, ...P(cu - 6 * k, near - 3 * k, z), ...P(tip - 12 * k, B / 2, z + 8 * (1 - k)), c.dark);
    }
    line(g, ...P(0, B, -2), ...P(L, B, -2), c.trim, 2);
    line(g, ...P(L, B, -2), ...P(cu, near, -2), c.trim, 2);
    line(g, ...P(cu, near, -2), ...P(tip, B / 2, 6), c.trim, 2);
    // Sabords : les canons du pont inférieur dépassent sous le pont principal.
    if (d === 0) {
      for (const u of [18, 44, 70, 96, 122]) {
        fill(g, [P(u, B, -9), P(u + 9, B, -9), P(u + 9, B, -18), P(u, B, -18)], '#1c1420');
        line(g, ...P(u + 4, B, -13), ...P(u + 4, B + 6, -13), '#8a8494', 3);
      }
    }
    // Plancher, étrave et cloisons du fond.
    fill(g, [P(0, 0), P(L, 0), P(L, B), P(0, B)], c.floor[d]);
    fill(g, [P(L, 0), P(cu, 8), P(tip, B / 2, 8), P(cu, near), P(L, B)], d ? c.hull : c.line[0]);
    line(g, ...P(L, 0), ...P(L, B), c.dark);
    for (let v = 6; v < B; v += 6) line(g, ...P(0, v), ...P(L, v), c.line[d]);
    const z = d ? I.wall : 7;
    fill(g, [P(0, 0, z), P(L, 0, z), P(L, 0), P(0, 0)], c.wall[d ? 1 : 0]);
    fill(g, [P(0, 0, z), P(0, 0), P(0, B), P(0, B, z)], c.wall[0]);
    for (let u = 8; u < L; u += 8) line(g, ...P(u, 0, z), ...P(u, 0), c.plank);
    line(g, ...P(0, 0, z), ...P(L, 0, z), c.trim, 2);
    line(g, ...P(0, 0, z), ...P(0, B, z), c.trim, 2);
    fill(g, [P(L, 0, z), P(cu, 8, z), P(cu, 8), P(L, 0)], c.wall[0]);
    fill(g, [P(cu, 8, z), P(tip, B / 2, 13), P(tip, B / 2, 8), P(cu, 8)], c.wall[0]);
    line(g, ...P(L, 0, z), ...P(cu, 8, z), c.trim, 2);
    line(g, ...P(cu, 8, z), ...P(tip, B / 2, 13), c.trim, 2);
    // Cloisons basses entre salles, ouvertes au milieu.
    for (const u of [I.len, I.len * 2]) {
      for (const [a, b] of [[0, 16], [34, B]]) {
        fill(g, [P(u, a, 5), P(u, b, 5), P(u, b), P(u, a)], c.dark);
        line(g, ...P(u, a, 5), ...P(u, b, 5), c.hull, 2);
      }
    }
    line(g, ...P(0, B), ...P(L, B), c.dark);
    line(g, ...P(L, B), ...P(cu, near), c.dark);
    line(g, ...P(cu, near), ...P(tip, B / 2, 8), c.dark);
    // Beaupré, figure de proue et lanterne de poupe.
    if (d === 0) {
      line(g, ...P(tip - 14, B / 2, 6), ...P(tip + 4, B / 2, 24), c.dark, 3);
      const [fx, fy] = P(tip, B / 2, 6);
      fill(g, [[fx - 4, fy - 2], [fx + 4, fy], [fx + 3, fy + 7], [fx - 2, fy + 10]], c.trim);
      const [lx, ly] = P(0, B / 2, z);
      rect(g, lx - 1, ly - 9, 2, 9, c.dark);
      rect(g, lx - 3, ly - 15, 6, 7, c.dark);
      rect(g, lx - 2, ly - 14, 4, 5, '#ffd97a');
    }
    // Trappe de l'échelle.
    const u = I.len + 14;
    if (d < 2) {
      fill(g, [P(u, 8), P(u + 18, 8), P(u + 18, 24), P(u, 24)], '#1c1420');
      for (let i = 2; i < 18; i += 4) line(g, ...P(u + i, 12), ...P(u + i, 20), c.trim);
    }
    if (d > 0) {
      const [x, y] = P(u + 24, 6);
      for (const dx of [0, 7]) rect(g, x + dx, y - 26, 2, 27, c.dark);
      for (let i = 2; i < 26; i += 4) rect(g, x + 1, y - i, 8, 1, c.trim);
    }
  }));
}

function isoMast(g: Ctx, side: Side, d: number, torn: boolean, now: number, still: boolean): void {
  const c = COLORS[side];
  for (const [u, tall, half, drop] of [[I.len - 4, 76, 22, 28], [I.len * 2 + 40, 84, 25, 32]]) {
    const [x, y] = iso(u, I.beam / 2 - 12, 0, d);
    const top = y - (d ? 11 : tall);
    rect(g, x - 2, top, 4, y - top, c.dark);
    rect(g, x - 1, top, 1, y - top, c.plank);
    if (d) continue;
    // Voile carrée en travers du navire, assez haute pour laisser voir le pont.
    const puff = still ? 0 : Math.round(Math.sin(now / 700));
    const t = top + 6;
    const k = half / 2;
    const belly = 6 + puff;
    fill(g, [
      [x + half, t - k], [x - half, t + k], [x - half + belly, t + k + drop / 2 + 3],
      [x - half, t + k + drop], [x + half, t - k + drop], [x + half + belly, t - k + drop / 2 + 3],
    ], c.sail);
    for (const f of [0.35, 0.7]) line(g, x - half + 5, t + k + drop * f + 1, x + half + 5, t - k + drop * f + 1, c.fold);
    line(g, x + half + 2, t - k - 1, x - half - 2, t + k + 1, c.dark, 2);
    if (torn) {
      fill(g, [[x - 8, t + 10], [x + 4, t + 8], [x - 2, t + 24]], c.dark);
      fill(g, [[x + 10, t + 6], [x + 16, t + 4], [x + 13, t + 16]], c.dark);
    } else if (u > 60) {
      g.drawImage(paintSkull(c.mark), x - 2, t + 10);
    }
    if (u > 60) {
      const wave = still ? 0 : Math.floor(now / 250) % 2;
      fill(g, [[x, top - 5], [x + 12, top - 3 + wave], [x + 9, top - 1 + wave], [x + 12, top + 2], [x, top + 1]], side === 'enemy' ? '#8f4bab' : '#d8432f');
    }
  }
}

export const isoView: ShipView = {
  w: I.w, h: I.h, overflow: 54, allDecks: false,
  draw(g, game, side, now) {
    const { combat } = game;
    const ship = combat.ships[side];
    const deck = game.deck[side];
    g.clearRect(0, 0, I.w, I.h);
    g.drawImage(isoHull(side, deck), 0, 0);
    const rooms = ship.rooms.filter((r) => deckOf(r.index) === deck);
    for (const r of rooms) {
      const u = col(r.index) * I.len;
      const post = r.kind !== 'echelle';
      const on = combat.manned(ship, r.kind);
      if (post) {
        const [x, y] = iso(u + 16, 11, 0, deck);
        g.globalAlpha = on || r.kind === 'infirmerie' ? 1 : 0.6;
        g.drawImage(icon(r.kind), x - 5, y - 9);
        g.globalAlpha = 1;
        for (let i = 0; i < r.maxHp; i++) {
          const a = iso(u + 6 + i * 8, I.beam - 3, 0, deck);
          const b = iso(u + 11 + i * 8, I.beam - 3, 0, deck);
          line(g, ...a, ...b, i < r.hp ? '#7fd069' : '#ff4a36', 2);
        }
        if (r.hp <= 0) { g.globalAlpha = 0.45; fill(g, isoRoom(r.index), '#7d1420'); g.globalAlpha = 1; }
      }
      for (let i = 0; i < r.breaches; i++) {
        const [x, y] = iso(u + 36, 10 + i * 26, 0, deck);
        fill(g, [[x - 7, y], [x - 2, y - 4], [x + 5, y - 3], [x + 7, y + 1], [x, y + 4]], '#0f3b52');
        rect(g, x - 2, y - 4 - (Math.floor(now / 120) % 3), 4, 6, '#4fc3e8');
      }
    }
    const spot = (room: number, id: number): Pt => {
      const [x, y] = iso(col(room) * I.len + 11 + id * 12, 38 - id * 9, 0, deck);
      return { x, y };
    };
    const seen: [Crew, Pt, boolean][] = [];
    for (const c of ship.crew) {
      if (c.task === 'mort') continue;
      const next = c.path[0];
      let shown = deckOf(c.room);
      const at = spot(c.room, c.id);
      let left = false;
      if (next !== undefined && c.step > 0) {
        if (deckOf(next) === shown) {
          const to = spot(next, c.id);
          left = to.x < at.x;
          at.x += (to.x - at.x) * c.step;
          at.y += (to.y - at.y) * c.step;
        } else {
          const [x, y] = iso(I.len + 22, 18, 0, deck);
          const near = Math.abs(c.step - 0.5) * 2;
          at.x = x + (at.x - x) * near;
          at.y = y + (at.y - y) * near;
          if (c.step > 0.5) shown = deckOf(next);
        }
      }
      if (shown === deck) seen.push([c, at, left]);
    }
    seen.sort((a, b) => a[1].y - b[1].y);
    for (const [c, at, left] of seen) drawSailor(g, game, side, c, at, now, left);
    for (const r of rooms) {
      const u = col(r.index) * I.len;
      if (r.fire) {
        [[10, 18], [34, 14], [20, 34], [42, 36]].forEach(([a, b], i) => {
          const [x, y] = iso(u + a, b, 0, deck);
          g.drawImage(icon(Math.floor(now / 150 + i * 1.3) % 2 ? 'feu' : 'feu2'), x - 5, y - 9);
        });
      }
      if (r.water > 1) {
        const top = isoRoom(r.index, (r.water / 100) * (I.wall - 2));
        g.globalAlpha = 0.3 + r.water / 250;
        fill(g, top, '#1d9fd0');
        g.globalAlpha = 1;
        outline(g, top, '#bfeaf5');
      }
      const frame = isoRoom(r.index);
      if (combat.manned(ship, r.kind)) outline(g, frame, '#ffd23e');
      if (selectable(game, side) && Math.floor(now / 300) % 2) outline(g, frame, '#ffffff');
      const m = isoView.middle(r.index, side);
      if (targeted(game, side, r.index)) reticle(g, m.x, m.y - 3);
      const job = roomJob(ship, r.index);
      if (job > 0) {
        rect(g, m.x - 16, m.y + 13, 32, 3, '#1c1420');
        rect(g, m.x - 15, m.y + 14, 30 * Math.min(1, job), 1, '#ffd23e');
      }
    }
    const torn = ship.rooms.some((r) => r.kind === 'voiles' && r.hp <= 0);
    isoMast(g, side, deck, torn, now, game.paused);
  },
  roomAt(p, _side, deck) {
    const dx = p.x - I.ox;
    const dy = (p.y - I.oy - DROP[deck]) * 2;
    const u = (dy + dx) / 2;
    const v = (dy - dx) / 2;
    if (v < -8 || v > I.beam || u < 0 || u >= I.len * 3) return null;
    return deck * ROOMS_PER_DECK + Math.floor(u / I.len);
  },
  middle(room) {
    const [x, y] = iso((col(room) + 0.5) * I.len, I.beam / 2, 0, deckOf(room));
    return { x, y };
  },
  label(room) {
    const [x, y] = iso((col(room) + 0.62) * I.len, 0, I.wall, deckOf(room));
    return { x, y };
  },
};
