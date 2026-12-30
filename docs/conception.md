# FasterThanWind : document de conception

Roguelite de pirates fantastique inspiré de *Faster Than Light*, jouable sur PC et mobile.
Toutes les valeurs chiffrées sont des points de départ, à régler en jouant.

## 1. Décisions prises

| Sujet | Décision |
|---|---|
| Combat | Temps réel avec pause, ordres possibles pendant la pause |
| Vue | **À trancher** : de côté, isométrique ou de dessus. Les trois sont jouables dans le prototype |
| Univers | Pirates fantastiques, plusieurs races |
| Graphismes | Pixel art, 2 textures maximum |
| Énergie | Aucune : le nombre de marins est la limite |
| Vent | Pas de mécanique de vent |
| Ton | Drôle, second degré |
| Menace | Flotte fantôme menée par des squelettes |
| Boss | Tiré au hasard parmi des capitaines célèbres |
| Équipage | Garde sa position, répare seulement la salle occupée |
| Capitaine | Nom du poste de celui qui tient la barre, pas un personnage unique |
| Abordage | Après le prototype |
| Technique | TypeScript + Phaser, jeu web |

## 2. Déroulement d'une partie

- Durée visée : 30 à 45 minutes, 3 à 5 mers de 15 à 20 points chacune.
- Points : combat, événement à choix, port, île au trésor, épave, inconnu.
- **La flotte fantôme** avance sur la carte et force à choisir entre explorer et fuir.
  Ses navires à équipage de squelettes sont forts mais battables : affronter l'arrière-garde
  est un pari possible, avec peu de butin. Les squelettes ne se noient pas.
- **Boss final** en plusieurs phases, tiré au hasard à chaque partie parmi des capitaines célèbres
  tournés en dérision. Son identité est révélée assez tôt pour pouvoir s'y préparer.

| Boss (pistes) | Idée de combat |
|---|---|
| Barbe Noire | Mèches allumées dans la barbe : incendies partout, abordages |
| Christophe Colomb | Persuadé d'être aux Indes : se trompe parfois de cible, mais avec trois navires successifs |
| Anne Bonny et Mary Read | Deux capitaines, deux salles actives en plus, redoutables à l'abordage |
| Le Hollandais Volant | Capitaine de la flotte fantôme, disparaît et réapparaît |
- Ressources : **or** (achats, améliorations) et **vivres** (déplacements).
- Mort définitive. Les parties débloquent de nouveaux navires.
- Défaite : coque à 0, ou plus aucun marin.

## 3. Navires et étages

| Étage | Contenu typique | Présence |
|---|---|---|
| Nid-de-pie | Vigie, une seule place | Navires moyens et grands |
| Pont principal | Barre, voiles, grappins | Toujours |
| Pont inférieur | Canons, infirmerie, volière | Toujours |
| Cale | Pompe, atelier, réserves | Toujours |
| Seconde cale | Salles rares, réserves | Grands navires |

- Les étages sont reliés par des échelles, qui sont des points de passage obligés.
- Le tir vise une salle précise. L'étage ennemi affiché est celui qu'on vise.
- Le nombre de salles est limité par navire : il faut choisir une stratégie.

### Eau
- Une brèche fait entrer l'eau dans sa salle, puis l'eau s'étend aux salles voisines.
- L'eau descend vers la cale. Quand la cale est pleine, l'étage au-dessus se remplit.
- Salle à 50 % : marins ralentis et moins efficaces. À 100 % : poste inutilisable et noyade.
- Cale entièrement pleine : la coque perd des points en continu.

### Feu
- Il blesse les marins, abîme la salle et la coque, et se propage aux voisines, surtout vers le haut.
- Une salle inondée à 50 % éteint son feu.

## 4. Salles

Une salle active exige un marin, sauf indication contraire. Chaque salle a 3 niveaux.

### Salles courantes
| Salle | Effet |
|---|---|
| Barre | Poste de **capitaine** : esquive, nécessaire pour fuir |
| Voiles | Esquive et vitesse de fuite |
| Batterie | Recharge les canons |
| Infirmerie | Soigne les marins présents, plus vite avec un médecin (fonctionne sans) |
| Pompe | Évacue l'eau de tout le navire |
| Atelier | Accélère toutes les réparations à bord |
| Nid-de-pie | Révèle l'intérieur ennemi et les points voisins sur la carte. Occupant très exposé |
| Écoutilles | Ralentissent eau, feu et intrus (fonctionnent sans marin) |
| Volière | Lance les animaux |
| Grappins | Abordage (après le prototype) |

