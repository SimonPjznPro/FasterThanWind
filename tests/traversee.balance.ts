import { it } from 'vitest';
import { Ai } from '../src/sim/ai';
import { LAYOUT } from '../src/sim/data';
import { JOBS, JOB_DEFS, RaceId, pendingChoices } from '../src/sim/equipage';
import { FIGHTS, finishFight, newVoyage, startFight } from '../src/sim/traversee';

const DT = 0.1;
const N = 60;
const BATTERY = LAYOUT.indexOf('batterie');

it('traversées', () => {
  const crews: RaceId[][] = [
    ['humain', 'nain', 'elfe'], ['elfe', 'humain', 'orc'], ['elfe', 'nain', 'poisson'],
    ['nain', 'orc', 'poisson'], ['orc', 'humain', 'poisson'],
  ];
  for (const races of crews) {
    let fights = 0, won = 0, deaths = 0;
    const xp = { canonnier: 0, capitaine: 0, charpentier: 0, medecin: 0 };
    const reached = Array.from({ length: FIGHTS }, () => 0);
    for (let seed = 1; seed <= N; seed++) {
      const v = newVoyage(seed * 1000, races);
      while (v.done < FIGHTS) {
        const c = startFight(v);
        const before = v.crew.map((m) => ({ ...m.xp }));
        const enemy = new Ai(c, 'enemy');
        const player = new Ai(c, 'player');
        while (!c.result && c.time < 900) {
          player.step(DT);
          // Un joueur correct vise surtout la batterie.
          if (seed % 3) c.ships.player.cannons.forEach((_, i) => c.orderTarget('player', i, BATTERY));
          enemy.step(DT);
          c.step(DT);
        }
        fights++;
        for (const j of JOBS) xp[j] += Math.max(...c.ships.player.crew.map((m, i) => (m.xp[j] - before[i][j])));
        if (c.result !== 'victoire') break;
        reached[v.done]++;
        deaths += finishFight(v, c).lost.length;
        for (const m of v.crew) for (const j of pendingChoices(m)) m.perks[j] = JOB_DEFS[j].perks[seed % 2].id;
      }
      if (v.done === FIGHTS) won++;
    }
    console.log(`${races.join('+')} : ${Math.round((100 * won) / N)} % de traversées, survie ${reached.map((n) => Math.round((100 * n) / N)).join(' ')}, ` +
      `morts ${(deaths / N).toFixed(1)}, xp/combat ${JOBS.map((j) => `${j} ${(xp[j] / fights).toFixed(1)}`).join(', ')}`);
  }
}, 120000);
