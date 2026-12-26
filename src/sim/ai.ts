import { Combat, Crew, Side, findPath, isUp } from './combat';
import { LAYOUT, RoomKind, T } from './data';

const THINK_EVERY = 1;
const at = (k: RoomKind) => LAYOUT.indexOf(k);

/** Ordre d'intérêt des cibles, avec leur poids au tirage. */
const TARGETS: [RoomKind, number][] = [
  ['batterie', 3], ['pompe', 2], ['voiles', 2], ['barre', 2], ['atelier', 2], ['infirmerie', 1],
];

/** Capitaine automatique : dirige l'ennemi, et sert aussi à simuler des combats. */
export class Ai {
  private timer = 0;
  private shotsSeen = -1;

  constructor(private combat: Combat, private side: Side) {}

  step(dt: number): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = THINK_EVERY;
    this.assignCrew();
    this.aim();
  }

  private assignCrew(): void {
    const ship = this.combat.ships[this.side];
    const wanted: number[] = [];
    const want = (r: number) => { if (!wanted.includes(r)) wanted.push(r); };

    for (const c of ship.crew) if (c.task === 'a-terre') want(c.room);
    for (const c of ship.crew) if (isUp(c) && c.hp < 35 && ship.rooms[at('infirmerie')].hp > 0) want(at('infirmerie'));
    for (const r of ship.rooms) if (r.fire) want(r.index);
    for (const r of ship.rooms) if (r.breaches && r.water < 90) want(r.index);
    want(at('batterie'));
    const flood = Math.max(...ship.rooms.map((r) => r.water));
    if (flood > 25) want(at('pompe'));
    want(at('barre'));
    want(at('voiles'));

    const free: Crew[] = ship.crew.filter(isUp);
    const wounded = free.find((c) => c.hp < 35);
    for (const room of wanted) {
      if (!free.length) return;
      free.sort((a, b) => this.cost(a, room) - this.cost(b, room));
      let chosen = free[0];
      if (room === at('infirmerie') && wounded && free.includes(wounded)) chosen = wounded;
      free.splice(free.indexOf(chosen), 1);
      const goal = chosen.path.length ? chosen.path[chosen.path.length - 1] : chosen.room;
      if (goal !== room) this.combat.orderMove(this.side, chosen.id, room);
    }
  }

  private cost(c: Crew, room: number): number {
    return findPath(c.room, room).length * (T.walk + T.ladder) / 2;
  }

  private aim(): void {
    const ship = this.combat.ships[this.side];
    const flying = this.combat.shots.filter((s) => s.from === this.side).length;
    // On change de cible après chaque salve.
    if (flying === this.shotsSeen && ship.cannons.every((c) => c.target !== null)) return;
    this.shotsSeen = flying;
    for (let i = 0; i < ship.cannons.length; i++) this.combat.orderTarget(this.side, i, this.pickTarget());
  }

  private pickTarget(): number {
    const total = TARGETS.reduce((n, [, w]) => n + w, 0);
    let roll = this.combat.rng.next() * total;
    for (const [kind, w] of TARGETS) {
      roll -= w;
      if (roll < 0) return at(kind);
    }
    return at('batterie');
  }
}
