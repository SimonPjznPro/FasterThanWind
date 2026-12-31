import { Crew, Ship, Side, deckOf } from '../sim/combat';
import { LAYOUT, ROOMS_PER_DECK, T } from '../sim/data';
import { Game } from './game';
import { ICONS, IconName, paint, pirate } from './pixels';

/** Navire en coupe, dessiné en vrais pixels dans une petite image que la scène agrandit. */

export interface Pt { x: number; y: number }
type Ctx = CanvasRenderingContext2D;
type Poly = [number, number][];

const col = (room: number) => room % ROOMS_PER_DECK;

const COLORS = {
  player: {
    dark: '#3a2116', hull: '#7a4a2a', plank: '#643a20', trim: '#e0a63a', wall: ['#a06a3c', '#80522f'],
    floor: '#c98f55', sail: '#fff0cc', fold: '#e6cf9c', mark: '#1c1420',
  },
  enemy: {
    dark: '#1f1a28', hull: '#4a4152', plank: '#3b3443', trim: '#8f4bab', wall: ['#6b5f70', '#554b5b'],
    floor: '#9a8a94', sail: '#5b5268', fold: '#473f53', mark: '#f3e6d0',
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
const sailor = (side: Side, c: Crew, step: 0 | 1) => memo(`${side}${c.race}${c.id}${step}`, () => pirate(side, c.race, c.id, step));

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
  const img = sailor(side, c, walking && Math.floor(now / 130) % 2 ? 1 : 0);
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
  if (down || c.hp < c.maxHp) {
    rect(g, x - 6, y - 17, 12, 3, '#1c1420');
    const ratio = down ? c.downLeft / T.downTime : c.hp / c.maxHp;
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

// ---- Géométrie ----

const S = { w: 204, h: 155, floors: [86, 114, 142], tall: 26, water: 120 };
/** Début et largeur des salles par étage : la coque se resserre vers le bas. */
const SPAN = [[18, 48], [18, 48], [27, 42]];
export const SHIP = {
  w: S.w,
  h: S.h,
  /** Hauteur de mâture qui peut passer sous la barre du haut si la place manque. */
  overflow: 42,
  water: S.water,
};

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
    rect(g, 16, 86, 152, 2, c.floor);
    for (let x = 20; x < 164; x += 6) rect(g, x, 79, 1, 7, c.plank);
    rect(g, 16, 78, 150, 1, c.trim);
    // Échelles, à travers les trous des ponts.
    for (const d of [0, 1]) {
      const x = 90 - (d ? 3 : 0);
      const top = S.floors[d];
      rect(g, x - 7, top, 16, 3, d ? c.wall[0] : '#2a1a14');
      for (const dx of [-5, 5]) rect(g, x + dx, top - 2, 2, 30, c.dark);
      for (let y = top + 1; y < top + 27; y += 4) rect(g, x - 4, y, 10, 1, c.floor);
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

export function drawShip(g: Ctx, game: Game, side: Side, now: number): void {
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
}

export function roomAt(p: Pt, side: Side): number | null {
  for (let i = 0; i < LAYOUT.length; i++) {
    const b = sideBox(i, side);
    // Le pont est à l'air libre : on accepte aussi un toucher un peu plus haut.
    const extra = deckOf(i) === 0 ? 12 : 1;
    if (p.x >= b.x && p.x < b.x + b.w && p.y >= b.y - extra && p.y < b.y + b.h + 1) return i;
  }
  return null;
}

/** Milieu de la salle, pour viser et pour les textes d'état. */
export function middle(room: number, side: Side): Pt {
  const b = sideBox(room, side);
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

/** Ancrage du nom de la salle : centré, texte au-dessus du point. */
export function labelAt(room: number, side: Side): Pt {
  const b = sideBox(room, side);
  return { x: b.x + b.w / 2, y: b.y + 9 };
}
