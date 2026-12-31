import { describe, expect, it } from 'vitest';
import { Combat } from '../src/sim/combat';
import { CANNONS, ENEMY_SHIP, LAYOUT, PLAYER_SHIP } from '../src/sim/data';
import { CrewDef, JOBS, JOB_DEFS, Job, PerkId, RaceId, levelOf, pendingChoices, recruit } from '../src/sim/equipage';
import { FIGHTS, enemyFor, finishFight, newVoyage, startFight } from '../src/sim/traversee';

const DT = 0.05;
const at = (k: (typeof LAYOUT)[number]) => LAYOUT.indexOf(k);
const run = (c: Combat, s: number) => { for (let t = 0; t < s; t += DT) c.step(DT); };
const master = (job: Job, perk: PerkId, race: RaceId = 'nain'): CrewDef => {
  const c = recruit(race);
  c.xp[job] = JOB_DEFS[job].levels[1];
  c.perks[job] = perk;
  return c;
};
/** Combat dont l'ennemi ne tire pas, avec un premier marin (à la batterie) sur mesure. */
const fight = (first: CrewDef, second = recruit('humain', 'B')) =>
  new Combat(3, { ...PLAYER_SHIP, crew: [first, second, recruit('humain', 'C')] }, { ...ENEMY_SHIP, cannons: [] });
const timeUntil = (c: Combat, done: () => boolean) => {
  let t = 0;
  while (!done() && t < 200) { c.step(DT); t += DT; }
  return t;
};

describe('races', () => {
  const repairTime = (race: RaceId) => {
    const c = fight(recruit(race));
    const r = c.ships.player.rooms[at('batterie')];
    r.hp = 0;
    return timeUntil(c, () => r.hp > 0);
  };
  const walkTime = (race: RaceId) => {
    const c = fight(recruit(race));
    c.orderMove('player', 0, at('pompe'));
    return timeUntil(c, () => c.ships.player.crew[0].task === 'poste');
  };
  it('le nain répare vite et marche lentement', () => {
    expect(repairTime('nain')).toBeLessThan(repairTime('humain'));
    expect(repairTime('orc')).toBeGreaterThan(repairTime('humain'));
    expect(walkTime('nain')).toBeGreaterThan(walkTime('humain'));
  });
  it('l’homme-poisson tient son poste sous l’eau, l’humain s’y noie', () => {
    const flooded = (race: RaceId) => {
      const c = fight(recruit(race));
      c.orderMove('player', 0, at('pompe'));
      run(c, 12);
      for (const i of [6, 7, 8]) { c.ships.player.rooms[i].water = 100; }
      c.step(DT);
      // Mesure avant que la pompe ait vidé la salle.
      return { manned: c.manned(c.ships.player, 'pompe'), hp: c.ships.player.crew[0].hp };
    };
    expect(flooded('poisson')).toEqual({ manned: true, hp: 100 });
    expect(flooded('humain').hp).toBeLessThan(100);
  });
  it('PV et brûlures dépendent de la race', () => {
    const burn = (race: RaceId) => {
      const c = fight(recruit(race));
      c.ships.player.rooms[at('batterie')].fire = true;
      run(c, 1);
      const m = c.ships.player.crew[0];
      return m.maxHp - m.hp;
    };
    expect(burn('poisson')).toBeGreaterThan(burn('humain'));
    expect(burn('nain')).toBeLessThan(burn('humain'));
    expect(fight(recruit('elfe')).ships.player.crew[0].maxHp).toBe(75);
  });
});

