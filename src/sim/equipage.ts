/** Races et métiers : tout ce qui distingue un marin d'un autre. */

export type RaceId = 'humain' | 'nain' | 'elfe' | 'orc' | 'poisson';
export type Job = 'canonnier' | 'capitaine' | 'charpentier' | 'medecin';
export const JOBS: Job[] = ['canonnier', 'capitaine', 'charpentier', 'medecin'];

export interface Race {
  name: string;
  strength: string;
  weakness: string;
  hp: number;
  /** Vitesse d'apprentissage, de marche, de réparation et de soin. */
  learn: number;
  walk: number;
  work: number;
  care: number;
  /** Points d'esquive retirés à la cible quand il tient la batterie. */
  aim: number;
  /** Multiplicateur des brûlures. */
  burn: number;
  /** Ni noyade, ni ralentissement dans l'eau. */
  amphibious: boolean;
  names: string[];
}

const BASE = { hp: 100, learn: 1, walk: 1, work: 1, care: 1, aim: 0, burn: 1, amphibious: false };

export const RACES: Record<RaceId, Race> = {
  humain: {
    ...BASE, name: 'Humain', learn: 1.5,
    strength: 'Apprend 50 % plus vite', weakness: 'Aucune, il en est très fier',
    names: ['Gontran', 'Mireille', 'Barnabé', 'Ginette', 'Anselme'],
  },
  nain: {
    ...BASE, name: 'Nain', walk: 0.7, work: 1.5, burn: 0.4,
    strength: 'Répare 50 % plus vite, craint peu le feu', weakness: 'Marche lentement, petites jambes',
    names: ['Brocapouf', 'Hildegrosse', 'Tonnelin', 'Barbozinc'],
  },
  elfe: {
    ...BASE, name: 'Elfe', hp: 75, aim: 0.1,
    strength: 'Vise mieux : 10 % d’esquive en moins en face', weakness: 'Fragile, 75 PV',
    names: ['Sylvanille', 'Faribol', 'Églantin', 'Oriflemme'],
  },
  orc: {
    ...BASE, name: 'Orc', hp: 140, work: 0.75, care: 0.6,
    strength: 'Très résistant, 140 PV', weakness: 'Répare et soigne mal',
    names: ['Groumpf', 'Bouldogue', 'Urzula', 'Crakoto'],
  },
  poisson: {
    ...BASE, name: 'Homme-poisson', burn: 2, amphibious: true,
    strength: 'Travaille sous l’eau sans se noyer', weakness: 'Brûle deux fois plus vite',
    names: ['Gobulus', 'Merlinda', 'Turbotin', 'Sardanapale'],
  },
};
export const RACE_IDS = Object.keys(RACES) as RaceId[];

export type PerkId = 'double' | 'precis' | 'urgence' | 'fuite' | 'express' | 'renfort' | 'distance' | 'resistant';

export interface JobDef {
  name: string;
  how: string;
  /** Expérience pour être confirmé, puis pour devenir maître. */
  levels: [number, number];
  confirmed: string;
  perks: { id: PerkId; name: string; text: string }[];
}

export const JOB_DEFS: Record<Job, JobDef> = {
  canonnier: {
    name: 'Canonnier', how: 'en tirant', levels: [25, 80],
    confirmed: 'Recharge 20 % plus vite',
    perks: [
      { id: 'double', name: 'Tir double', text: 'Une chance sur quatre de tirer un second boulet.' },
      { id: 'precis', name: 'Tir précis', text: 'L’esquive ennemie est divisée par deux.' },
    ],
  },
  capitaine: {
    name: 'Capitaine', how: 'en esquivant, à la barre ou aux voiles', levels: [5, 14],
    confirmed: 'Son poste donne 5 % d’esquive en plus',
    perks: [
      { id: 'urgence', name: 'Manœuvre d’urgence', text: 'À la barre, esquive assurée une fois toutes les 20 secondes.' },
      { id: 'fuite', name: 'Fuite rapide', text: 'À la barre, le navire fuit deux fois plus vite.' },
    ],
  },
  charpentier: {
    name: 'Charpentier', how: 'en réparant et en pompant', levels: [10, 30],
    confirmed: 'Répare et pompe 30 % plus vite',
    perks: [
      { id: 'express', name: 'Réparation express', text: 'Remet une salle entièrement à neuf d’un coup.' },
      { id: 'renfort', name: 'Renforcement', text: 'Sa salle subit moins de dégâts et ne prend plus de brèche.' },
    ],
  },
  medecin: {
    name: 'Médecin', how: 'en soignant les autres', levels: [120, 400],
    confirmed: 'Soigne et relève 50 % plus vite',
    perks: [
      { id: 'distance', name: 'Relève à distance', text: 'Depuis l’infirmerie, relève les marins à terre partout à bord.' },
      { id: 'resistant', name: 'Équipage endurci', text: 'Tout l’équipage subit 30 % de dégâts en moins.' },
    ],
  },
};

/** Ce qu'un marin garde d'un combat à l'autre. */
export interface CrewDef {
  name: string;
  race: RaceId;
  xp: Record<Job, number>;
  perks: Partial<Record<Job, PerkId>>;
}

export const newXp = (): Record<Job, number> => ({ canonnier: 0, capitaine: 0, charpentier: 0, medecin: 0 });

export function recruit(race: RaceId, name = RACES[race].names[0]): CrewDef {
  return { name, race, xp: newXp(), perks: {} };
}

/** 0 novice, 1 confirmé, 2 maître. On n'est maître qu'après avoir choisi sa spécialité. */
export function levelOf(c: CrewDef, job: Job): 0 | 1 | 2 {
  const [confirmed, master] = JOB_DEFS[job].levels;
  if (c.xp[job] >= master && c.perks[job]) return 2;
  return c.xp[job] >= confirmed ? 1 : 0;
}

/** Métiers dont le marin a atteint la maîtrise sans avoir encore choisi. */
export const pendingChoices = (c: CrewDef): Job[] =>
  JOBS.filter((j) => c.xp[j] >= JOB_DEFS[j].levels[1] && !c.perks[j]);

export const hasPerk = (c: CrewDef, perk: PerkId): boolean => Object.values(c.perks).includes(perk);

/** Son meilleur métier, ou null s'il est novice partout. */
export function bestJob(c: CrewDef): Job | null {
  let best: Job | null = null;
  for (const j of JOBS) {
    const l = levelOf(c, j);
    if (l && (!best || l > levelOf(c, best))) best = j;
  }
  return best;
}
