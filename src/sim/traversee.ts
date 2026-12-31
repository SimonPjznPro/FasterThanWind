import { Combat } from './combat';
import { CANNONS, PLAYER_SHIP, ShipDef } from './data';
import { CrewDef, JOB_DEFS, Job, RACES, RACE_IDS, RaceId, recruit } from './equipage';
import { Rng } from './rng';

export const FIGHTS = 8;
const REPAIR = { victoire: 12, fuite: 4 };

const ENEMY_NAMES = [
  'La Morue Vengeresse', 'Le Bigorneau Furieux', 'La Veuve Joyeuse', 'Le Cornichon Noir',
  'L’Huître Sournoise', 'Le Vieux Gréement', 'La Raclette Infernale', 'Le Dernier Avertissement',
];

/** Suite de combats avec le même équipage, en attendant la carte. */
export interface Voyage {
  seed: number;
  /** Combats terminés. */
  done: number;
  hull: number;
  crew: CrewDef[];
}

export const newVoyage = (seed: number, races: RaceId[]): Voyage => ({
  seed, done: 0, hull: PLAYER_SHIP.hull, crew: races.map((r) => recruit(r)),
});

/** Les adversaires gagnent en coque et en métier au fil de la traversée. */
export function enemyFor(v: Voyage): ShipDef {
  const rng = new Rng(v.seed + v.done * 7919);
  const crew: CrewDef[] = [];
  for (let i = 0; i < 3; i++) {
    const race = rng.pick(RACE_IDS);
    const names = RACES[race].names.filter((n) => !crew.some((c) => c.name === n) && !v.crew.some((c) => c.name === n));
    const c = recruit(race, rng.pick(names));
    // Chacun a son métier, dans l'ordre des postes de départ : canonnier, puis deux à la manœuvre.
    const job: Job = i === 0 ? 'canonnier' : i === 1 ? 'capitaine' : 'charpentier';
    if (v.done >= 3) c.xp[job] = JOB_DEFS[job].levels[0];
    if (v.done >= 6) {
      c.xp[job] = JOB_DEFS[job].levels[1];
      c.perks[job] = rng.pick(JOB_DEFS[job].perks).id;
    }
    crew.push(c);
  }
  return {
    name: ENEMY_NAMES[v.done % ENEMY_NAMES.length],
    hull: 18 + v.done * 2,
    cannons: [CANNONS.boulets, CANNONS.chaines],
    crew,
  };
}

export const startFight = (v: Voyage): Combat =>
  new Combat(v.seed + v.done * 104729 + 1, { ...PLAYER_SHIP, crew: v.crew }, enemyFor(v), v.hull);

/** Reporte l'issue d'un combat gagné ou fui. Renvoie les morts et leurs remplaçants. */
export function finishFight(v: Voyage, combat: Combat): { lost: string[]; joined: CrewDef[] } {
  const lost: string[] = [];
  const joined: CrewDef[] = [];
  const rng = new Rng(v.seed + v.done * 31 + 17);
  const ship = combat.ships.player;
  v.crew = ship.crew.map((c) => {
    if (c.task !== 'mort') return { name: c.name, race: c.race, xp: { ...c.xp }, perks: { ...c.perks } };
    lost.push(c.name);
    const race = rng.pick(RACE_IDS);
    const used = [...ship.crew, ...joined].map((o) => o.name);
    const r = recruit(race, rng.pick(RACES[race].names.filter((n) => !used.includes(n))));
    joined.push(r);
    return r;
  });
  v.hull = Math.min(ship.maxHull, ship.hull + (combat.result === 'fuite' ? REPAIR.fuite : REPAIR.victoire));
  v.done++;
  return { lost, joined };
}
