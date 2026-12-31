import { Crew, GameEvent } from '../sim/combat';
import { LAYOUT, ROOM_NAMES } from '../sim/data';
import { CrewDef, JOBS, JOB_DEFS, Job, RACES, RACE_IDS, RaceId, bestJob, levelOf, pendingChoices } from '../sim/equipage';
import { FIGHTS, Voyage, finishFight } from '../sim/traversee';
import { Game } from './game';
import { IconName, iconUrl, pirate } from './pixels';

const $ = <E extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<E>(sel)!;
const SIDES = ['player', 'enemy'] as const;

/** N'écrit dans la page que si la valeur a changé. */
function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}
function setBar(el: HTMLElement, ratio: number): void {
  el.style.transform = `scaleX(${Math.max(0, Math.min(1, ratio)).toFixed(3)})`;
}

const WORK: Record<Crew['task'], string> = {
  marche: 'En route', releve: 'Secourt', feu: 'Au feu !', breche: 'Colmate',
  repare: 'Répare', poste: 'Au poste', repos: 'Attend un ordre', 'a-terre': 'À terre !', mort: 'Mort',
};

const JOB_ICONS: Record<Job, IconName> = {
  canonnier: 'batterie', capitaine: 'barre', charpentier: 'atelier', medecin: 'infirmerie',
};
const img = (name: IconName, alt = '') => `<img src="${iconUrl(name)}" alt="${alt}">`;
const CREW_SIZE = 3;

// ---- Sauvegarde entre deux combats, dans ce navigateur seulement ----

const SAVE = 'fasterthanwind-traversee-1';
function save(v: Voyage | null): void {
  try {
    if (v) localStorage.setItem(SAVE, JSON.stringify(v));
    else localStorage.removeItem(SAVE);
  } catch { /* Stockage refusé : on joue sans sauvegarde. */ }
}
function load(): Voyage | null {
  try {
    const v = JSON.parse(localStorage.getItem(SAVE) ?? 'null') as Voyage | null;
    const valid = v && v.hull > 0 && v.done > 0 && v.done < FIGHTS && v.crew.length === CREW_SIZE
      && v.crew.every((c) => RACES[c.race]?.names.includes(c.name) && JOBS.every((j) => typeof c.xp[j] === 'number') && c.perks);
    return valid ? v : null;
  } catch {
    return null;
  }
}

