import Phaser from 'phaser';
import { Crew, GameEvent, Room, Ship, Side, deckOf } from '../sim/combat';
import { ROOMS_PER_DECK, ROOM_NAMES, T } from '../sim/data';
import { Game } from './game';
import { Hud } from './hud';
import { ICONS, paint, pirate } from './pixels';
import { SIDE_WATERLINE, ShipView, isoView, sideView } from './vues';

const SIDES = ['player', 'enemy'] as const;
export const FONT = '"Jersey 15", "Trebuchet MS", sans-serif';
export const dpr = (): number => Math.min(3, window.devicePixelRatio || 1);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Box { x: number; y: number; w: number; h: number }

const WOOD: Record<Side, { hull: number; edge: number; floor: number[] }> = {
  player: { hull: 0x7a4a2a, edge: 0x3a2116, floor: [0xc98f55, 0xb27a45, 0x8f6040] },
  enemy: { hull: 0x4a4152, edge: 0x1f1a28, floor: [0x9a8a94, 0x83747f, 0x685c69] },
};

export class BattleScene extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;
  private over!: Phaser.GameObjects.Graphics;
  private sprites: Record<Side, Phaser.GameObjects.Image[]> = { player: [], enemy: [] };
  private icons: Record<Side, Phaser.GameObjects.Image[]> = { player: [], enemy: [] };
  private labels: Record<Side, Phaser.GameObjects.Text[]> = { player: [], enemy: [] };
  private notes: Record<Side, Phaser.GameObjects.Text[]> = { player: [], enemy: [] };
  private flames: Record<Side, Phaser.GameObjects.Image[]> = { player: [], enemy: [] };
  private view: Record<Side, Box> = { player: { x: 0, y: 0, w: 1, h: 1 }, enemy: { x: 0, y: 0, w: 1, h: 1 } };
  private px = 1;
  /** Image basse résolution de chaque navire, pour les vues de côté et isométrique. */
  private pictures!: Record<Side, { texture: Phaser.Textures.CanvasTexture; image: Phaser.GameObjects.Image }[]>;
  private zoom = 1;

  constructor(private game_: Game, private hud: Hud) {
    super('combat');
  }

  create(): void {
    const add = (key: string, cv: HTMLCanvasElement) => {
      this.textures.addCanvas(key, cv)!.setFilter(Phaser.Textures.FilterMode.NEAREST);
    };
    for (const [name, rows] of Object.entries(ICONS)) add(name, paint(rows));
    for (const side of SIDES) for (let i = 0; i < 3; i++) for (const s of [0, 1] as const) add(`${side}${i}${s}`, pirate(side, i, s));

    const picture = (side: Side, v: ShipView, name: string) => {
      const texture = this.textures.createCanvas(`${name}-${side}`, v.w, v.h)!;
      texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      return { texture, image: this.add.image(0, 0, `${name}-${side}`).setOrigin(0).setDepth(2).setVisible(false) };
    };
    const both = (side: Side) => [picture(side, sideView, 'vue-cote'), picture(side, isoView, 'vue-iso')];
    this.pictures = { player: both('player'), enemy: both('enemy') };

    this.g = this.add.graphics();
    this.over = this.add.graphics().setDepth(20);
    for (const side of SIDES) {
      for (let i = 0; i < ROOMS_PER_DECK * 3; i++) {
        this.icons[side].push(this.add.image(0, 0, 'barre').setDepth(2));
        this.labels[side].push(this.add.text(0, 0, '', { fontFamily: FONT }).setDepth(3));
        this.notes[side].push(this.add.text(0, 0, '', { fontFamily: FONT, color: '#ffffff' }).setDepth(12).setOrigin(0.5, 1));
        for (let f = 0; f < 3; f++) this.flames[side].push(this.add.image(0, 0, 'feu').setDepth(9).setOrigin(0.5, 1));
      }
      this.game_.combat.ships[side].crew.forEach((c) => {
        this.sprites[side].push(this.add.image(0, 0, `${side}${c.id}0`).setDepth(10).setOrigin(0.5, 1));
      });
    }
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.tap(p.x, p.y));
    this.game_.listeners.push((e) => this.react(e));
  }

  update(now: number, ms: number): void {
    this.game_.update(ms / 1000);
    this.hud.update();
    this.measure();
    this.hideAll();
    this.g.clear();
    this.over.clear();
    const pixel = this.pixelView();
    if (pixel === sideView) this.drawHorizon(now);
    else this.drawSea(now);
    for (const side of SIDES) {
      if (pixel) this.drawPicture(pixel, side, now);
      else this.drawShip(side, now);
    }
    this.drawShots();
  }

  private pixelView(): ShipView | null {
    return { cote: sideView, iso: isoView, dessus: null }[this.game_.view];
  }

  private hideAll(): void {
    for (const side of SIDES) {
      for (const list of [this.icons, this.labels, this.notes, this.flames, this.sprites]) list[side].forEach((o) => o.setVisible(false));
      this.pictures[side].forEach((p) => p.image.setVisible(false));
    }
  }

  /** Les navires se calent sur les cadres de la page, en paysage comme en portrait. */
  private measure(): void {
    const k = dpr();
    this.px = k;
    const pixel = this.pixelView();
    const frames = SIDES.map((side) => document.querySelector(`#navire-${side} .vue`)!.getBoundingClientRect());
    if (pixel) {
      // Agrandissement entier, identique pour les deux navires : pixels nets et réguliers.
      const fit = Math.min(...frames.map((r) => Math.min(r.width / pixel.w, r.height / (pixel.h - pixel.overflow))));
      this.zoom = Math.max(1, Math.floor(fit * k));
      SIDES.forEach((side, i) => {
        const r = frames[i];
        const w = pixel.w * this.zoom;
        const h = pixel.h * this.zoom;
        const spare = r.height * k - h;
        this.view[side] = {
          x: Math.round((r.left + r.width / 2) * k - w / 2),
          // S'il manque de la place, seuls les mâts passent sous la barre du haut.
          y: Math.round(spare > 0 ? r.top * k + spare / 2 : r.bottom * k - h),
          w, h,
        };
      });
      return;
    }
    for (const side of SIDES) {
      const r = frames[SIDES.indexOf(side)];
      const w = Math.min(r.width, r.height * 2.6, 760);
      const h = Math.min(r.height - 26, w * 0.72);
      this.view[side] = {
        x: (r.left + (r.width - w) / 2) * k,
        y: (r.top + 24 + (r.height - 26 - h) / 2) * k,
        w: w * k,
        h: h * k,
      };
    }
  }

  private roomBox(side: Side, room: number): Box {
    const v = this.view[side];
    const p = this.px;
    const margin = 9 * p;
    const bow = Math.min(v.w * 0.09, 44 * p);
    const w = (v.w - margin - bow) / ROOMS_PER_DECK;
    const gap = 4 * p;
    return {
      x: v.x + margin + (room % ROOMS_PER_DECK) * w,
      y: v.y + margin,
      w: w - gap,
      h: v.h - margin * 2,
    };
  }

  private tap(x: number, y: number): void {
    const pixel = this.pixelView();
    for (const side of SIDES) {
      const d = this.game_.deck[side];
      if (pixel) {
        const v = this.view[side];
        const room = pixel.roomAt({ x: (x - v.x) / this.zoom, y: (y - v.y) / this.zoom }, side, d);
        if (room === null) continue;
        this.game_.tapRoom(side, room);
        return;
      }
      for (let i = 0; i < ROOMS_PER_DECK; i++) {
        const r = d * ROOMS_PER_DECK + i;
        const b = this.roomBox(side, r);
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
          this.game_.tapRoom(side, r);
          return;
        }
      }
    }
  }

  // ---- Dessin ----

  private drawSea(now: number): void {
    const { width, height } = this.scale;
    const p = this.px * 3;
    const t = calm || this.game_.paused ? 0 : now / 1000;
    this.g.fillStyle(0x2f8fa0, 0.55);
    const stepX = 92 * this.px;
    const stepY = 34 * this.px;
    for (let j = 0, y = 0; y < height; y += stepY, j++) {
      for (let x = -stepX; x < width + stepX; x += stepX) {
        const drift = (t * 9 * this.px + (j % 3) * stepX * 0.37) % stepX;
        const wx = Math.round((x - drift + stepX) / p) * p;
        const wy = Math.round((y + Math.sin(t + j * 1.7 + x) * 3 * this.px) / p) * p;
        this.g.fillRect(wx, wy, p * 4, p);
        this.g.fillRect(wx + p * 4, wy + p, p * 3, p);
      }
    }
  }

  /** Vue de côté : ciel de fin de journée et mer, une bande par navire. */
  private drawHorizon(now: number): void {
    const { g, px } = this;
    const { width, height } = this.scale;
    const stacked = Math.abs(this.view.player.x - this.view.enemy.x) < 4 * px;
    const mid = stacked ? document.querySelector('#navire-player')!.getBoundingClientRect().top * px : height;
    const bands: [Side, number, number][] = stacked ? [['enemy', 0, mid], ['player', mid, height]] : [['player', 0, height]];
    const t = calm || this.game_.paused ? 0 : now / 1000;
    const p = this.zoom;
    for (const [side, top, bottom] of bands) {
      const sea = this.view[side].y + SIDE_WATERLINE * p;
      const sky = [0x6fb7c4, 0x9ccdc4, 0xd9dcb0, 0xf6cf8f, 0xf4ae72];
      sky.forEach((c, i) => {
        const y = top + ((sea - top) * i) / sky.length;
        g.fillStyle(c, 1).fillRect(0, y, width, sea - y + 1);
      });
      g.fillStyle(0xfff0c0, 1).fillRect(width / 2 - 9 * p, sea - 26 * p, 18 * p, 26 * p);
      g.fillRect(width / 2 - 13 * p, sea - 22 * p, 26 * p, 22 * p);
      g.fillStyle(0xfff6dc, 0.55);
      for (let i = 0; i < 5; i++) {
        const span = width + 60 * p;
        const x = Math.round(((i * 0.23 * span + t * 3 * p) % span - 50 * p) / p) * p;
        const y = Math.round((top + (sea - top) * (0.25 + (i % 3) * 0.17)) / p) * p;
        g.fillRect(x, y, 34 * p, 3 * p).fillRect(x + 7 * p, y - 3 * p, 18 * p, 3 * p);
      }
      const layers = [0x2f97a6, 0x1b7d90, 0x12697a, 0x0e5667];
      layers.forEach((c, i) => {
        const y = sea + i * i * 5 * p;
        if (y >= bottom) return;
        g.fillStyle(c, 1).fillRect(0, y, width, bottom - y);
        // Crêtes de vagues, décalées d'une couche à l'autre.
        const gap = 24 * p;
        const drift = ((t * (4 + i * 3)) % 24) * p;
        for (let x = -gap; x < width + gap; x += gap) {
          g.fillRect(Math.round((x + drift + i * 7 * p) / p) * p, y - p, 11 * p, p);
        }
      });
      if (stacked && side === 'player') g.fillStyle(0x1c1420, 1).fillRect(0, mid - 2 * px, width, 3 * px);
    }
  }

  private drawPicture(pixel: ShipView, side: Side, now: number): void {
    const { px, zoom } = this;
    const game = this.game_;
    const v = this.view[side];
    const { texture, image } = this.pictures[side][pixel === sideView ? 0 : 1];
    pixel.draw(texture.context, game, side, now);
    texture.refresh();
    const swell = calm || game.paused ? 0 : Math.round(Math.sin(now / 900 + (side === 'enemy' ? 2 : 0)));
    v.y += swell * zoom;
    image.setVisible(true).setPosition(v.x, v.y).setScale(zoom);

    for (const r of game.combat.ships[side].rooms) {
      if (!pixel.allDecks && deckOf(r.index) !== game.deck[side]) continue;
      if (r.kind !== 'echelle') {
        const at = pixel.label(r.index, side);
        // La taille suit le navire, sans devenir illisible sur petit écran.
        const size = Math.max(13 * px, Math.min(20 * px, 9 * zoom));
        this.labels[side][r.index].setVisible(true).setText(ROOM_NAMES[r.kind]).setFontSize(size).setColor('#fff6dc')
          .setStroke('#1c1420', 4 * px).setAlpha(1).setOrigin(0.5, 1).setPosition(v.x + at.x * zoom, v.y + at.y * zoom).setDepth(22);
      }
      const wet = !pixel.allDecks && r.water >= 1 ? `Eau ${Math.round(r.water)} %` : '';
      const text = [r.hp <= 0 ? 'Hors service' : '', wet].filter(Boolean).join('\n');
      if (!text) continue;
      const m = pixel.middle(r.index, side);
      this.notes[side][r.index].setVisible(true).setText(text).setFontSize(Math.max(13 * px, Math.min(18 * px, 8 * zoom)))
        .setColor(r.hp <= 0 ? '#ff9a84' : '#ffffff').setStroke('#1c1420', 4 * px).setAlign('center').setOrigin(0.5)
        .setPosition(v.x + m.x * zoom, v.y + (m.y + 3) * zoom).setDepth(22);
    }
  }

  private drawShip(side: Side, now: number): void {
    const { g, px } = this;
    const ship = this.game_.combat.ships[side];
    const deck = this.game_.deck[side];
    const v = this.view[side];
    const wood = WOOD[side];
    const bow = Math.min(v.w * 0.09, 44 * px);

    const outline = (grow: number) => {
      const pts = [
        [v.x - grow, v.y + v.h * 0.06 - grow], [v.x + 10 * px, v.y - grow],
        [v.x + v.w - bow, v.y - grow], [v.x + v.w - bow * 0.3, v.y + v.h * 0.25],
        [v.x + v.w + grow, v.y + v.h / 2], [v.x + v.w - bow * 0.3, v.y + v.h * 0.75],
        [v.x + v.w - bow, v.y + v.h + grow], [v.x + 10 * px, v.y + v.h + grow],
        [v.x - grow, v.y + v.h * 0.94 + grow],
      ];
      g.fillPoints(pts.map(([x, y]) => new Phaser.Math.Vector2(x, y)), true);
    };
    g.fillStyle(0xd8f1ee, 0.35);
    outline(8 * px);
    g.fillStyle(wood.edge, 1);
    outline(3 * px);
    g.fillStyle(wood.hull, 1);
    outline(0);

    for (let i = 0; i < ROOMS_PER_DECK; i++) this.drawRoom(side, ship, ship.rooms[deck * ROOMS_PER_DECK + i], deck * ROOMS_PER_DECK + i, now);
    ship.crew.forEach((c) => this.drawCrew(side, c, now));
  }

  private drawRoom(side: Side, ship: Ship, r: Room, slot: number, now: number): void {
    const { g, over, px } = this;
    const game = this.game_;
    const b = this.roomBox(side, r.index);
    const wood = WOOD[side];
    const isPost = r.kind !== 'echelle';
    const active = isPost && game.combat.manned(ship, r.kind);

    g.fillStyle(wood.floor[deckOf(r.index)], 1);
    g.fillRect(b.x, b.y, b.w, b.h);
    g.fillStyle(wood.edge, 0.22);
    for (let y = b.y + 14 * px; y < b.y + b.h; y += 14 * px) g.fillRect(b.x, y, b.w, px);

    const small = b.w < 90 * px;
    const label = this.labels[side][slot];
    label.setVisible(true).setText(ROOM_NAMES[r.kind]).setFontSize((small ? 15 : 18) * px).setColor('#1c1420')
      .setStroke('#1c1420', 0).setOrigin(0).setDepth(3)
      .setPosition(b.x + 5 * px, b.y + 3 * px).setAlpha(isPost ? 1 : 0.75);

    const icon = this.icons[side][slot];
    const size = Math.max(1, Math.floor(Math.min(b.w * 0.42, b.h * 0.34) / 10));
    icon.setVisible(true).setTexture(r.kind).setScale(size).setPosition(b.x + b.w / 2, b.y + b.h * 0.4)
      .setAlpha(active || !isPost || (r.kind === 'infirmerie' && r.hp > 0) ? 1 : 0.4);

    // Points de résistance, sous le nom de la salle.
    if (isPost) {
      for (let i = 0; i < r.maxHp; i++) {
        g.fillStyle(0x1c1420, 1);
        g.fillRect(b.x + (5 + i * 13) * px, b.y + 20 * px, 11 * px, 6 * px);
        g.fillStyle(i < r.hp ? 0x7fd069 : 0xd8432f, 1);
        g.fillRect(b.x + (6 + i * 13) * px, b.y + 21 * px, 9 * px, 4 * px);
      }
    }
    if (r.hp <= 0) {
      g.fillStyle(0x7d1420, 0.45);
      g.fillRect(b.x, b.y, b.w, b.h);
    }
    if (r.breaches) {
      for (let i = 0; i < r.breaches; i++) {
        const cx = b.x + b.w * (i ? 0.78 : 0.2);
        const cy = b.y + b.h * 0.56;
        g.fillStyle(0x1c1420, 1).fillCircle(cx, cy, 9 * px);
        g.fillStyle(0x4fc3e8, 1).fillCircle(cx, cy, (5 + Math.sin(now / 130 + i) * 2) * px);
      }
    }
    if (r.water > 0.5) {
      // Couche au-dessus des marins : on voit qu'ils pataugent.
      over.fillStyle(0x1d86b8, 0.12 + (r.water / 100) * 0.55);
      over.fillRect(b.x, b.y, b.w, b.h);
      over.fillStyle(0xbfeaf5, 0.5);
      const y = b.y + b.h * (1 - r.water / 100);
      over.fillRect(b.x, y, b.w, 2 * px);
    }
    const flames = this.flames[side].slice(slot * 3, slot * 3 + 3);
    flames.forEach((f, i) => {
      const flip = Math.floor(now / 160 + i) % 2;
      f.setVisible(r.fire).setTexture(flip ? 'feu' : 'feu2').setScale(Math.max(1, size + (i === 1 ? 0 : -1)))
        .setPosition(b.x + b.w * (0.22 + i * 0.28), b.y + b.h * (i === 1 ? 0.66 : 0.9));
    });

    // État écrit et progression du travail en cours.
    const jobs: [boolean, string, number][] = [
      [r.fire, 'Au feu !', r.fireProgress / T.fireTime],
      [r.breaches > 0, 'Brèche !', r.breachProgress / T.breachTime],
      [r.hp <= 0, 'Hors service', r.repairProgress / T.repairTime],
      [isPost && r.hp < r.maxHp, '', r.repairProgress / T.repairTime],
    ];
    const job = jobs.find(([on]) => on);
    let text = job?.[1] ?? '';
    if (r.water >= 1) text = `${text}\nEau ${Math.round(r.water)} %`.trim();
    this.notes[side][slot].setVisible(true).setColor('#ffffff').setOrigin(0.5, 1).setText(text).setFontSize((small ? 16 : 18) * px).setStroke('#1c1420', 4 * px)
      .setWordWrapWidth(b.w).setAlign('center').setPosition(b.x + b.w / 2, b.y + b.h - 8 * px).setDepth(22);
    if (job && job[2] > 0) this.bar(b.x + 5 * px, b.y + b.h - 7 * px, b.w - 10 * px, job[2], 0xffd23e);

    // Contours : poste tenu, cible verrouillée, ou choix possible.
    const frame = (color: number, thick: number, alpha = 1) => {
      over.lineStyle(thick * px, color, alpha);
      over.strokeRect(b.x + (thick * px) / 2, b.y + (thick * px) / 2, b.w - thick * px, b.h - thick * px);
    };
    if (active) frame(0xffd23e, 2);
    const pulse = calm ? 0.9 : 0.6 + Math.sin(now / 180) * 0.35;
    if (side === 'player' && game.crew !== null) frame(0xfff6dc, 3, pulse);
    if (side === 'enemy') {
      if (game.cannon !== null) frame(0xfff6dc, 3, pulse);
      const aimed = game.combat.ships.player.cannons.some((c) => c.target === r.index);
      if (aimed) {
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h * 0.4;
        const rad = Math.min(b.w, b.h) * 0.27;
        over.lineStyle(3 * px, 0xff4a36, 1).strokeCircle(cx, cy, rad);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          over.lineBetween(cx + dx * rad * 0.7, cy + dy * rad * 0.7, cx + dx * rad * 1.25, cy + dy * rad * 1.25);
        }
      }
    }
  }

  private bar(x: number, y: number, w: number, ratio: number, color: number): void {
    this.over.fillStyle(0x1c1420, 1).fillRect(x, y, w, 5 * this.px);
    this.over.fillStyle(color, 1).fillRect(x + this.px, y + this.px, (w - 2 * this.px) * Math.min(1, Math.max(0, ratio)), 3 * this.px);
  }

  private standing(side: Side, room: number, id: number): { x: number; y: number } {
    const b = this.roomBox(side, room);
    return { x: b.x + b.w * (0.22 + id * 0.28), y: b.y + b.h * 0.8 };
  }

  private drawCrew(side: Side, c: Crew, now: number): void {
    const s = this.sprites[side][c.id];
    const { px } = this;
    const deck = this.game_.deck[side];
    const next = c.path[0];
    let shown = deckOf(c.room);
    let at = this.standing(side, c.room, c.id);
    let alpha = 1;
    if (next !== undefined && c.step > 0) {
      const to = this.standing(side, next, c.id);
      if (deckOf(next) === shown) {
        at = { x: at.x + (to.x - at.x) * c.step, y: at.y };
      } else {
        // Sur l'échelle, il disparaît d'un étage puis apparaît sur l'autre.
        if (c.step > 0.5) shown = deckOf(next);
        const b = this.roomBox(side, c.room);
        at = { x: b.x + b.w / 2, y: b.y + b.h * 0.6 };
        alpha = Math.abs(c.step - 0.5) * 1.6 + 0.2;
      }
    }
    const visible = shown === deck && c.task !== 'mort';
    s.setVisible(visible);
    if (!visible) return;
    const moving = c.task === 'marche' && !this.game_.paused;
    const working = ['feu', 'breche', 'repare', 'releve'].includes(c.task) && !this.game_.paused;
    const frame = moving && Math.floor(now / 130) % 2 ? 1 : 0;
    const box = this.roomBox(side, c.room);
    const scale = Math.max(1, Math.floor(Math.min(box.h * 0.4 / 14, box.w * 0.42 / 12)));
    const bob = working ? Math.floor(now / 150) % 2 * scale : 0;
    s.setTexture(`${side}${c.id}${frame}`).setScale(scale).setAlpha(alpha)
      .setPosition(Math.round(at.x), Math.round(at.y - bob)).setAngle(c.task === 'a-terre' ? 90 : 0);
    if (next !== undefined && next !== c.room) s.setFlipX(next < c.room && deckOf(next) === deckOf(c.room));

    const w = 12 * scale;
    if (c.task === 'a-terre') this.bar(at.x - w / 2, at.y + 3 * px, w, c.downLeft / T.downTime, 0xd8432f);
    else if (c.hp < T.crewHp) this.bar(at.x - w / 2, at.y + 3 * px, w, c.hp / T.crewHp, c.hp < 35 ? 0xd8432f : 0x7fd069);
    if (side === 'player' && this.game_.crew === c.id) {
      const top = at.y - 14 * scale - 5 * px;
      this.over.fillStyle(0xffd23e, 1).fillTriangle(at.x - 7 * px, top - 9 * px, at.x + 7 * px, top - 9 * px, at.x, top);
    }
  }

  private center(side: Side): { x: number; y: number } {
    const v = this.view[side];
    return { x: v.x + v.w / 2, y: v.y + v.h / 2 };
  }

  private spot(side: Side, room: number): { x: number; y: number } {
    const pixel = this.pixelView();
    if (pixel && (pixel.allDecks || deckOf(room) === this.game_.deck[side])) {
      const m = pixel.middle(room, side);
      const v = this.view[side];
      return { x: v.x + m.x * this.zoom, y: v.y + m.y * this.zoom };
    }
    if (deckOf(room) !== this.game_.deck[side]) return this.center(side);
    const b = this.roomBox(side, room);
    return { x: b.x + b.w / 2, y: b.y + b.h * 0.45 };
  }

  private drawShots(): void {
    const { over, px } = this;
    for (const s of this.game_.combat.shots) {
      const from = this.game_.view === 'cote' ? this.spot(s.from, 5) : this.center(s.from);
      const to = this.spot(s.from === 'player' ? 'enemy' : 'player', s.target);
      const x = from.x + (to.x - from.x) * s.t;
      const y = from.y + (to.y - from.y) * s.t;
      const lift = Math.sin(s.t * Math.PI);
      const r = (5 + lift * 6) * px;
      if (this.game_.view !== 'cote') over.fillStyle(0x1c1420, 0.25).fillEllipse(x, y + lift * 18 * px, r * 2, r);
      const top = y - lift * (this.game_.view === 'cote' ? 60 : 14) * px;
      over.fillStyle(0x1c1420, 1).fillCircle(x, top, r);
      over.fillStyle(0xfff6dc, 0.8).fillCircle(x - r * 0.3, top - r * 0.3, r * 0.25);
      if (s.def.id === 'chaines') {
        over.lineStyle(3 * px, 0xc9c0d0, 1).lineBetween(x, top, x + r * 3, top + r * 1.6);
        over.fillStyle(0x1c1420, 1).fillCircle(x + r * 3, top + r * 1.6, r * 0.9);
      }
    }
  }

  // ---- Effets ----

  private react(e: GameEvent): void {
    if (e.type === 'tir') {
      const c = this.game_.view === 'cote' ? this.spot(e.side, 5) : this.center(e.side);
      this.puff(c.x, c.y, 0xe9e2d6, 8);
    } else if (e.type === 'impact') {
      const at = this.spot(e.side, e.room);
      this.puff(at.x, at.y, 0xf2a03d, 12);
      this.puff(at.x, at.y, 0x7a4a2a, 8);
      const seen = this.game_.view === 'cote' || deckOf(e.room) === this.game_.deck[e.side];
      this.float(at.x, at.y, seen ? 'Touché !' : `Touché : étage ${deckOf(e.room) + 1}`, '#ffd23e');
      if (e.side === 'player' && !calm) this.cameras.main.shake(180, 0.006);
    } else if (e.type === 'rate') {
      const v = this.view[e.side];
      const x = v.x + v.w * 0.5;
      const y = v.y + v.h + 4 * this.px;
      this.puff(x, y, 0xd8f1ee, 12);
      this.float(x, y - 10 * this.px, 'Plouf !', '#d8f1ee');
    }
  }

  private puff(x: number, y: number, color: number, count: number): void {
    for (let i = 0; i < (calm ? 3 : count); i++) {
      const size = (4 + Math.random() * 6) * this.px;
      const angle = Math.random() * Math.PI * 2;
      const dist = (15 + Math.random() * 35) * this.px;
      const bit = this.add.rectangle(x, y, size, size, color).setDepth(25);
      this.tweens.add({
        targets: bit, x: x + Math.cos(angle) * dist, y: y + Math.sin(angle) * dist, alpha: 0,
        duration: 400 + Math.random() * 400, ease: 'Quad.easeOut', onComplete: () => bit.destroy(),
      });
    }
  }

  private float(x: number, y: number, text: string, color: string): void {
    const t = this.add.text(x, y, text, { fontFamily: FONT, fontSize: 24 * this.px, color })
      .setStroke('#1c1420', 5 * this.px).setOrigin(0.5).setDepth(30);
    this.tweens.add({ targets: t, y: y - 34 * this.px, alpha: 0, delay: 350, duration: 800, onComplete: () => t.destroy() });
  }
}
