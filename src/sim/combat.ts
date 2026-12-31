import { CannonDef, LAYOUT, ROOMS_PER_DECK, RoomKind, ShipDef, T } from './data';
import { CrewDef, Job, JOB_DEFS, RACES, hasPerk, levelOf } from './equipage';
import { Rng } from './rng';

export type Side = 'player' | 'enemy';
export const other = (s: Side): Side => (s === 'player' ? 'enemy' : 'player');

export type Task = 'marche' | 'releve' | 'feu' | 'breche' | 'repare' | 'poste' | 'repos' | 'a-terre' | 'mort';

export interface Room {
  index: number;
  kind: RoomKind;
  hp: number;
  maxHp: number;
  water: number;
  breaches: number;
  fire: boolean;
  fireAge: number;
  fireProgress: number;
  breachProgress: number;
  repairProgress: number;
}

export interface Crew extends CrewDef {
  id: number;
  hp: number;
  maxHp: number;
  room: number;
  /** Salles restant à traverser ; path[0] est la prochaine. */
  path: number[];
  /** Avancement vers path[0], de 0 à 1. */
  step: number;
  task: Task;
  downLeft: number;
  revive: number;
}

export interface Cannon {
  def: CannonDef;
  charge: number;
  target: number | null;
}

export interface Ship {
  side: Side;
  name: string;
  hull: number;
  maxHull: number;
  rooms: Room[];
  crew: Crew[];
  cannons: Cannon[];
  floodTimer: number;
  /** Attente avant la prochaine manœuvre d'urgence. */
  emergency: number;
}

export interface Shot {
  id: number;
  from: Side;
  def: CannonDef;
  target: number;
  /** Négatif tant que le boulet n'est pas parti (second coup d'un tir double). */
  t: number;
  aim: number;
  precise: boolean;
}

export type GameEvent =
  | { type: 'tir'; side: Side; shot: number }
  | { type: 'impact' | 'rate' | 'breche' | 'feu' | 'feu-eteint' | 'breche-bouchee' | 'hors-service' | 'reparee'; side: Side; room: number }
  | { type: 'a-terre' | 'mort' | 'releve'; side: Side; room: number; name: string }
  | { type: 'niveau'; side: Side; name: string; job: Job; level: 1 | 2 }
  | { type: 'coque-inondee'; side: Side }
  | { type: 'fin'; result: Result };

export type Result = 'victoire' | 'defaite' | 'fuite';

export const deckOf = (room: number): number => Math.floor(room / ROOMS_PER_DECK);
const colOf = (room: number): number => room % ROOMS_PER_DECK;
const LADDER_COL = 1;
const LAST_DECK = deckOf(LAYOUT.length - 1);

export function neighbours(room: number): number[] {
  const out: number[] = [];
  const c = colOf(room);
  if (c > 0) out.push(room - 1);
  if (c < ROOMS_PER_DECK - 1) out.push(room + 1);
  if (c === LADDER_COL) {
    if (deckOf(room) > 0) out.push(room - ROOMS_PER_DECK);
    if (deckOf(room) < LAST_DECK) out.push(room + ROOMS_PER_DECK);
  }
  return out;
}

/** Chemin le plus court, sans la salle de départ. */
export function findPath(from: number, to: number): number[] {
  if (from === to) return [];
  const prev = new Map<number, number>([[from, -1]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const n of neighbours(cur)) {
      if (prev.has(n)) continue;
      prev.set(n, cur);
      if (n === to) {
        const path: number[] = [];
        for (let r = to; r !== from; r = prev.get(r)!) path.unshift(r);
        return path;
      }
      queue.push(n);
    }
  }
  return [];
}

function makeShip(side: Side, def: ShipDef, hull = def.hull): Ship {
  const posts = [
    LAYOUT.indexOf('batterie'),
    LAYOUT.indexOf('barre'),
    LAYOUT.indexOf('voiles'),
  ];
  return {
    side,
    name: def.name,
    hull,
    maxHull: def.hull,
    rooms: LAYOUT.map((kind, index) => ({
      index, kind,
      hp: kind === 'batterie' ? T.batteryHp : T.roomHp,
      maxHp: kind === 'batterie' ? T.batteryHp : T.roomHp,
      water: 0, breaches: 0, fire: false,
      fireAge: 0, fireProgress: 0, breachProgress: 0, repairProgress: 0,
    })),
    crew: def.crew.map((c, id) => ({
      ...c, xp: { ...c.xp }, perks: { ...c.perks },
      id, hp: RACES[c.race].hp, maxHp: RACES[c.race].hp, room: posts[id % posts.length], path: [], step: 0,
      task: 'poste', downLeft: 0, revive: 0,
    })),
    cannons: def.cannons.map((d) => ({ def: d, charge: 0, target: null })),
    floodTimer: 0,
    emergency: 0,
  };
}