describe('maîtrise', () => {
  it('tirer forme un canonnier, plus vite s’il est humain', () => {
    const xp = (race: RaceId) => {
      const c = fight(recruit(race));
      c.ships.enemy.hull = 999;
      c.orderTarget('player', 0, at('barre'));
      run(c, 60);
      return c.ships.player.crew[0].xp.canonnier;
    };
    expect(xp('nain')).toBeGreaterThan(2);
    expect(xp('humain')).toBeCloseTo(xp('nain') * 1.5);
  });
  it('on n’est maître qu’après avoir choisi', () => {
    const c = recruit('nain');
    c.xp.canonnier = JOB_DEFS.canonnier.levels[1];
    expect(levelOf(c, 'canonnier')).toBe(1);
    expect(pendingChoices(c)).toEqual(['canonnier']);
    c.perks.canonnier = 'double';
    expect(levelOf(c, 'canonnier')).toBe(2);
    expect(pendingChoices(c)).toEqual([]);
  });
  it('un canonnier confirmé recharge plus vite', () => {
    const plain = fight(recruit('nain'));
    const skilled = fight(master('canonnier', 'precis'));
    run(plain, 5);
    run(skilled, 5);
    expect(skilled.ships.player.cannons[0].charge).toBeCloseTo(plain.ships.player.cannons[0].charge * 1.2);
  });
  it('réparation express remet la salle à neuf', () => {
    const c = fight(master('charpentier', 'express'));
    const r = c.ships.player.rooms[at('batterie')];
    r.hp = 0;
    timeUntil(c, () => r.hp > 0);
    expect(r.hp).toBe(r.maxHp);
  });
  it('renforcement réduit les dégâts de salle et empêche les brèches', () => {
    const c = fight(master('charpentier', 'renfort'));
    const r = c.ships.player.rooms[at('batterie')];
    c.step(DT);
    for (let i = 0; i < 3; i++) c.hit(c.ships.player, r, CANNONS.boulets);
    expect([r.hp, r.breaches]).toEqual([r.maxHp, 0]);
  });
  it('le médecin à son poste soigne à distance et relève un blessé', () => {
    const c = fight(master('medecin', 'distance'));
    c.orderMove('player', 0, at('infirmerie'));
    run(c, 10);
    const [doctor, , far] = c.ships.player.crew;
    far.hp = 50;
    run(c, 5);
    expect(far.hp).toBeGreaterThan(52);
    expect(doctor.xp.medecin).toBeGreaterThan(JOB_DEFS.medecin.levels[1]);
    far.hp = 1;
    c.hit(c.ships.player, c.ships.player.rooms[far.room], CANNONS.chaines);
    expect(far.task).toBe('a-terre');
    run(c, 8);
    expect(far.hp).toBeGreaterThan(0);
    expect(far.task).not.toBe('mort');
  });
  it('fuite rapide double la vitesse de fuite', () => {
    const c = fight(recruit('nain'), master('capitaine', 'fuite'));
    c.fleeing = true;
    run(c, 21);
    expect(c.result).toBe('fuite');
  });
});

describe('traversée', () => {
  it('l’équipage garde son expérience, les morts sont remplacés par des novices', () => {
    const v = newVoyage(5, ['nain', 'elfe', 'orc']);
    const c = startFight(v);
    const [a, b] = c.ships.player.crew;
    a.xp.canonnier = 30;
    b.xp.capitaine = 30;
    b.task = 'mort';
    c.ships.player.hull = 10;
    c.result = 'victoire';
    const { lost, joined } = finishFight(v, c);
    expect(lost).toEqual([b.name]);
    expect(v.crew[0].xp.canonnier).toBe(30);
    expect(v.crew[1]).toBe(joined[0]);
    expect(v.crew[1].xp.capitaine).toBe(0);
    expect([v.hull, v.done]).toEqual([22, 1]);
    expect(new Set(v.crew.map((m) => m.name)).size).toBe(3);
  });
  it('les ennemis progressent et ne portent jamais le nom d’un de nos marins', () => {
    for (let seed = 0; seed < 50; seed++) {
      const v = newVoyage(seed, ['nain', 'elfe', 'orc']);
      for (v.done = 0; v.done < FIGHTS; v.done++) {
        const e = enemyFor(v);
        const names = [...e.crew, ...v.crew].map((m) => m.name);
        expect(new Set(names).size).toBe(6);
        const level = v.done >= 6 ? 2 : v.done >= 3 ? 1 : 0;
        for (const m of e.crew) expect(Math.max(...JOBS.map((j) => levelOf(m, j)))).toBe(level);
      }
    }
  });
});
