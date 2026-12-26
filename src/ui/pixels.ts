/** Dessins provisoires du prototype : un caractère = un pixel. */

const PIRATE_TOP = [
  '....kkkk....',
  '...khhhhk...',
  '.kkhhwwhhkk.',
  'khhhhhhhhhhk',
  '.kkkkkkkkkk.',
  '..kssssssk..',
  '..kskssksk..',
  '..kssssssk..',
  '...kbbbbk...',
  '..krrrrrrk..',
  '.ksrrrrrrsk.',
  '..kkyyyykk..',
];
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
  blesse: ['..wwwwww..', '.wwwwwwww.', '.wkkwwkkw.', '.wkkwwkkw.', '.wwwkkwww.', '..wwwwww..', '..wkwkww..', '..........', '.ww....ww.', '...wwww...'],
} satisfies Record<string, string[]>;
export type IconName = keyof typeof ICONS;

const BASE: Record<string, string> = {
  k: '#1c1420', w: '#fff6dc', s: '#e8a878', b: '#6b3a22', y: '#ffd23e', p: '#3d3550',
  a: '#f3d9a0', d: '#a9713f', r: '#d8432f', e: '#4fc3e8', o: '#f2701d', g: '#8a8494',
};

/** Changement de palette : mêmes pixels, autres couleurs. */
export const LOOKS: Record<string, Record<string, string>[]> = {
  player: [
    { h: '#b5302a', r: '#f3d9a0', b: '#6b3a22' },
    { h: '#2a5fa8', r: '#e9f0f2', b: '#e8a878' },
    { h: '#3f7d3a', r: '#e39b2e', b: '#c9c0b0', s: '#8f5a3a' },
  ],
  enemy: [
    { h: '#2b2433', r: '#7d3c98', b: '#1c1420' },
    { h: '#2b2433', r: '#5b6470', b: '#c0522a' },
    { h: '#2b2433', r: '#a02c4a', b: '#e8e0d0', s: '#c98a5e' },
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

export const pirate = (side: string, id: number, step: 0 | 1): HTMLCanvasElement =>
  paint([...PIRATE_TOP, ...(step ? LEGS_SHUT : LEGS_OPEN)], LOOKS[side][id % 3]);

const urls = new Map<string, string>();
export function iconUrl(name: IconName): string {
  if (!urls.has(name)) urls.set(name, paint(ICONS[name]).toDataURL());
  return urls.get(name)!;
}
