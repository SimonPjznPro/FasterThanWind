import '@fontsource/jersey-15/latin-400.css';
import Phaser from 'phaser';
import './style.css';
import { Game } from './ui/game';
import { Hud } from './ui/hud';
import { BattleScene, dpr } from './ui/scene';

async function start(): Promise<void> {
  // Le texte dessiné dans le canvas a besoin de la police avant la première image.
  await document.fonts.load('16px "Jersey 15"').catch(() => []);
  const game = new Game();
  const hud = new Hud(game);
  const scene = new BattleScene(game, hud);
  const phaser = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'mer',
    backgroundColor: '#12697a',
    pixelArt: true,
    banner: false,
    audio: { noAudio: true },
    scale: { mode: Phaser.Scale.NONE, width: innerWidth * dpr(), height: innerHeight * dpr(), zoom: 1 / dpr() },
    scene,
  });
  addEventListener('resize', () => {
    phaser.scale.setZoom(1 / dpr());
    phaser.scale.resize(innerWidth * dpr(), innerHeight * dpr());
  });
  if (import.meta.env.DEV) Object.assign(window, { jeu: game, scene });
}

void start();
