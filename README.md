# FasterThanWind

Roguelite de pirates fantastique et second degré, inspiré de *Faster Than Light*, pour mobile et PC.
État actuel : **prototype de combat**, avec une traversée de 8 combats. Les règles et la feuille de route sont dans
[docs/conception.md](docs/conception.md).

## Lancer

```sh
npm install
npm run dev          # jeu en local, aussi accessible depuis un téléphone du même réseau
npm test             # tests des règles
npm run equilibrage  # simule des combats et compare les stratégies
npm run build        # produit dist/index.html, un fichier unique
```

## Organisation

- `src/sim/` : règles du combat, sans affichage. Les valeurs à régler sont dans `data.ts`.
- `src/ui/` : scène Phaser (`scene.ts`), dessin des navires (`navire.ts`), interface (`hud.ts`), dessins provisoires (`pixels.ts`).

Clavier : `Espace` pause, `1` à `3` marins, `4` et `5` canons, `Échap` annule.

Police : [Jersey 15](https://github.com/scfried/soft-type-jersey), licence SIL OFL 1.1.
