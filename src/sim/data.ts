import { CrewDef, recruit } from './equipage';

/** Contenu et valeurs d'équilibrage. Tout se règle ici, sans toucher aux règles. */

export type RoomKind = 'voiles' | 'barre' | 'batterie' | 'infirmerie' | 'pompe' | 'atelier' | 'echelle';

export const ROOM_NAMES: Record<RoomKind, string> = {
  voiles: 'Voiles',
  barre: 'Barre',
  batterie: 'Batterie',
  infirmerie: 'Infirmerie',
  pompe: 'Pompe',
  atelier: 'Atelier',
  echelle: 'Échelle',
};

export const ROOMS_PER_DECK = 3;

/** Trois salles par étage, de la poupe à la proue. L'échelle est au milieu. */
export const LAYOUT: RoomKind[] = [
  'barre', 'echelle', 'voiles',
  'infirmerie', 'echelle', 'batterie',
  'pompe', 'echelle', 'atelier',
];

export interface CannonDef {
  id: string;
  name: string;
  hull: number;
  room: number;
  reload: number;
}

export const CANNONS = {
  boulets: { id: 'boulets', name: 'Boulets', hull: 2, room: 1, reload: 12 },
  chaines: { id: 'chaines', name: 'Chaînes', hull: 1, room: 2, reload: 14 },
} satisfies Record<string, CannonDef>;

export interface ShipDef {
  name: string;
  hull: number;
  cannons: CannonDef[];
  crew: CrewDef[];
}

export const PLAYER_SHIP: ShipDef = {
  name: 'Le Rafiot Fringant',
  hull: 30,
  cannons: [CANNONS.boulets, CANNONS.chaines],
  crew: [recruit('humain'), recruit('humain', 'Mireille'), recruit('humain', 'Barnabé')],
};

export const ENEMY_SHIP: ShipDef = {
  name: 'La Morue Vengeresse',
  hull: 24,
  cannons: [CANNONS.boulets, CANNONS.chaines],
  crew: [recruit('humain', 'Jambe-de-Bois'), recruit('humain', 'Œil-de-Lynx'), recruit('humain', 'Jean-Crochet')],
};

export const T = {
  roomHp: 2,
  /** La batterie est blindée, sinon la viser en boucle suffit à gagner. */
  batteryHp: 3,
  walk: 1.2,
  ladder: 1.6,
  shotFlight: 1.1,
  baseEvasion: 0.1,
  postEvasion: 0.1,
  hitCrew: 25,
  fireChance: 0.3,
  breachChance: 0.4,
  maxBreaches: 2,
  repairTime: 4,
  /** Vitesse de réparation d'une salle abîmée pendant qu'on y travaille. */
  workingRepair: 0.5,
  breachTime: 6,
  fireTime: 4,
  reviveTime: 4,
  reviveHp: 30,
  downTime: 15,
  workshopBonus: 1.5,
  wetSlow: 0.5,
  wetLevel: 50,
  breachFlow: 8,
  pumpFlow: 14,
  /** Part de l'écart d'eau qui passe chaque seconde entre salles voisines. */
  waterSpread: 0.25,
  drownDps: 3,
  fireDps: 2,
  fireRoomEvery: 10,
  fireSpreadEvery: 5,
  fireSpreadChance: 0.12,
  fireBurnout: 30,
  medbayHps: 4,
  /** Soin à distance de chaque marin blessé quand un médecin tient l'infirmerie. */
  doctorHps: 1.2,
  masterReload: 1.2,
  masterEvasion: 0.05,
  masterWork: 1.3,
  masterCare: 1.5,
  doubleChance: 0.25,
  emergencyEvery: 20,
  toughCrew: 0.7,
  /** Eau pompée, en points de salle, qui vaut une réparation pour le charpentier. */
  pumpXp: 60,
  reviveXp: 30,
  floodedHullEvery: 2.5,
  fleeTime: 40,
};
