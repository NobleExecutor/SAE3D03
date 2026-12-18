# Arbre vivant des builds

Dans [Deadlock](https://store.steampowered.com/app/1422450/Deadlock/), le jeu de Valve, chaque joueur choisit l'ordre dans lequel il améliore les quatre capacités de son héros. Ce site transforme ces choix en arbre : le tronc se divise à chaque point dépensé, les ordres les plus joués forment de grosses branches, et ceux qui font perdre se fanent.

Projet de BUT MMI (SAE3D03) : traiter et afficher des données structurées de façon originale et artistique.

## Lire l'arbre

L'arbre se lit de bas en haut, un niveau par point d'amélioration, jusqu'à 16 points.

| Ce qu'on voit | Ce que ça veut dire |
|---|---|
| Épaisseur d'une branche | Part des parties jouées à ce niveau |
| Couleur, du rouge au vert | Taux de victoire comparé à la moyenne du niveau, de −3 à +3 points |
| Branche terne qui retombe | Taux de victoire faible : au moins 1 point sous la moyenne du niveau |
| Icône ronde | Capacité améliorée à ce point |
| Branche qui monte jusqu'en haut | Un des 4 ordres complets les plus joués |
| Rameau court | Variante jouée, puis abandonnée en route par une partie des joueurs |

La couleur compare chaque branche à son propre niveau, et non à 50 %. Les parties qui vont jusqu'à 16 points sont une minorité et ont un taux de victoire plus élevé : avec une échelle fixe, tout le haut de l'arbre serait vert.

## Fonctionnalités

- Grille de tous les héros jouables, avec recherche par nom ou par tag.
- Page par héros : modèle 3D, histoire, capacités et statistiques globales.
- Arbre dessiné en SVG, qui pousse du tronc vers les feuilles avant que ses branches faibles ne flétrissent.
- Clic sur une branche : séquence complète, taux de victoire, parties, joueurs, KDA, temps du build et de l'ultime.
- Utilisable sur mobile. Les branches se sélectionnent aussi au clavier (Tab, puis Entrée), et l'arbre s'affiche sans animation si le système demande de les réduire.

## Lancer le projet

Il n'y a rien à installer ni à compiler. Il faut une connexion internet et un serveur local, par exemple :

```bash
python3 -m http.server 5500
```

Le site est alors sur <http://localhost:5500>. L'extension Live Server de VS Code convient aussi.

## Technique

Le site est en HTML, CSS et JavaScript natifs, sans framework. Deux composants viennent d'un CDN : [`<model-viewer>`](https://modelviewer.dev/) pour les modèles 3D et [ldrs](https://uiball.com/ldrs/) pour l'animation de chargement.

Les données viennent de [deadlock-api.com](https://deadlock-api.com/), une API communautaire. Elle renvoie chaque ordre d'amélioration joué, avec ses victoires, ses défaites et ses parties. Le site regroupe les ordres qui commencent de la même façon, additionne leurs statistiques, puis ne garde que les branches assez jouées pour être lisibles. Seuls les ordres comptant au moins 100 parties sont demandés. Les réponses sont mises en cache pour ménager l'API.

```text
index.html              page unique : grille des héros et vue héros
css/                    polices et styles
js/
├── api.js              appels à l'API, cache, chargement
├── render.js           grille des héros et recherche
├── hero.js             données d'un héros
├── tree.js             calcul de l'arbre, sans affichage
├── tree-svg.js         dessin de l'arbre en SVG
├── tree-animation.js   pousse et flétrissement
├── tree-selection.js   sélection d'une branche et carte de statistiques
├── heroView.js         vue héros
└── main.js             navigation entre la grille et un héros (#hero-79)
tools/                  export des modèles 3D et page de contrôle de l'arbre
```

Le dossier `tools/` ne sert pas au site : il contient les outils de développement, présentés dans [tools/README.md](tools/README.md).

## Crédits

- Données, images et modèles 3D : [deadlock-api.com](https://deadlock-api.com/).
- Deadlock, ses personnages, ses visuels et ses polices (ValveOccult, ValvePulp) appartiennent à Valve. Ce projet étudiant n'est ni affilié à Valve ni approuvé par elle.
- Texte courant : [IBM Plex Sans](https://fonts.google.com/specimen/IBM+Plex+Sans).