export class Hud {
  constructor(private game: Game) {
    game.onFight = () => this.build();
    this.build();
    $('#pause').onclick = () => game.togglePause();
    $('#fuir').onclick = () => this.flee();
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('blur', () => this.autoPause());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.autoPause(); });
    game.listeners.push((e) => this.react(e));
    $<HTMLDialogElement>('#panneau').addEventListener('cancel', (e) => e.preventDefault());
    this.intro();
  }

  /** Reconstruit les cartes : l'équipage et l'ennemi changent à chaque combat. */
  private build(): void {
    const { game } = this;
    const { ships } = game.combat;
    for (const side of SIDES) {
      $(`#etat-${side}`).innerHTML = '<b></b><div class="jauge"><i></i><span></span></div>';
      $(`#etat-${side} b`).textContent = ships[side].name;
    }
    $('#equipage').replaceChildren(...ships.player.crew.map((c) => {
      const b = document.createElement('button');
      b.className = 'carte';
      b.innerHTML = '<div><b><span></span><em></em></b><small></small><div class="jauge pv"><i></i></div></div>';
      b.prepend(pirate('player', c.race, c.id, 0));
      $('span', b).textContent = c.name;
      b.onclick = () => game.selectCrew(c.id);
      return b;
    }));
    $('#canons').replaceChildren(...ships.player.cannons.map((c, i) => {
      const b = document.createElement('button');
      b.className = 'carte';
      b.innerHTML = `${img(c.def.id as IconName)}<div><b></b><small></small><div class="jauge charge"><i></i></div></div>`;
      $('b', b).textContent = c.def.name;
      b.onclick = () => game.selectCannon(i);
      return b;
    }));
  }

  private autoPause(): void {
    if (this.game.paused || this.game.combat.result) return;
    this.game.paused = true;
    this.game.say('Pause automatique.');
  }

  private flee(): void {
    const c = this.game.combat;
    c.fleeing = !c.fleeing;
    this.game.say(c.fleeing
      ? 'Repli stratégique ! Il faut un marin à la barre et un aux voiles.'
      : 'On reste ! La fuite reprendra où elle en était.');
  }

  private key(e: KeyboardEvent): void {
    if ($<HTMLDialogElement>('#panneau').open || e.repeat) return;
    const { game } = this;
    if (e.code === 'Space') {
      e.preventDefault();
      game.togglePause();
    } else if (e.code === 'Escape') {
      game.crew = game.cannon = null;
    } else {
      const n = /^(?:Digit|Numpad)([1-5])$/.exec(e.code)?.[1];
      if (n) $$cards()[Number(n) - 1]?.click();
    }
  }

  private react(e: GameEvent): void {
    const { game } = this;
    if (e.type === 'fin') {
      game.crew = game.cannon = null;
      setTimeout(() => this.ending(), e.result === 'fuite' ? 900 : 2900);
      return;
    }
    if (e.type === 'niveau') {
      if (e.side !== 'player') return;
      const job = JOB_DEFS[e.job];
      const title = job.name.toLowerCase();
      game.say(e.level === 1 ? `${e.name} est ${title} confirmé ! ${job.confirmed}.`
        : `${e.name} peut devenir maître ${title} ! Choix après le combat.`, 6);
      return;
    }
    if (e.side !== 'player' || !('room' in e)) {
      if (e.type === 'coque-inondee' && e.side === 'player') game.say('La cale est pleine, le navire se disloque !');
      if (e.type === 'hors-service' && e.side === 'enemy') game.say(`Leur salle « ${ROOM_NAMES[LAYOUT[e.room]]} » est hors service !`);
      return;
    }
    const place = `${ROOM_NAMES[LAYOUT[e.room]]}`;
    switch (e.type) {
      case 'feu': return game.say(`Ça sent le roussi : ${place} !`);
      case 'breche': return game.say(`On prend l'eau : ${place} !`);
      case 'hors-service': return game.say(`Hors service : ${place}.`);
      case 'a-terre': return game.say(`${e.name} est à terre ! 15 secondes pour le relever : ${place}.`, 6);
      case 'mort': return game.say(`${e.name} a rejoint l'équipage du dessous.`, 6);
      case 'releve': return game.say(`${e.name} est debout, et réclame une prime.`);
    }
  }

  /** À appeler à chaque image. */
  update(): void {
    const { game } = this;
    const { combat } = game;
    const now = performance.now();
    for (const side of SIDES) {
      const ship = combat.ships[side];
      setBar($(`#etat-${side} i`), ship.hull / ship.maxHull);
      setText($(`#etat-${side} span`), `Coque ${ship.hull} / ${ship.maxHull}`);
    }
    const cards = $$cards();
    const me = combat.ships.player;
    me.crew.forEach((c, i) => {
      const b = cards[i];
      b.setAttribute('aria-pressed', String(game.crew === c.id));
      b.dataset.etat = c.task;
      const room = ROOM_NAMES[LAYOUT[c.room]];
      setText($('small', b), c.task === 'poste' ? room
        : c.task === 'a-terre' ? `À terre ! ${Math.ceil(c.downLeft)} s` : WORK[c.task]);
      setBar($('i', b), c.hp / c.maxHp);
      const job = bestJob(c);
      const stars = job ? 'x'.repeat(levelOf(c, job)) : '';
      const em = $('em', b);
      if (em.dataset.rang !== stars) {
        em.dataset.rang = stars;
        em.innerHTML = stars.replaceAll('x', img('etoile'));
      }
      $('i', b).className = c.hp < 35 ? 'critique' : '';
    });
    const loaded = combat.manned(me, 'batterie');
    me.cannons.forEach((c, i) => {
      const b = cards[me.crew.length + i];
      b.setAttribute('aria-pressed', String(game.cannon === i));
      const target = c.target === null ? 'Sans cible' : `→ ${ROOM_NAMES[LAYOUT[c.target]]}`;
      setText($('small', b), loaded ? target : 'Inactif');
      b.dataset.etat = c.target === null ? 'sans-cible' : '';
      setBar($('i', b), c.charge);
    });
    setText($('#pause'), game.paused ? 'Reprendre' : 'Pause');
    $('#pause').classList.toggle('actif', game.paused);
    setText($('#fuir'), combat.fleeing || combat.flee > 0 ? `Fuite ${Math.floor(combat.flee * 100)} %` : 'Fuir');
    $('#fuir').classList.toggle('actif', combat.fleeing);
    const idle = game.paused ? 'En pause. Tu peux donner tes ordres.' : '';
    setText($('#message'), now < game.messageUntil ? game.message : idle);
  }

  private panel(html: string, action: () => void): HTMLDialogElement {
    const d = $<HTMLDialogElement>('#panneau');
    d.innerHTML = html;
    $('.suite', d).onclick = () => { d.close(); action(); };
    if (!d.open) d.showModal();
    d.scrollTop = 0;
    return d;
  }

  private intro(): void {
    const saved = load();
    const d = this.panel(`
      <h1>FasterThanWind</h1>
      <p>Trois marins, six postes : tu ne peux pas tout tenir. Survis à ${FIGHTS} combats.</p>
      <ul>
        <li><b>Déplacer :</b> touche un marin, puis une salle. Il y répare tout, mais rien ailleurs.</li>
        <li><b>Tirer :</b> touche un canon, puis une salle ennemie. Il faut un marin à la batterie.</li>
        <li><b>Progresser :</b> chacun apprend le métier qu'il pratique. Un médecin à l'infirmerie soigne tout le navire.</li>
        <li><b>Survivre :</b> l'eau descend dans la cale, le feu grimpe. La pause est ton amie.</li>
      </ul>
      <div class="choix">
        ${saved ? `<button class="reprendre">Reprendre au combat ${saved.done + 1}</button>` : ''}
        <button class="suite">Recruter l'équipage</button>
      </div>`, () => this.hiring());
    if (saved) {
      $('.reprendre', d).onclick = () => {
        this.game.voyage = saved;
        this.stopover('Escale', '<p>Tout le monde est encore là. C’est déjà ça.</p>');
      };
    }
  }

  private hiring(): void {
    const chosen: RaceId[] = ['humain', 'nain', 'elfe'];
    const d = this.panel(`
      <h1>Qui embarque ?</h1>
      <p>Choisis ${CREW_SIZE} marins. Le premier choisi commence aux canons, les autres à la barre et aux voiles.</p>
      <div class="recrues">${RACE_IDS.map((id) => `
        <button data-race="${id}"><div><b>${RACES[id].name}</b>
          <small>${RACES[id].strength}.</small><small class="moins">${RACES[id].weakness}.</small></div></button>`).join('')}
      </div>
      <button class="suite"></button>`, () => {
      save(null);
      this.game.embark(chosen);
    });
    const refresh = () => {
      RACE_IDS.forEach((id) => $(`[data-race=${id}]`, d).setAttribute('aria-pressed', String(chosen.includes(id))));
      const go = $<HTMLButtonElement>('.suite', d);
      const missing = CREW_SIZE - chosen.length;
      go.disabled = missing > 0;
      go.textContent = missing > 0 ? `Encore ${missing} à choisir` : 'Larguer les amarres';
    };
    RACE_IDS.forEach((id, i) => {
      const b = $(`[data-race=${id}]`, d);
      b.prepend(pirate('player', id, i, 0));
      b.onclick = () => {
        if (chosen.includes(id)) chosen.splice(chosen.indexOf(id), 1);
        else if (chosen.length < CREW_SIZE) chosen.push(id);
        refresh();
      };
    });
    refresh();
  }

  private ending(): void {
    const { combat, voyage } = this.game;
    const { result, ships } = combat;
    if (!result) return;
    if (result === 'defaite') {
      save(null);
      this.panel(`<h1>Naufrage</h1><p>Techniquement, ton navire est devenu un sous-marin.</p>
        <p>Combats remportés ou évités : ${voyage.done} sur ${FIGHTS}.</p>
        <button class="suite">Recruter un nouvel équipage</button>`, () => this.hiring());
      return;
    }
    const { lost, joined } = finishFight(voyage, combat);
    if (voyage.done >= FIGHTS) {
      save(null);
      this.panel(`<h1>Traversée réussie !</h1><p>${FIGHTS} combats, et le navire flotte encore. Les paris étaient contre toi.</p>
        ${this.crewList(voyage.crew)}<button class="suite">Repartir avec un autre équipage</button>`, () => this.hiring());
      this.drawCrew(voyage.crew);
      return;
    }
    const news = lost.map((name, i) => `<p>${name} a rejoint l'équipage du dessous. ${joined[i].name}, `
      + `${RACES[joined[i].race].name.toLowerCase()} novice, prend sa place.</p>`).join('');
    const line = result === 'victoire'
      ? `<p>${ships.enemy.name} fait désormais un excellent récif.</p>`
      : '<p>Personne n’a fui. On a avancé très vite dans l’autre sens.</p>';
    this.stopover(result === 'victoire' ? 'Victoire !' : 'Repli stratégique', line + news);
  }

  /** Entre deux combats : progression de l'équipage et choix de spécialité. */
  private stopover(title: string, news: string): void {
    const { voyage } = this.game;
    save(voyage);
    const waiting = voyage.crew.some((c) => pendingChoices(c).length);
    const d = this.panel(`<h1>${title}</h1>${news}
      <p>Coque rafistolée : ${voyage.hull} / ${this.game.combat.ships.player.maxHull}. Combat suivant : ${voyage.done + 1} sur ${FIGHTS}.</p>
      ${this.crewList(voyage.crew)}
      <button class="suite" ${waiting ? 'disabled' : ''}>${waiting ? 'Choisis les spécialités' : 'Combat suivant'}</button>`, () => this.game.fight());
    this.drawCrew(voyage.crew);
    d.querySelectorAll<HTMLElement>('[data-perk]').forEach((b) => {
      b.onclick = () => {
        const [who, job, perk] = b.dataset.perk!.split(' ');
        const at = d.scrollTop;
        const def = JOB_DEFS[job as Job].perks.find((p) => p.id === perk)!;
        voyage.crew[Number(who)].perks[job as Job] = def.id;
        this.stopover(title, news);
        d.scrollTop = at;
      };
    });
  }

  private crewList(crew: CrewDef[]): string {
    return `<div class="fiches">${crew.map((c, i) => `
      <section><h2><span>${c.name}</span> <small>${RACES[c.race].name}</small></h2>
        <div class="metiers">${JOBS.map((j) => this.jobLine(c, j)).join('')}</div>
        ${pendingChoices(c).map((j) => `<div class="specialite"><p><b>Maître ${JOB_DEFS[j].name.toLowerCase()} :</b> choisis sa spécialité.</p>
          ${JOB_DEFS[j].perks.map((p) => `<button data-perk="${i} ${j} ${p.id}"><b>${p.name}</b><small>${p.text}</small></button>`).join('')}</div>`).join('')}
      </section>`).join('')}</div>`;
  }

  private jobLine(c: CrewDef, j: Job): string {
    const def = JOB_DEFS[j];
    const level = levelOf(c, j);
    const done = c.xp[j] >= def.levels[1];
    const from = level ? def.levels[0] : 0;
    const to = level ? def.levels[1] : def.levels[0];
    const ratio = done ? 1 : (c.xp[j] - from) / (to - from);
    const perk = def.perks.find((p) => p.id === c.perks[j]);
    const rank = perk ? perk.name : level ? 'Confirmé' : 'Novice';
    return `<div title="Progresse ${def.how}">${img(JOB_ICONS[j])}<div><b>${def.name}</b> <small>${rank}</small>
      <div class="jauge"><i style="transform:scaleX(${ratio.toFixed(2)})"></i></div></div></div>`;
  }

  private drawCrew(crew: CrewDef[]): void {
    document.querySelectorAll('.fiches h2').forEach((h, i) => h.prepend(pirate('player', crew[i].race, i, 0)));
  }
}

const $$cards = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('footer .carte')];
