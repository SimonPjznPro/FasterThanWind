import { describe, expect, it } from 'vitest';
import { Ai } from '../src/sim/ai';
import { Combat, findPath } from '../src/sim/combat';
import { CANNONS, ENEMY_SHIP, LAYOUT, PLAYER_SHIP, T } from '../src/sim/data';

const DT = 0.05;
const at = (k: (typeof LAYOUT)[number]) => LAYOUT.indexOf(k);
const make = (seed = 1) => new Combat(seed, PLAYER_SHIP, ENEMY_SHIP);
const run = (c: Combat, seconds: number) => { for (let t = 0; t < seconds; t += DT) c.step(DT); };

describe('déplacements', () => {
  it('passe par les échelles pour changer d’étage', () => {
    expect(findPath(at('barre'), at('batterie'))).toEqual([1, 4, 5]);
  });
  it('un marin rejoint son poste et y reste', () => {
    const c = make();
    c.orderMove('player', 1, at('pompe'));
    run(c, 10);
    expect(c.ships.player.crew[1]).toMatchObject({ room: at('pompe'), task: 'poste' });
  });
  it('un demi-tour en chemin ramène à la salle de départ', () => {
    const c = make();
    c.orderMove('player', 1, at('voiles'));
    run(c, 0.5);
    c.orderMove('player', 1, at('barre'));
    run(c, 1);
    expect(c.ships.player.crew[1]).toMatchObject({ room: at('barre'), task: 'poste' });
  });
});

describe('postes', () => {
  it('les canons ne rechargent que si la batterie est tenue', () => {
    const c = make();
    c.orderMove('player', 0, at('infirmerie'));
    run(c, 5);
    const before = c.ships.player.cannons[0].charge;
    run(c, 5);
    expect(c.ships.player.cannons[0].charge).toBe(before);
  });
  it('une salle abîmée fonctionne encore et se répare lentement', () => {
    const c = make();
    c.ships.player.rooms[at('batterie')].hp = 1;
    run(c, 1);
    expect(c.manned(c.ships.player, 'batterie')).toBe(true);
    run(c, T.repairTime / T.workingRepair);
    expect(c.ships.player.rooms[at('batterie')].hp).toBe(2);
  });
  it('une salle hors service oblige à réparer avant de reprendre le poste', () => {
    const c = make();
    c.ships.player.rooms[at('batterie')].hp = 0;
    run(c, 1);
    expect(c.manned(c.ships.player, 'batterie')).toBe(false);
    run(c, T.repairTime);
    expect(c.manned(c.ships.player, 'batterie')).toBe(true);
  });
  it('barre et voiles augmentent l’esquive', () => {
    const c = make();
    expect(c.evasion(c.ships.player)).toBeCloseTo(0.3);
    c.orderMove('player', 2, at('pompe'));
    expect(c.evasion(c.ships.player)).toBeCloseTo(0.2);
  });
});

describe('dangers', () => {
  it('l’eau du pont inférieur descend dans la cale', () => {
    const c = make();
    c.ships.player.rooms[at('infirmerie')].breaches = 1;
    run(c, 20);
    const r = c.ships.player.rooms;
    expect(r[at('infirmerie')].water).toBeLessThan(1);
    expect(r[at('pompe')].water).toBeGreaterThan(10);
  });
  it('la cale pleine déborde vers le haut et ronge la coque', () => {
    const c = make();
    c.ships.player.rooms[at('atelier')].breaches = 2;
    run(c, 60);
    expect(c.ships.player.rooms[at('batterie')].water).toBeGreaterThan(0);
    expect(c.ships.player.hull).toBeLessThan(30);
  });
  it('la pompe tient tête à une brèche, pas à deux', () => {
    const level = (breaches: number) => {
      const c = make();
      c.orderMove('player', 1, at('pompe'));
      run(c, 6);
      c.ships.player.rooms[at('atelier')].breaches = breaches;
      run(c, 30);
      return c.ships.player.rooms.reduce((n, r) => n + r.water, 0);
    };
    expect(level(1)).toBeLessThan(15);
    expect(level(2)).toBeGreaterThan(40);
  });
  it('l’eau éteint le feu', () => {
    const c = make();
    const r = c.ships.player.rooms[at('atelier')];
    r.fire = true;
    r.water = 100;
    run(c, 0.1);
    expect(r.fire).toBe(false);
  });
  it('un marin à terre est relevé par un allié, sinon il meurt', () => {
    const c = make();
    const [gunner] = c.ships.player.crew;
    const fell = () => {
      gunner.hp = 1;
      c.hit(c.ships.player, c.ships.player.rooms[gunner.room], CANNONS.chaines);
      expect(gunner.task).toBe('a-terre');
    };
    fell();
    c.orderMove('player', 1, gunner.room);
    run(c, 12);
    expect(gunner.hp).toBeGreaterThan(0);
    c.orderMove('player', 1, at('barre'));
    run(c, 6);
    fell();
    run(c, T.downTime + 1);
    expect(gunner.task).toBe('mort');
  });
});

describe('fin de combat', () => {
  it('la fuite exige barre et voiles', () => {
    const c = make();
    c.fleeing = true;
    run(c, T.fleeTime + 1);
    expect(c.result).toBe('fuite');
  });
  it('même graine, même combat', () => {
    const play = () => {
      const c = make(42);
      const a = [new Ai(c, 'player'), new Ai(c, 'enemy')];
      while (!c.result && c.time < 900) { a.forEach((x) => x.step(DT)); c.step(DT); }
      return [c.result, c.time, c.ships.player.hull];
    };
    expect(play()).toEqual(play());
    expect(play()[0]).not.toBeNull();
  });
});
