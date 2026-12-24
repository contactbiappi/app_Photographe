# La Pellicule

Jeu de questions photo à trois choix, à jouer dans le navigateur.

## Modes

- **Solo** : Philippe doit atteindre la case 30 en un minimum de questions. Les bonnes réponses d'affilée dans un même thème valent 1, 2 puis 3 cases. La troisième donne un bonus et ferme le thème. Deux échelles (2 → 22 et 11 → 29) se montent avec 3 bonnes réponses de suite.
- **Quiz** : les mêmes questions pour tous, chacun sur son téléphone, 30 secondes pour valider, 1 point par bonne réponse. Seul ou à plusieurs.

Jokers du solo (un de chaque) : Trépied (l'erreur ne casse pas la série) et Autre question.

## Les cartes

Elles sont dans `data/cartes.enc.json`, chiffrées, au format de l’appli Déclic. La phrase secrète est demandée une fois sur l’appareil qui crée la partie ; les invités n’ont rien à saisir. Les catégories reprises sont listées dans `js/database.js`.


## Mettre en ligne

Sur GitHub : envoyer le dossier dans un dépôt, puis **Settings > Pages > Deploy from a branch > main / (root)**. Aucune compilation.

## Jouer à plusieurs téléphones

L'appareil qui crée la partie la garde : son écran doit rester ouvert. Les téléphones se relient à lui par le service public [PeerJS](https://peerjs.com), sans compte. Une connexion Internet est nécessaire. Sur certains réseaux (4G, Wi-Fi d'entreprise), la liaison peut échouer : mettre alors tout le monde sur le même Wi-Fi.

## Développement

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

```powershell
node --test tests/engine.test.mjs
```

```powershell
node tests/simulate.mjs
```
