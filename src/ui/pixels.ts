import { RaceId } from '../sim/equipage';

/** Dessins provisoires du prototype : un caractère = un pixel. */

const BODIES: Record<RaceId, string[]> = {
  humain: [
    '....kkkk....', '...khhhhk...', '.kkhhwwhhkk.', 'khhhhhhhhhhk', '.kkkkkkkkkk.', '..kssssssk..',
    '..kskssksk..', '..kssssssk..', '...kbbbbk...', '..krrrrrrk..', '.ksrrrrrrsk.', '..kkyyyykk..',
  ],
  nain: [
    '............', '............', '...khhhhk...', '.kkhhwwhhkk.', 'khhhhhhhhhhk', '.kkkkkkkkkk.',
    '..kssssssk..', '..kskssksk..', '.kbbssssbbk.', '.kbbbbbbbbk.', '.krbbbbbbrk.', '..kkbbbbkk..',
  ],
  elfe: [
    '....kkkk....', '...khhhhk...', '.kkhhwwhhkk.', 'khhhhhhhhhhk', '.kkkkkkkkkk.', '.kbssssssbk.',
    'ksbksssskbsk', '.kbssssssbk.', '.kbbssssbbk.', '.kbrrrrrrbk.', '.ksrrrrrrsk.', '..kkyyyykk..',
  ],
  orc: [
    '............', '...kkkkkk...', '..khhhhhhk..', '.khhhhhhhhk.', '.kkkkkkkkkk.', '.kssssssssk.',
    '.kskssssksk.', '.kssssssssk.', '.kswsssswsk.', '.krrrrrrrrk.', 'kssrrrrrrssk', '.kkkyyyykkk.',
  ],
  poisson: [
    '.....oo.....', '....oooo....', '...kkookk...', '..kssssssk..', '.kssssssssk.', 'okwksssskwko',
    'okssssssssko', '.kskkkkkksk.', '..kssssssk..', '..krrrrrrk..', '.ksrrrrrrsk.', '..kkyyyykk..',
  ],
};
/** Couleurs propres à chaque race, avec une variante par marin. */
const SKINS: Record<RaceId, Record<string, string>[]> = {
  humain: [{ b: '#6b3a22' }, { b: '#e8a878' }, { b: '#c9c0b0', s: '#8f5a3a' }],
  nain: [{ b: '#c0522a' }, { b: '#d98a2b' }, { b: '#b9b2bd' }],
  elfe: [{ b: '#f2d16b', s: '#f6d3b0' }, { b: '#d8d2e8', s: '#f6d3b0' }, { b: '#8a4a2a', s: '#d9a27a' }],
  orc: [{ s: '#6fa348' }, { s: '#8bb04a' }, { s: '#558a52' }],
  poisson: [{ s: '#3fb0a5' }, { s: '#4b8fd0', o: '#ffd23e' }, { s: '#8a7fd0', o: '#f27a9a' }],
};
const LEGS_OPEN = ['..kppkkppk..', '..kkk..kkk..'];
const LEGS_SHUT = ['...kppppk...', '...kkkkkk...'];