### Salles rares
| Salle | Effet | Particularité |
|---|---|---|
| Talisman des Abysses | Une bulle d'eau arrête un tir par couche, puis se reforme | Relique des hommes-poissons. Une couche brisée verse de l'eau dans la salle. Se reforme plus vite avec un homme-poisson |
| Autel vaudou | Ramène les morts | Remplace l'infirmerie. Le ressuscité perd une partie de sa maîtrise |
| Salle des malédictions | Maudit une salle ennemie : elle se bloque ou se retourne contre lui | Un seul sort à la fois |
| Chant de sirène | Retourne un marin ennemi quelques secondes | Exige une **corne de narval**, objet rare de quête ou d'événement |
| Brume magique | Forte esquive temporaire | Les canons du navire ne rechargent pas pendant l'effet |

## 5. Canons

L'effet dépend du canon : pas de munitions à gérer séparément, pour garder une interface simple.

| Canon | Rôle | Contrepartie |
|---|---|---|
| Canon à boulets | Polyvalent | Aucune spécialité |
| Couleuvrine | Rapide, précise, brise les bulles du talisman | Peu de dégâts |
| Caronade | Énormes dégâts | Lente, peu précise |
| Canon à chaînes | Neutralise voiles et barre | Peu de dégâts à la coque |
| Pierrier | Mitraille l'équipage | Aucun dégât à la coque |
| Perce-coque | Ouvre des brèches | Vise seulement la cale |
| Mortier | Touche la salle et ses voisines, ignore le talisman | Lent, boulet interceptable |
| Lance-feu | Déclenche des incendies | Inutile sur une salle inondée |
| Harpon | Empêche l'ennemi de fuir | Un seul à la fois |
| Canon maudit | Dégâts et malédiction brève | Rare, blesse légèrement son canonnier |

## 6. Volière

Un animal lancé agit seul jusqu'à la fin du combat. S'il est assommé, il revient au combat suivant.
Le niveau de la volière fixe le nombre d'animaux actifs (1 à 3).

| Animal | Rôle | Effet |
|---|---|---|
| Perroquet chapardeur | Défense | Intercepte un boulet à intervalles réguliers |
| Pélican | Défense | Lâche de l'eau sur les incendies du navire |
| Crabe cuirassé | Défense | Combat les intrus à bord |
| Singe artificier | Attaque du navire | Jette des grenades sur la coque |
| Singe saboteur | Attaque du navire | Abîme une salle ennemie |
| Aigle de mer | Attaque de l'équipage | Blesse les marins du pont et du nid-de-pie |
| Rat de cale | Attaque de l'équipage | Mord les marins des étages inférieurs |
| Singe charpentier | Soutien | Répare les salles vides |
| Poulpe | Soutien | Bouche les brèches |
| Chouette | Soutien | Remplace un nid-de-pie absent |

Contre-mesures : le perroquet intercepte aussi les grenades, le pierrier peut assommer les animaux.

## 7. Équipage

- 3 marins au départ, 6 au maximum, toujours moins que de postes.
- Un marin tient son poste et s'occupe uniquement de sa salle : feu, puis brèche, puis réparation.
  Feu, brèche ou salle hors service l'obligent à lâcher son poste. Une salle seulement abîmée
  continue de fonctionner et se répare à mi-vitesse pendant le travail.
- Il ne change jamais de salle sans ordre.
- À 0 PV, il est à terre 15 s. Un allié dans la salle peut le relever, sinon il meurt.

### Races
| Race | Force | Faiblesse |
|---|---|---|
| Humain | Apprend plus vite | Aucune |
| Nain | Répare vite, résiste au feu | Lent |
| Elfe | Précis au canon | Fragile |
| Orc | Redoutable en combat | Soigne et répare mal |
| Homme-poisson | Respire sous l'eau, lié au talisman | Craint le feu |

Les races ouvrent aussi des choix spéciaux dans les événements.

### Maîtrise
On progresse en pratiquant : novice, confirmé, puis maître avec un choix définitif.

| Métier | Progresse avec | Confirmé / maître | Choix du maître |
|---|---|---|---|
| Canonnier | Tirs | 60 / 180 | Tir double **ou** tir précis |
| Capitaine | Esquives | 20 / 60 | Manœuvre d'urgence **ou** fuite rapide |
| Charpentier | Réparations | 15 / 45 | Réparation express **ou** renforcement de salle |
| Médecin | PV soignés | 300 / 900 | Relève à distance **ou** équipage plus résistant |
| Combattant | Ennemis vaincus | 3 / 8 | Assaut **ou** garde |

## 8. Interface