export const isUp = (c: Crew): boolean => c.task !== 'mort' && c.task !== 'a-terre';

export class Combat {
  readonly rng: Rng;
  readonly ships: Record<Side, Ship>;
  shots: Shot[] = [];
  time = 0;
  result: Result | null = null;
  fleeing = false;
  flee = 0;
  private events: GameEvent[] = [];
  private nextShot = 1;

  constructor(seed: number, player: ShipDef, enemy: ShipDef, playerHull?: number) {
    this.rng = new Rng(seed);
    this.ships = { player: makeShip('player', player, playerHull), enemy: makeShip('enemy', enemy) };
  }

  /** Renvoie puis vide les événements survenus depuis le dernier appel. */
  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ---- Ordres ----

  orderMove(side: Side, crewId: number, room: number): boolean {
    const c = this.ships[side].crew[crewId];
    if (!c || !isUp(c) || !LAYOUT[room]) return false;
    if (c.path.length && c.step > 0) {
      const next = c.path[0];
      if (room === c.room) {
        // Demi-tour : on repart de la salle visée vers la salle quittée.
        c.room = next;
        c.path = [room];
        c.step = 1 - c.step;
      } else {
        c.path = [next, ...findPath(next, room)];
      }
    } else {
      c.path = findPath(c.room, room);
      c.step = 0;
    }
    c.task = c.path.length ? 'marche' : 'repos';
    return true;
  }

  orderTarget(side: Side, cannon: number, room: number | null): void {
    const c = this.ships[side].cannons[cannon];
    if (c) c.target = room;
  }

  // ---- Lecture ----

  /** Marins qui font tourner une salle : elle doit être en état, et hors de l'eau sauf pour un homme-poisson. */
  posted(ship: Ship, kind: RoomKind): Crew[] {
    const r = ship.rooms[LAYOUT.indexOf(kind)];
    if (r.hp <= 0) return [];
    return ship.crew.filter((c) => c.room === r.index && c.task === 'poste' && (r.water < 100 || RACES[c.race].amphibious));
  }

  manned(ship: Ship, kind: RoomKind): boolean {
    return this.posted(ship, kind).length > 0;
  }

  evasion(ship: Ship): number {
    let total = T.baseEvasion;
    for (const kind of ['barre', 'voiles'] as const) {
      const crew = this.posted(ship, kind);
      if (crew.length) total += T.postEvasion;
      if (crew.some((c) => levelOf(c, 'capitaine'))) total += T.masterEvasion;
    }
    return total;
  }

  private gain(ship: Ship, c: Crew, job: Job, amount: number): void {
    const before = c.xp[job];
    c.xp[job] += amount * RACES[c.race].learn;
    JOB_DEFS[job].levels.forEach((need, i) => {
      if (before < need && c.xp[job] >= need) {
        this.events.push({ type: 'niveau', side: ship.side, name: c.name, job, level: i ? 2 : 1 });
      }
    });
  }

  // ---- Simulation ----

  step(dt: number): void {
    if (this.result) return;
    this.time += dt;
    for (const side of ['player', 'enemy'] as const) {
      const ship = this.ships[side];
      this.stepCrew(ship, dt);
      this.stepFire(ship, dt);
      this.stepWater(ship, dt);
      this.stepCannons(ship, dt);
      ship.emergency -= dt;
    }
    this.stepShots(dt);
    this.stepFlee(dt);
    this.checkEnd();
  }

