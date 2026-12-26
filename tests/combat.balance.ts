import { it } from 'vitest';
import { Ai } from '../src/sim/ai';
import { Combat } from '../src/sim/combat';
import { ENEMY_SHIP, LAYOUT, PLAYER_SHIP, T } from '../src/sim/data';

// Pour essayer un réglage sans modifier le jeu :
// REGLAGE='{"breachFlow":6,"enemyHull":24}' npm run equilibrage
const { enemyHull, ...tuning } = JSON.parse(process.env.REGLAGE ?? '{}');
Object.assign(T, tuning);
if (enemyHull) ENEMY_SHIP.hull = enemyHull;

const DT = 0.05;
const N = 300;

function series(label: string, setup: (c: Combat) => ((dt: number) => void)): void {
  const res: Record<string, number> = { victoire: 0, defaite: 0, blocage: 0 };
  const times: number[] = [];
  let hull = 0;
  let deaths = 0;
  for (let seed = 1; seed <= N; seed++) {
    const c = new Combat(seed, PLAYER_SHIP, ENEMY_SHIP);
    const enemy = new Ai(c, 'enemy');
    const player = setup(c);
    while (!c.result && c.time < 900) { player(DT); enemy.step(DT); c.step(DT); }
    res[c.result ?? 'blocage']++;
    times.push(c.time);
    hull += c.ships.player.hull;
    deaths += c.ships.player.crew.filter((m) => m.task === 'mort').length;
  }
  times.sort((a, b) => a - b);
  console.log(
    `${label} : ${Math.round((100 * res.victoire) / N)} % victoires, ${res.blocage} blocages, ` +
    `durée médiane ${Math.round(times[N / 2])} s (10-90 % : ${Math.round(times[N / 10])}-${Math.round(times[(N * 9) / 10])}), ` +
    `coque ${(hull / N).toFixed(1)}, morts ${(deaths / N).toFixed(2)}`,
  );
}

it('équilibrage', () => {
  series('Joueur actif (automate)', (c) => { const a = new Ai(c, 'player'); return (dt) => a.step(dt); });
  for (const kind of ['batterie', 'pompe', 'voiles'] as const) {
    series(`Joueur actif, vise toujours : ${kind}`, (c) => {
      const a = new Ai(c, 'player');
      return (dt) => {
        a.step(dt);
        c.orderTarget('player', 0, LAYOUT.indexOf(kind));
        c.orderTarget('player', 1, LAYOUT.indexOf(kind));
      };
    });
  }
  series('Joueur passif, vise la batterie', (c) => {
    c.orderTarget('player', 0, LAYOUT.indexOf('batterie'));
    c.orderTarget('player', 1, LAYOUT.indexOf('batterie'));
    return () => {};
  });
  series('Joueur qui ne tire jamais', () => () => {});
}, 120000);
