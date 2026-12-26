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

export const DECK_NAMES = ['Pont principal', 'Pont inférieur', 'Cale'];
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
  crew: string[];
}

export const PLAYER_SHIP: ShipDef = {
  name: 'Le Rafiot Fringant',
  hull: 30,
  cannons: [CANNONS.boulets, CANNONS.chaines],
  crew: ['Gontran', 'Mireille', 'Barnabé'],
};

export const ENEMY_SHIP: ShipDef = {
  name: 'La Morue Vengeresse',
  hull: 24,
  cannons: [CANNONS.boulets, CANNONS.chaines],
  crew: ['Jambe-de-Bois', 'Œil-de-Lynx', 'Jean-Crochet'],
};

export const T = {
  crewHp: 100,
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
  floodedHullEvery: 2.5,
  fleeTime: 40,
};