  private stepCrew(ship: Ship, dt: number): void {
    // Tâches d'abord, pour que « occupé » soit juste pour tout le monde.
    for (const c of ship.crew) if (isUp(c)) c.task = this.chooseTask(ship, c);
    const workshop = this.manned(ship, 'atelier') ? T.workshopBonus : 1;
    const doctors = this.posted(ship, 'infirmerie');
    for (const d of doctors) this.stepDoctor(ship, d, dt);
    const remote = doctors.some((d) => hasPerk(d, 'distance'));

    for (const c of ship.crew) {
      if (c.task === 'mort') continue;
      const room = ship.rooms[c.room];
      if (c.task === 'a-terre') {
        // Le compte à rebours s'arrête tant qu'un allié s'occupe du blessé.
        const helped = ship.crew.some((o) => o.task === 'releve' && o.room === c.room);
        if (!helped && !remote) c.downLeft -= dt;
        if (c.downLeft <= 0) {
          c.task = 'mort';
          this.events.push({ type: 'mort', side: ship.side, room: c.room, name: c.name });
        }
        continue;
      }
      const race = RACES[c.race];
      const speed = room.water >= T.wetLevel && !race.amphibious ? T.wetSlow : 1;
      const moved = dt * speed * race.walk;
      const work = dt * speed * race.work * (levelOf(c, 'charpentier') ? T.masterWork : 1);
      switch (c.task) {
        case 'marche': {
          const ladder = deckOf(c.path[0]) !== deckOf(c.room);
          c.step += moved / (ladder ? T.ladder : T.walk);
          if (c.step >= 1) {
            c.room = c.path.shift()!;
            c.step = 0;
          }
          break;
        }
        case 'releve': {
          const down = ship.crew.find((o) => o.room === c.room && o.task === 'a-terre');
          if (!down) break;
          this.revive(ship, c, down, dt * speed);
          break;
        }
        case 'feu':
          room.fireProgress += work * workshop;
          if (room.fire && room.fireProgress >= T.fireTime) {
            this.extinguish(ship, room);
            this.gain(ship, c, 'charpentier', 1);
          }
          break;
        case 'breche':
          room.breachProgress += work * workshop;
          if (room.breaches > 0 && room.breachProgress >= T.breachTime) {
            room.breaches--;
            room.breachProgress = 0;
            this.gain(ship, c, 'charpentier', 1);
            this.events.push({ type: 'breche-bouchee', side: ship.side, room: room.index });
          }
          break;
        case 'poste':
        case 'repare':
          if (room.hp >= room.maxHp) break;
          room.repairProgress += work * workshop * (c.task === 'poste' ? T.workingRepair : 1);
          if (room.repairProgress >= T.repairTime) {
            room.hp = hasPerk(c, 'express') ? room.maxHp : room.hp + 1;
            room.repairProgress = 0;
            this.gain(ship, c, 'charpentier', 1);
            this.events.push({ type: 'reparee', side: ship.side, room: room.index });
          }
          break;
      }
      // Dégâts et soins subis dans la salle.
      const here = ship.rooms[c.room];
      if (here.kind === 'infirmerie' && here.hp > 0 && c.task !== 'marche') {
        c.hp = Math.min(c.maxHp, c.hp + T.medbayHps * dt);
      }
      if (here.fire) this.hurt(ship, c, T.fireDps * race.burn * dt);
      if (here.water >= 100 && !race.amphibious) this.hurt(ship, c, T.drownDps * dt);
    }
  }

  /** Un médecin à son poste soigne tout l'équipage, même loin de l'infirmerie. */
  private stepDoctor(ship: Ship, doctor: Crew, dt: number): void {
    const care = RACES[doctor.race].care * (levelOf(doctor, 'medecin') ? T.masterCare : 1);
    for (const c of ship.crew) {
      if (c === doctor) continue;
      if (c.task === 'a-terre' && hasPerk(doctor, 'distance')) {
        this.revive(ship, doctor, c, dt);
      } else if (isUp(c) && c.hp < c.maxHp) {
        const healed = Math.min(c.maxHp - c.hp, T.doctorHps * care * dt);
        c.hp += healed;
        this.gain(ship, doctor, 'medecin', healed);
      }
    }
  }

  private revive(ship: Ship, by: Crew, down: Crew, dt: number): void {
    down.revive += dt * RACES[by.race].care * (levelOf(by, 'medecin') ? T.masterCare : 1);
    if (down.revive < T.reviveTime) return;
    down.hp = T.reviveHp;
    down.task = 'repos';
    down.path = [];
    down.step = 0;
    this.gain(ship, by, 'medecin', T.reviveXp);
    this.events.push({ type: 'releve', side: ship.side, room: down.room, name: down.name });
  }

  private chooseTask(ship: Ship, c: Crew): Task {
    if (c.path.length) return 'marche';
    const r = ship.rooms[c.room];
    if (ship.crew.some((o) => o.room === c.room && o.task === 'a-terre')) return 'releve';
    if (r.fire) return 'feu';
    if (r.breaches > 0) return 'breche';
    if (r.kind === 'echelle') return 'repos';
    // Abîmée, la salle marche encore : on la répare en travaillant. Hors service, on arrête tout.
    if (r.hp <= 0) return 'repare';
    return 'poste';
  }

