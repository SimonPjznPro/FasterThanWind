import Phaser from 'phaser';
import { GameEvent, Side } from '../sim/combat';
import { LAYOUT, ROOM_NAMES } from '../sim/data';
import { Game } from './game';
import { Hud } from './hud';
import { Pt, SHIP, drawShip, labelAt, middle, roomAt } from './navire';

const SIDES = ['player', 'enemy'] as const;
const BATTERY = LAYOUT.indexOf('batterie');
const FONT = '"Jersey 15", "Trebuchet MS", sans-serif';
const SEA = [0x2f97a6, 0x1b7d90, 0x12697a, 0x0e5667];
const SKY = [0x6fb7c4, 0x9ccdc4, 0xd9dcb0, 0xf6cf8f, 0xf4ae72];
const SINK_SECONDS = 2.6;
export const dpr = (): number => Math.min(3, window.devicePixelRatio || 1);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export class BattleScene extends Phaser.Scene {
  private sky!: Phaser.GameObjects.Graphics;
  /** Mer dessinée devant un navire qui coule. */
  private front!: Phaser.GameObjects.Graphics;
  private over!: Phaser.GameObjects.Graphics;
  private pictures!: Record<Side, { texture: Phaser.Textures.CanvasTexture; image: Phaser.GameObjects.Image }>;
  private labels: Record<Side, Phaser.GameObjects.Text[]> = { player: [], enemy: [] };
  private notes: Record<Side, Phaser.GameObjects.Text[]> = { player: [], enemy: [] };
  private at: Record<Side, Pt> = { player: { x: 0, y: 0 }, enemy: { x: 0, y: 0 } };
  private recoil: Record<Side, number> = { player: 0, enemy: 0 };
  /** Pixels d'écran par CSS px, et par pixel de dessin. */
  private px = 1;
  private zoom = 1;
  private sunk = 0;

  constructor(private battle: Game, private hud: Hud) {
    super('combat');
  }

  create(): void {
    this.sky = this.add.graphics();
    this.front = this.add.graphics().setDepth(5);
    this.over = this.add.graphics().setDepth(20);
    const picture = (side: Side) => {
      const texture = this.textures.createCanvas(`navire-${side}`, SHIP.w, SHIP.h)!;
      texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      return { texture, image: this.add.image(0, 0, `navire-${side}`).setDepth(2) };
    };
    this.pictures = { player: picture('player'), enemy: picture('enemy') };
    const text = (depth: number) => this.add.text(0, 0, '', { fontFamily: FONT, align: 'center' }).setDepth(depth);
    for (const side of SIDES) {
      LAYOUT.forEach((kind) => {
        this.labels[side].push(text(10).setText(kind === 'echelle' ? '' : ROOM_NAMES[kind]).setOrigin(0.5, 1));
        this.notes[side].push(text(11).setOrigin(0.5));
      });
    }
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.tap(p.x, p.y));
    this.battle.listeners.push((e) => this.react(e));
  }

  update(now: number, ms: number): void {
    this.battle.update(ms / 1000);
    this.hud.update();
    this.sunk = this.battle.combat.result ? this.sunk + ms / 1000 : 0;
    this.measure();
    this.over.clear();
    this.front.clear();
    this.drawHorizon(now);
    for (const side of SIDES) this.drawPicture(side, now, ms);
    this.drawShots();
  }

  /** Cale les navires sur les cadres de la page, côte à côte ou l'un sous l'autre. */
  private measure(): void {
    const k = dpr();
    this.px = k;
    const frames = SIDES.map((side) => document.querySelector(`#navire-${side}`)!.getBoundingClientRect());
    // Agrandissement entier, identique pour les deux navires : pixels nets et réguliers.
    const fit = Math.min(...frames.map((r) => Math.min(r.width / SHIP.w, r.height / (SHIP.h - SHIP.overflow))));
    this.zoom = Math.max(1, Math.floor(fit * k));
    SIDES.forEach((side, i) => {
      const r = frames[i];
      const spare = r.height * k - SHIP.h * this.zoom;
      this.at[side] = {
        x: Math.round((r.left + r.width / 2) * k - (SHIP.w * this.zoom) / 2),
        // S'il manque de la place, seuls les mâts passent sous la barre du haut.
        y: Math.round(spare > 0 ? r.top * k + spare / 2 : r.bottom * k - SHIP.h * this.zoom),
      };
    });
  }

  private screen(side: Side, p: Pt): Pt {
    return { x: this.at[side].x + p.x * this.zoom, y: this.at[side].y + p.y * this.zoom };
  }

  private spot(side: Side, room: number): Pt {
    return this.screen(side, middle(room, side));
  }

  private tap(x: number, y: number): void {
    for (const side of SIDES) {
      const room = roomAt({ x: (x - this.at[side].x) / this.zoom, y: (y - this.at[side].y) / this.zoom }, side);
      if (room === null) continue;
      this.battle.tapRoom(side, room);
      return;
    }
  }

  /** Navire envoyé par le fond, s'il y en a un. */
  private sinking(side: Side): boolean {
    const { result, ships } = this.battle.combat;
    return result !== null && ships[side].hull <= 0;
  }

  private drawHorizon(now: number): void {
    const { sky: g, px, zoom: p } = this;
    const { width, height } = this.scale;
    const stacked = Math.abs(this.at.player.x - this.at.enemy.x) < 4 * px;
    const mid = stacked ? document.querySelector('#navire-player')!.getBoundingClientRect().top * px : height;
    const bands: [Side, number, number][] = stacked ? [['enemy', 0, mid], ['player', mid, height]] : [['player', 0, height]];
    const t = calm || this.battle.paused ? 0 : now / 1000;
    g.clear();
    for (const [side, top, bottom] of bands) {
      const sea = this.at[side].y + SHIP.water * p;
      SKY.forEach((c, i) => {
        const y = top + ((sea - top) * i) / SKY.length;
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
      this.drawSea(g, sea, bottom, 0, width, t, 1);
      for (const s of stacked ? [side] : SIDES) {
        if (!this.sinking(s)) continue;
        const x = stacked ? 0 : s === 'player' ? 0 : width / 2;
        this.drawSea(this.front, sea, bottom, x, stacked ? width : width / 2, t, Math.min(1, this.sunk * 1.6));
      }
      if (stacked && side === 'player') g.fillStyle(0x1c1420, 1).fillRect(0, mid - 2 * px, width, 3 * px);
    }
  }

  private drawSea(g: Phaser.GameObjects.Graphics, sea: number, bottom: number, x0: number, w: number, t: number, alpha: number): void {
    const p = this.zoom;
    SEA.forEach((c, i) => {
      const y = sea + i * i * 5 * p;
      const next = i + 1 < SEA.length ? Math.min(bottom, sea + (i + 1) ** 2 * 5 * p) : bottom;
      if (y >= bottom) return;
      g.fillStyle(c, alpha).fillRect(x0, y, w, next - y);
      // Crêtes de vagues, décalées d'une couche à l'autre.
      const gap = 24 * p;
      const drift = ((t * (4 + i * 3)) % 24) * p;
      for (let x = -gap; x < this.scale.width + gap; x += gap) {
        const a = Math.max(x0, Math.round((x + drift + i * 7 * p) / p) * p);
        const b = Math.min(x0 + w, Math.round((x + drift + i * 7 * p) / p) * p + 11 * p);
        if (b > a) g.fillRect(a, y - p, b - a, p);
      }
    });
  }

  private drawPicture(side: Side, now: number, ms: number): void {
    const { px, zoom } = this;
    const game = this.battle;
    const { texture, image } = this.pictures[side];
    const still = calm || game.paused;
    drawShip(texture.context, game, side, now);
    texture.refresh();

    const v = this.at[side];
    const swell = still ? 0 : Math.round(Math.sin(now / 900 + (side === 'enemy' ? 2 : 0)));
    this.recoil[side] = Math.max(0, this.recoil[side] - ms / 90);
    v.x += Math.round(this.recoil[side]) * zoom * (side === 'player' ? -1 : 1);
    v.y += swell * zoom;

    // Naufrage : il pique du nez, puis disparaît derrière les vagues.
    const sinks = this.sinking(side);
    const k = sinks ? Math.min(1, this.sunk / SINK_SECONDS) : 0;
    const drop = Math.round(k * k * (SHIP.water + 24)) * zoom;
    const tilt = calm ? 0 : Math.min(1, k * 1.6) * 16 * (side === 'player' ? 1 : -1);
    image.setScale(zoom).setPosition(v.x + (SHIP.w * zoom) / 2, v.y + (SHIP.h * zoom) / 2 + drop).setAngle(tilt);
    if (sinks && k < 1 && Math.random() < 0.25) {
      this.puff(v.x + SHIP.w * zoom * (0.2 + Math.random() * 0.6), v.y + SHIP.water * zoom, 0xd8f1ee, 3);
    }

    for (const r of game.combat.ships[side].rooms) {
      const size = Math.max(13 * px, Math.min(24 * px, 9 * zoom));
      const l = this.screen(side, labelAt(r.index, side));
      this.labels[side][r.index].setVisible(!sinks).setFontSize(size).setColor(r.hp <= 0 ? '#ff9a84' : '#fff6dc').setStroke('#1c1420', Math.min(4 * px, 2 * zoom))
        .setPosition(l.x, l.y);
      const m = this.spot(side, r.index);
      // Le texte s'efface dès qu'un marin est dans la salle : on voit qui répare.
      const busy = game.combat.ships[side].crew.some((c) => c.room === r.index && c.task !== 'mort');
      this.notes[side][r.index].setVisible(!sinks && r.hp <= 0 && !busy).setText('Hors service').setFontSize(size).setColor('#ff9a84')
        .setStroke('#1c1420', Math.min(4 * px, 2 * zoom)).setPosition(m.x, m.y + 6 * zoom);
    }
  }

  private drawShots(): void {
    const { over, px } = this;
    for (const s of this.battle.combat.shots) {
      const from = this.spot(s.from, BATTERY);
      const to = this.spot(s.from === 'player' ? 'enemy' : 'player', s.target);
      const lift = Math.sin(s.t * Math.PI);
      const x = from.x + (to.x - from.x) * s.t;
      const y = from.y + (to.y - from.y) * s.t - lift * 60 * px;
      const r = 6 * px;
      over.fillStyle(0x1c1420, 1).fillCircle(x, y, r);
      over.fillStyle(0xfff6dc, 0.8).fillCircle(x - r * 0.3, y - r * 0.3, r * 0.25);
      if (s.def.id === 'chaines') {
        const a = s.t * 14;
        const bx = x + Math.cos(a) * r * 3;
        const by = y + Math.sin(a) * r * 3;
        over.lineStyle(3 * px, 0xc9c0d0, 1).lineBetween(x, y, bx, by);
        over.fillStyle(0x1c1420, 1).fillCircle(bx, by, r * 0.9);
      }
    }
  }

  // ---- Effets ----

  private react(e: GameEvent): void {
    if (e.type === 'tir') {
      const c = this.spot(e.side, BATTERY);
      this.puff(c.x, c.y, 0xffd97a, 5);
      this.puff(c.x, c.y, 0xe9e2d6, 10);
      if (!calm) this.recoil[e.side] = 3;
    } else if (e.type === 'impact') {
      const at = this.spot(e.side, e.room);
      this.puff(at.x, at.y, 0xf2a03d, 12);
      this.puff(at.x, at.y, 0x7a4a2a, 10);
      this.float(at.x, at.y, 'Touché !', '#ffd23e');
      if (e.side === 'player' && !calm) this.cameras.main.shake(180, 0.006);
    } else if (e.type === 'rate') {
      // Le boulet finit à l'eau, juste devant la coque.
      const at = this.screen(e.side, { x: SHIP.w * (e.side === 'player' ? 0.93 : 0.07), y: SHIP.water });
      this.puff(at.x, at.y, 0xd8f1ee, 14);
      this.float(at.x, at.y - 10 * this.px, 'Plouf !', '#d8f1ee');
    }
  }

  private puff(x: number, y: number, color: number, count: number): void {
    for (let i = 0; i < (calm ? 3 : count); i++) {
      const size = Math.ceil(1 + Math.random() * 3) * this.zoom;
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
