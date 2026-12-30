import { Crew, GameEvent, deckOf } from '../sim/combat';
import { DECK_NAMES, LAYOUT, ROOM_NAMES } from '../sim/data';
import { Game, VIEW_NAMES, ViewName } from './game';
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

export class Hud {
  constructor(private game: Game) {
    for (const side of SIDES) {
      const ship = game.combat.ships[side];
      $(`#etat-${side}`).innerHTML = `<b></b><div class="jauge"><i></i><span></span></div>`;
      $(`#etat-${side} b`).textContent = ship.name;
      const nav = $(`#navire-${side} nav`);
      DECK_NAMES.forEach((name, d) => {
        const b = document.createElement('button');
        b.setAttribute('aria-label', name);
        b.innerHTML = `<span>${d + 1}</span><em>${(['feu', 'eau', 'blesse'] as IconName[])
          .map((i) => `<img class="${i}" src="${iconUrl(i)}" alt="${i}" hidden>`).join('')}</em>`;
        b.onclick = () => { game.deck[side] = d; };
        nav.append(b);
      });
    }
    game.combat.ships.player.crew.forEach((c) => {
      const b = document.createElement('button');
      b.className = 'carte';
      b.innerHTML = '<div><b></b><small></small><div class="jauge pv"><i></i></div></div>';
      b.prepend(pirate('player', c.id, 0));
      $('b', b).textContent = c.name;
      b.onclick = () => {
        game.selectCrew(c.id);
        game.deck.player = deckOf(game.combat.ships.player.crew[c.id].room);
      };
      $('#equipage').append(b);
    });
    game.combat.ships.player.cannons.forEach((c, i) => {
      const b = document.createElement('button');
      b.className = 'carte';
      b.innerHTML = `<img src="${iconUrl(c.def.id as IconName)}" alt=""><div><b></b><small></small><div class="jauge charge"><i></i></div></div>`;
      $('b', b).textContent = c.def.name;
      b.onclick = () => game.selectCannon(i);
      $('#canons').append(b);
    });
    $('#pause').onclick = () => game.togglePause();
    $('#fuir').onclick = () => this.flee();
    $('#vue').onclick = () => {
      const all = Object.keys(VIEW_NAMES) as ViewName[];
      game.view = all[(all.indexOf(game.view) + 1) % all.length];
    };
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('blur', () => this.autoPause());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.autoPause(); });
    game.listeners.push((e) => this.react(e));
    $<HTMLDialogElement>('#panneau').addEventListener('cancel', (e) => e.preventDefault());
    this.intro();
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
      setTimeout(() => this.ending(), 1200);
      return;
    }
    if (e.side !== 'player' || !('room' in e)) {
      if (e.type === 'coque-inondee' && e.side === 'player') game.say('La cale est pleine, le navire se disloque !');
      if (e.type === 'hors-service' && e.side === 'enemy') game.say(`Leur salle « ${ROOM_NAMES[LAYOUT[e.room]]} » est hors service !`);
      return;
    }
    const place = `${ROOM_NAMES[LAYOUT[e.room]]} (étage ${deckOf(e.room) + 1})`;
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
      setText($(`#navire-${side} .etage`), DECK_NAMES[game.deck[side]]);
      $(`#navire-${side} nav`).childNodes.forEach((n, d) => {
        const b = n as HTMLElement;
        b.setAttribute('aria-pressed', String(game.deck[side] === d));
        const rooms = ship.rooms.filter((r) => deckOf(r.index) === d);
        $('.feu', b).hidden = !rooms.some((r) => r.fire);
        $('.eau', b).hidden = !rooms.some((r) => r.water >= 15 || r.breaches);
        $('.blesse', b).hidden = !ship.crew.some((c) => c.task === 'a-terre' && deckOf(c.room) === d);
      });
    }
    const cards = $$cards();
    const me = combat.ships.player;
    me.crew.forEach((c, i) => {
      const b = cards[i];
      b.setAttribute('aria-pressed', String(game.crew === c.id));
      b.dataset.etat = c.task;
      const room = ROOM_NAMES[LAYOUT[c.room]];
      setText($('small', b), c.task === 'poste' ? `${deckOf(c.room) + 1} · ${room}`
        : c.task === 'a-terre' ? `À terre ! ${Math.ceil(c.downLeft)} s` : WORK[c.task]);
      setBar($('i', b), c.hp / 100);
      $('i', b).className = c.hp < 35 ? 'critique' : '';
    });
    const loaded = combat.manned(me, 'batterie');
    me.cannons.forEach((c, i) => {
      const b = cards[me.crew.length + i];
      b.setAttribute('aria-pressed', String(game.cannon === i));
      const target = c.target === null ? 'Choisir une cible' : `→ ${ROOM_NAMES[LAYOUT[c.target]]}`;
      setText($('small', b), loaded ? target : 'Inactif');
      b.dataset.etat = c.target === null ? 'sans-cible' : '';
      setBar($('i', b), c.charge);
    });
    if (document.body.dataset.vue !== game.view) document.body.dataset.vue = game.view;
    setText($('#vue'), `Vue : ${VIEW_NAMES[game.view]}`);
    setText($('#pause'), game.paused ? 'Reprendre' : 'Pause');
    $('#pause').classList.toggle('actif', game.paused);
    setText($('#fuir'), combat.fleeing || combat.flee > 0 ? `Fuite ${Math.floor(combat.flee * 100)} %` : 'Fuir');
    $('#fuir').classList.toggle('actif', combat.fleeing);
    const idle = game.paused ? 'En pause. Tu peux donner tes ordres.' : '';
    setText($('#message'), now < game.messageUntil ? game.message : idle);
  }

  private panel(html: string, action: () => void): void {
    const d = $<HTMLDialogElement>('#panneau');
    d.innerHTML = html;
    $('button', d).onclick = () => { d.close(); action(); };
    d.showModal();
  }

  private intro(): void {
    this.panel(`
      <h1>FasterThanWind</h1>
      <p>Trois marins, six postes : tu ne peux pas tout tenir.</p>
      <ul>
        <li><b>Déplacer :</b> touche un marin, puis une salle. Il y répare tout, mais rien ailleurs.</li>
        <li><b>Tirer :</b> touche un canon, puis une salle ennemie. Il faut un marin à la batterie.</li>
        <li><b>Changer d'étage :</b> inutile en vue de côté, tout est visible. Ailleurs, utilise les boutons 1, 2, 3.</li>
        <li><b>Survivre :</b> l'eau descend dans la cale, le feu grimpe. La pause est ton amie.</li>
      </ul>
      <p><b>Avec quelle vue veux-tu jouer ?</b> Le bouton « Vue » permet d'en changer à tout moment.</p>
      <div class="choix"><button data-vue="cote">De côté</button><button data-vue="iso">Isométrique</button><button data-vue="dessus">De dessus</button></div>`, () => {});
    document.querySelectorAll<HTMLElement>('#panneau [data-vue]').forEach((b) => {
      b.onclick = () => {
        this.game.view = b.dataset.vue as ViewName;
        $<HTMLDialogElement>('#panneau').close();
      };
    });
  }

  private ending(): void {
    const { result, ships, time } = this.game.combat;
    if (!result) return;
    const alive = ships.player.crew.filter((c) => c.task !== 'mort').length;
    const texts = {
      victoire: ['Victoire !', `${ships.enemy.name} fait désormais un excellent récif.`],
      defaite: ['Naufrage', 'Techniquement, ton navire est devenu un sous-marin.'],
      fuite: ['Repli stratégique', 'Personne n’a fui. On a avancé très vite dans l’autre sens.'],
    }[result];
    const m = Math.floor(time / 60);
    const s = String(Math.floor(time % 60)).padStart(2, '0');
    this.panel(`<h1>${texts[0]}</h1><p>${texts[1]}</p>
      <p>Durée ${m} min ${s} s. Coque ${ships.player.hull} / ${ships.player.maxHull}. Marins en vie : ${alive} sur ${ships.player.crew.length}.</p>
      <button>Rejouer</button>`, () => this.game.reset());
  }
}

const $$cards = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('footer .carte')];