  private hurt(ship: Ship, c: Crew, amount: number): void {
    if (!isUp(c)) return;
    c.hp -= amount * (ship.crew.some((o) => isUp(o) && hasPerk(o, 'resistant')) ? T.toughCrew : 1);
    if (c.hp > 0) return;
    c.hp = 0;
    c.task = 'a-terre';
    c.path = [];
    c.step = 0;
    c.downLeft = T.downTime;
    c.revive = 0;
    this.events.push({ type: 'a-terre', side: ship.side, room: c.room, name: c.name });
  }

  private ignite(ship: Ship, room: Room): void {
    if (room.fire || room.water >= T.wetLevel) return;
    room.fire = true;
    room.fireAge = 0;
    room.fireProgress = 0;
    this.events.push({ type: 'feu', side: ship.side, room: room.index });
  }

  private extinguish(ship: Ship, room: Room): void {
    room.fire = false;
    room.fireProgress = 0;
    this.events.push({ type: 'feu-eteint', side: ship.side, room: room.index });
  }

  private damageRoom(ship: Ship, room: Room, amount: number): void {
    if (room.kind === 'echelle' || room.hp <= 0 || amount <= 0) return;
    room.hp = Math.max(0, room.hp - amount);
    if (room.hp === 0) this.events.push({ type: 'hors-service', side: ship.side, room: room.index });
  }

  private stepFire(ship: Ship, dt: number): void {
    for (const r of ship.rooms) {
      if (!r.fire) continue;
      const before = r.fireAge;
      r.fireAge += dt;
      const crossed = (every: number) => Math.floor(before / every) !== Math.floor(r.fireAge / every);
      if (r.water >= T.wetLevel || r.fireAge >= T.fireBurnout) {
        this.extinguish(ship, r);
        continue;
      }
      if (crossed(T.fireRoomEvery)) {
        this.damageRoom(ship, r, 1);
        ship.hull = Math.max(0, ship.hull - 1);
      }
      if (crossed(T.fireSpreadEvery)) {
        for (const n of neighbours(r.index)) {
          // Le feu monte volontiers, et descend mal.
          const dir = deckOf(n) - deckOf(r.index);
          const p = T.fireSpreadChance * (dir < 0 ? 2 : dir > 0 ? 0.5 : 1);
          if (this.rng.chance(p)) this.ignite(ship, ship.rooms[n]);
        }
      }
    }
  }

  private stepWater(ship: Ship, dt: number): void {
    const { rooms } = ship;
    // L'eau entre par les brèches.
    for (const r of rooms) if (r.breaches) r.water += r.breaches * T.breachFlow * dt;

    // Elle s'étale entre voisines d'un même étage.
    const flow = rooms.map(() => 0);
    for (const r of rooms) {
      if (colOf(r.index) === ROOMS_PER_DECK - 1) continue;
      const n = rooms[r.index + 1];
      const moved = (r.water - n.water) * T.waterSpread * dt;
      flow[r.index] -= moved;
      flow[n.index] += moved;
    }
    rooms.forEach((r, i) => { r.water += flow[i]; });

    // Elle descend tant qu'il y a de la place dessous. Du bas vers le haut.
    for (let i = rooms.length - 1; i >= ROOMS_PER_DECK; i--) {
      const below = rooms[i];
      const above = rooms[i - ROOMS_PER_DECK];
      if (below.water > 100) {
        above.water += below.water - 100;
        below.water = 100;
      } else {
        const fall = Math.min(above.water, 100 - below.water, T.breachFlow * 3 * dt);
        above.water -= fall;
        below.water += fall;
      }
    }

    // La pompe vide d'abord les étages du bas.
    const pumpers = this.posted(ship, 'pompe');
    if (pumpers.length) {
      const flow = T.pumpFlow * dt * (pumpers.some((c) => levelOf(c, 'charpentier')) ? T.masterWork : 1);
      let left = flow;
      for (let d = LAST_DECK; d >= 0 && left > 0; d--) {
        const wet = rooms.filter((r) => deckOf(r.index) === d && r.water > 0);
        const share = left / Math.max(1, wet.length);
        for (const r of wet) {
          const out = Math.min(r.water, share);
          r.water -= out;
          left -= out;
        }
      }
      for (const c of pumpers) this.gain(ship, c, 'charpentier', (flow - left) / T.pumpXp);
    }
    for (const r of rooms) r.water = Math.min(100, Math.max(0, r.water));

    if (rooms.every((r) => deckOf(r.index) !== LAST_DECK || r.water >= 97)) {
      ship.floodTimer += dt;
      if (ship.floodTimer >= T.floodedHullEvery) {
        ship.floodTimer -= T.floodedHullEvery;
        ship.hull = Math.max(0, ship.hull - 1);
        this.events.push({ type: 'coque-inondee', side: ship.side });
      }
    } else {
      ship.floodTimer = 0;
    }
  }

