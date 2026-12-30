import { Ai } from '../sim/ai';
import { Combat, GameEvent, Side } from '../sim/combat';
import { ENEMY_SHIP, LAYOUT, PLAYER_SHIP } from '../sim/data';

export const DT = 1 / 60;

export type ViewName = 'cote' | 'iso' | 'dessus';
export const VIEW_NAMES: Record<ViewName, string> = { cote: 'Côté', iso: 'Iso', dessus: 'Dessus' };

/** État partagé entre la scène et l'interface : le combat, la sélection et les étages affichés. */
export class Game {
  combat!: Combat;
  private ai!: Ai;
  private lag = 0;
  paused = true;
  view: ViewName = 'cote';
  crew: number | null = null;
  cannon: number | null = null;
  deck: Record<Side, number> = { player: 0, enemy: 1 };
  message = '';
  messageUntil = 0;
  listeners: ((e: GameEvent) => void)[] = [];

  constructor() {
    this.reset();
  }

  reset(): void {
    this.combat = new Combat(Date.now() >>> 0, PLAYER_SHIP, ENEMY_SHIP);
    this.ai = new Ai(this.combat, 'enemy');
    this.paused = true;
    this.crew = this.cannon = null;
    this.deck = { player: 0, enemy: 1 };
    this.lag = 0;
    this.say('En pause. Donne tes ordres, puis lance le combat.');
  }

  say(text: string, seconds = 4): void {
    this.message = text;
    this.messageUntil = performance.now() + seconds * 1000;
  }

  update(seconds: number): void {
    if (!this.paused && !this.combat.result) {
      this.lag += Math.min(seconds, 0.25);
      while (this.lag >= DT) {
        this.lag -= DT;
        this.ai.step(DT);
        this.combat.step(DT);
      }
    }
    for (const e of this.combat.drainEvents()) for (const l of this.listeners) l(e);
  }

  togglePause(): void {
    if (this.combat.result) return;
    this.paused = !this.paused;
    this.say(this.paused ? 'En pause. Tu peux donner tes ordres.' : 'Feu à volonté !', 2);
  }

  selectCrew(id: number | null): void {
    this.cannon = null;
    this.crew = this.crew === id ? null : id;
    if (this.crew === null) return;
    const c = this.combat.ships.player.crew[this.crew];
    if (c.task === 'mort' || c.task === 'a-terre') {
      this.crew = null;
      this.say(c.task === 'mort' ? `${c.name} nourrit déjà les poissons.` : `${c.name} est à terre : envoie quelqu'un dans la salle.`);
      return;
    }
    this.say(`${c.name} : touche la salle où l'envoyer.`);
  }

  selectCannon(i: number): void {
    this.crew = null;
    this.cannon = this.cannon === i ? null : i;
    if (this.cannon !== null) this.say('Touche la salle ennemie à viser.');
  }

  tapRoom(side: Side, room: number): void {
    const { combat } = this;
    if (combat.result) return;
    if (side === 'enemy') {
      if (this.cannon === null) {
        this.say('Choisis d’abord un canon, en bas de l’écran.');
        return;
      }
      combat.orderTarget('player', this.cannon, room);
      this.cannon = null;
      this.say('Cible verrouillée. Le canon tirera en boucle.', 2.5);
      return;
    }
    if (this.crew !== null) {
      const c = combat.ships.player.crew[this.crew];
      if (combat.orderMove('player', this.crew, room)) this.say(`${c.name} : « J'y cours ! »`, 2);
      this.crew = null;
      return;
    }
    const inside = combat.ships.player.crew.find((c) => c.room === room && c.task !== 'mort');
    if (inside) this.selectCrew(inside.id);
    else if (LAYOUT[room] !== 'echelle') this.say('Personne ici. Choisis d’abord un marin.');
  }
}