export const ICONS = {
  barre: ['....aa....', '.a..aa..a.', '..aaaaaa..', '..a.aa.a..', 'aaaaaaaaaa', 'aaaaaaaaaa', '..a.aa.a..', '..aaaaaa..', '.a..aa..a.', '....aa....'],
  voiles: ['.....d....', '.aaa.d....', '.aaaad....', '.aaaadaa..', '.aaaadaaa.', '.aaaadaaaa', '.aaaadaaaa', '.....d....', 'dddddddddd', '.dddddddd.'],
  batterie: ['..........', '.......aa.', '...aaaaaa.', '.aaaaaaaa.', 'aaaaaaaa..', 'aaaaaa....', '.dddddd...', '.d.dd.d...', '..dd.dd...', '..........'],
  infirmerie: ['..........', '...rrrr...', '...rrrr...', '.rrrrrrrr.', '.rrrrrrrr.', '.rrrrrrrr.', '.rrrrrrrr.', '...rrrr...', '...rrrr...', '..........'],
  pompe: ['...dddd...', '..d....d..', '.d......d.', '.aaaaaaaa.', '.aeeeeeea.', '.aaaaaaaa.', '..aaaaaa..', '..aaaaaa..', '..dddddd..', '..........'],
  atelier: ['..aaaaaa..', '.aaaaaaaa.', '.aaaaaaaa.', '....dd....', '....dd....', '....dd....', '....dd....', '....dd....', '....dd....', '..........'],
  echelle: ['.bb....bb.', '.bb....bb.', '.bbbbbbbb.', '.bb....bb.', '.bb....bb.', '.bbbbbbbb.', '.bb....bb.', '.bb....bb.', '.bbbbbbbb.', '.bb....bb.'],
  boulets: ['..........', '...kkkk...', '..kkkkkk..', '.kkwkkkkk.', '.kkkkkkkk.', '.kkkkkkkk.', '.kkkkkkkk.', '..kkkkkk..', '...kkkk...', '..........'],
  chaines: ['..........', '.kkk......', 'kkwkk.....', 'kkkkkg....', '.kkkg.g...', '....g..gkk', '.....g.kkw', '......gkkk', '.......kk.', '..........'],
  feu: ['....o.....', '....oo....', '..o.oo....', '..oooooo..', '.oooyooo..', '.ooyyyoo..', '.oyyyyyo..', '.oyywyyo..', '..oywyo...', '...ooo....'],
  feu2: ['.....o....', '...oo.....', '...ooo.o..', '..oooooo..', '..oooyooo.', '..ooyyyoo.', '..oyyyyyo.', '..oyywyyo.', '...oywyo..', '....ooo...'],
  eau: ['....e.....', '....ee....', '...eee....', '...eeee...', '..eeeeee..', '..ewweee..', '.eewweeee.', '.eeeeeeee.', '..eeeeee..', '...eeee...'],
  etoile: ['....yy....', '....yy....', '...yyyy...', 'yyyyyyyyyy', '.yyyyyyyy.', '..yyyyyy..', '..yyyyyy..', '.yyyyyyyy.', '.yyy..yyy.', '.y......y.'],
  blesse: ['..wwwwww..', '.wwwwwwww.', '.wkkwwkkw.', '.wkkwwkkw.', '.wwwkkwww.', '..wwwwww..', '..wkwkww..', '..........', '.ww....ww.', '...wwww...'],
} satisfies Record<string, string[]>;
export type IconName = keyof typeof ICONS;

const BASE: Record<string, string> = {
  k: '#1c1420', w: '#fff6dc', s: '#e8a878', b: '#6b3a22', y: '#ffd23e', p: '#3d3550',
  a: '#f3d9a0', d: '#a9713f', r: '#d8432f', e: '#4fc3e8', o: '#f2701d', g: '#8a8494',
};

/** Changement de palette : mêmes pixels, autres couleurs selon le camp. */
export const LOOKS: Record<string, Record<string, string>[]> = {
  player: [
    { h: '#b5302a', r: '#f3d9a0' },
    { h: '#2a5fa8', r: '#e9f0f2' },
    { h: '#3f7d3a', r: '#e39b2e' },
  ],
  enemy: [
    { h: '#2b2433', r: '#7d3c98' },
    { h: '#2b2433', r: '#5b6470' },
    { h: '#2b2433', r: '#a02c4a' },
  ],
};

export function paint(rows: string[], palette: Record<string, string> = {}): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = rows[0].length;
  cv.height = rows.length;
  const g = cv.getContext('2d')!;
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const color = palette[ch] ?? BASE[ch];
    if (!color) return;
    g.fillStyle = color;
    g.fillRect(x, y, 1, 1);
  }));
  return cv;
}

export const pirate = (side: string, race: RaceId, id: number, step: 0 | 1): HTMLCanvasElement =>
  paint([...BODIES[race], ...(step ? LEGS_SHUT : LEGS_OPEN)], { ...LOOKS[side][id % 3], ...SKINS[race][id % 3] });

const urls = new Map<string, string>();
export function iconUrl(name: IconName): string {
  if (!urls.has(name)) urls.set(name, paint(ICONS[name]).toDataURL());
  return urls.get(name)!;
}