  private stepCannons(ship: Ship, dt: number): void {
    const gunners = this.posted(ship, 'batterie');
    if (!gunners.length) return;
    const reload = gunners.some((g) => levelOf(g, 'canonnier')) ? T.masterReload : 1;
    const aim = Math.max(...gunners.map((g) => RACES[g.race].aim));
    const precise = gunners.some((g) => hasPerk(g, 'precis'));
    for (const c of ship.cannons) {
      c.charge = Math.min(1, c.charge + (dt * reload) / c.def.reload);
      if (c.charge < 1 || c.target === null) continue;
      c.charge = 0;
      const balls = gunners.some((g) => hasPerk(g, 'double')) && this.rng.chance(T.doubleChance) ? 2 : 1;
      for (let i = 0; i < balls; i++) {
        const id = this.nextShot++;
        this.shots.push({ id, from: ship.side, def: c.def, target: c.target, t: -0.25 * i, aim, precise });
        this.events.push({ type: 'tir', side: ship.side, shot: id });
      }
      for (const g of gunners) this.gain(ship, g, 'canonnier', 1);
    }
  }

  private stepShots(dt: number): void {
    for (const s of this.shots) {
      s.t += dt / T.shotFlight;
      if (s.t >= 1) this.land(s);
    }
    this.shots = this.shots.filter((s) => s.t < 1);
  }

  private land(s: Shot): void {
    const ship = this.ships[other(s.from)];
    const room = ship.rooms[s.target];
    const helm = this.posted(ship, 'barre');
    const trick = ship.emergency <= 0 && helm.some((c) => hasPerk(c, 'urgence'));
    if (trick) ship.emergency = T.emergencyEvery;
    if (trick || this.rng.chance(this.evasion(ship) * (s.precise ? 0.5 : 1) - s.aim)) {
      for (const c of [...helm, ...this.posted(ship, 'voiles')]) this.gain(ship, c, 'capitaine', 1);
      this.events.push({ type: 'rate', side: ship.side, room: room.index });
      return;
    }
    this.hit(ship, room, s.def);
  }

  /** Applique un impact certain. Public pour les tests. */
  hit(ship: Ship, room: Room, def: CannonDef): void {
    ship.hull = Math.max(0, ship.hull - def.hull);
    this.events.push({ type: 'impact', side: ship.side, room: room.index });
    const braced = ship.crew.some((c) => c.room === room.index && isUp(c) && c.task !== 'marche' && hasPerk(c, 'renfort'));
    this.damageRoom(ship, room, def.room - (braced ? 1 : 0));
    for (const c of ship.crew) if (c.room === room.index) this.hurt(ship, c, T.hitCrew);
    if (this.rng.chance(T.fireChance)) this.ignite(ship, room);
    if (!braced && deckOf(room.index) > 0 && room.breaches < T.maxBreaches && this.rng.chance(T.breachChance)) {
      room.breaches++;
      this.events.push({ type: 'breche', side: ship.side, room: room.index });
    }
  }

  private stepFlee(dt: number): void {
    const ship = this.ships.player;
    const helm = this.posted(ship, 'barre');
    if (this.fleeing && helm.length && this.manned(ship, 'voiles')) {
      const speed = helm.some((c) => hasPerk(c, 'fuite')) ? 2 : 1;
      this.flee = Math.min(1, this.flee + (dt * speed) / T.fleeTime);
    }
  }

  private checkEnd(): void {
    const lost = (s: Ship) => s.hull <= 0 || s.crew.every((c) => c.task === 'mort');
    if (lost(this.ships.player)) this.result = 'defaite';
    else if (lost(this.ships.enemy)) this.result = 'victoire';
    else if (this.flee >= 1) this.result = 'fuite';
    if (this.result) this.events.push({ type: 'fin', result: this.result });
  }
}