- **Paysage** : navires côte à côte. **Portrait** : ennemi en haut, joueur en bas.
- Boutons d'étage superposés à gauche de chaque navire, avec alertes : feu, eau, intrus, blessé.
- Portraits de l'équipage toujours visibles avec PV et étage. Toucher un portrait affiche son étage.
- Ordre : toucher un marin, changer d'étage si besoin, toucher la salle.
- Tir : toucher un canon, choisir l'étage ennemi, toucher la salle. Tir automatique activable.
- Gros bouton de pause, barre d'espace sur PC. Pause automatique si l'application perd le focus.
- Aucune action réservée au survol ou au clic droit. Zones tactiles de 44 px minimum.

## 9. Prototype : un seul combat

Objectif : vérifier que gérer trop de postes avec trop peu de marins est amusant.
Hors périmètre : abordage, volière, salles rares, maîtrise, carte, sauvegarde.

- **Navires** : pont principal (barre, voiles), pont inférieur (canons, infirmerie),
  cale (pompe, atelier). Une salle vide avec échelle à chaque étage.
- **Équipages** : 3 marins humains de 100 PV par navire.
- **Durée visée** : 2 à 3 minutes.

| Élément | Valeur |
|---|---|
| Coque joueur / ennemi | 30 / 24 |
| Canons du joueur | Boulets et chaînes |
| Canons ennemis | Boulets et chaînes |
| Canon à boulets | 2 dégâts coque, 1 dégât salle, 12 s |
| Canon à chaînes | 1 dégât coque, 2 dégâts salle, 14 s |
| Esquive | 10 %, +10 % barre occupée, +10 % voiles occupées |
| Chance par impact | Feu 30 %, brèche 40 % (pas de brèche sur le pont) |
| Dégâts aux marins de la salle | 25 PV |
| Résistance d'une salle | 2 points (batterie 3), hors service à 0 |
| Feu dans une salle | -1 salle et -1 coque toutes les 10 s, s'éteint seul après 30 s |
| Réparer 1 point / brèche / feu | 4 s / 6 s / 4 s |
| Atelier occupé | Réparations 50 % plus rapides |
| Brèche | +8 % d'eau par seconde dans la salle |
| Pompe occupée | -14 % par seconde, répartis sur les salles inondées |
| Noyade / feu | -3 PV/s / -2 PV/s |
| Cale pleine | -1 coque toutes les 2,5 s |
| Infirmerie | +4 PV/s |
| Fuite | 40 s, barre et voiles occupées |

**Critères de réussite** : règles comprises sans explication longue, au moins un choix difficile
par combat, combat lisible sur téléphone malgré l'étage caché, envie de relancer.

## 10. Graphismes

- **Texture 1, personnages** : 512×512, images de 16×16, 5 à 6 images par animation simple.
- **Texture 2, décor** : 1024×1024, navires, mer, icônes, interface et police.
- Changement de palette et accessoires superposés pour varier les marins.
- Shaders pour l'eau, les lanternes et le brouillard. Particules pour fumée, éclats et écume.
- Palette unique pour tout le jeu, mise à l'échelle en pixels entiers.
- Ressources CC0 de préférence. Source et licence de chacune notées dans le dépôt.
- Le prototype utilise des formes simples.

## 11. Technique

- TypeScript, Phaser, Vite. Installable sur mobile comme application web.
- **Simulation séparée de l'affichage** : pas de temps fixe et hasard reproductible,
  pour tester et équilibrer des combats sans interface.
- Navires, salles, canons, animaux, races et événements décrits dans des fichiers de données.
- Sauvegarde locale automatique à chaque point de la carte.
- Plus tard si besoin : Capacitor pour les stores, Electron pour Steam.

## 12. Étapes

1. Prototype d'un combat (section 9).
2. Maîtrise, races, nouveaux canons et talisman.
3. Carte, événements, ports et sauvegarde.
4. Volière, abordage et salles rares.
5. Boss et partie complète.
6. Graphismes définitifs, son, équilibrage et déblocages.

## 13. Mesures d'équilibrage du prototype

`npm run equilibrage` simule 300 combats par stratégie, joués par un automate.

| Stratégie | Victoires | Durée médiane |
|---|---|---|
| Équipage actif, vise la batterie | 94 % | 126 s |
| Équipage actif, vise la pompe (couler) | 77 % | 102 s |
| Équipage actif, cibles au hasard | 60 % | 142 s |
| Équipage immobile, vise la batterie | 62 % | 115 s |
| Ne tire jamais | 0 % | 103 s |

Ces chiffres comparent des stratégies entre elles, ils ne disent pas si le combat est amusant.

## 14. Questions ouvertes

- Quels navires de départ à débloquer ?
- Le combat est-il assez tendu pour un joueur humain ? Viser la batterie reste-t-il trop fort ?
