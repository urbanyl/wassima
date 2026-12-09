# وسيمة Wassima

Wassima est un site statique pour écouter, lire et étudier le Coran. Pas de serveur, pas de clé d'API, pas d'étape de compilation : HTML, CSS et JavaScript (modules ES), hébergés sur GitHub Pages.

## Fonctions

- **Lecture** : les 114 sourates en texte uthmani, avec une traduction principale et une seconde langue au choix parmi plus de 490 éditions (plus de 90 langues).
- **Écoute** : récitation verset par verset (24 récitateurs) avec suivi du verset en cours, répétition, et plus de 170 radios de récitation en direct.
- **Analyse des mots** : un clic sur un mot arabe affiche sa racine, son lemme, sa nature, sa prononciation, le nombre d'occurrences et sa traduction mot à mot dans la langue de la traduction choisie (données de Quran.com, complétées par Google Traduction pour les langues qu'il ne couvre pas, dont le français).
- **Tafsir** : Ibn Kathir, Muyassar, As-Sa'di, At-Tabari, Al-Qurtubi et d'autres, verset par verset.
- **Recherche** :
  - *Mot arabe* : mot exact, début de mot ou sous-chaîne, avec ou sans voyelles. Les expressions sont gérées (« يا أيها الذين آمنوا » donne 89 versets).
  - *Racine* : en arabe (`رحم`, `ر ح م`) ou en translittération Buckwalter (`rHm`). Chaque racine a sa page : lemmes dérivés, répartition sur les 114 sourates, tous les versets avec le mot surligné.
  - *Lemme* : forme de dictionnaire.
  - *Traduction* : recherche exacte dans n'importe quelle traduction, accents ignorés ou non, mot entier ou non.
  - *Sens* : recherche multilingue de Quran.com.
- Barre de recherche rapide : `2:255`, `18`, `Al-Kahf`, un mot arabe ou un mot français.

## Sources

Chaque donnée essentielle a au moins une source de secours. La page **API** du site teste chaque source en direct.

| Source | Rôle |
| --- | --- |
| [AlQuran.cloud](https://alquran.cloud/api) | Texte uthmani, audio verset par verset, secours des traductions |
| [Quran.com API v4](https://api-docs.quran.com) | Liste des sourates, mot à mot, tafsirs, recherche par le sens, secours du texte |
| [fawazahmed0/quran-api](https://github.com/fawazahmed0/quran-api) (jsDelivr, miroir GitHub) | Plus de 490 traductions |
| [mp3quran.net](https://mp3quran.net/api) | Radios en direct |
| Google Traduction | Mot à mot en français et dans les autres langues absentes de Quran.com |
| [EveryAyah](https://everyayah.com) | Audio de secours |
| `data/` (ce dépôt) | Racines, lemmes et morphologie, tirés du Quranic Arabic Corpus |

## API statique

Les fichiers de `data/` sont servis tels quels par GitHub Pages et peuvent être utilisés par d'autres projets :

- `data/roots.json` : `{ racine: { n: occurrences, l: { lemme: n }, v: "s:v:m s:v:m …" } }` (1 651 racines)
- `data/lemmas.json` : `{ lemme: { r: racine, p: nature, v: "s:v:m …" } }` (4 769 lemmes)
- `data/morph/{1..114}.json` : `{ verset: [[forme, racine, lemme, nature], …] }` (77 429 mots)

Pour les régénérer :

```sh
curl -o scripts/quran-morphology.txt https://raw.githubusercontent.com/mustafa0x/quran-morphology/master/quran-morphology.txt
python scripts/build_morphology.py
```

## Lancer en local

```sh
python scripts/dev_server.py 8766
```

puis ouvrir http://localhost:8766.

## Licences

- Code : GPL-3.0 (voir `LICENSE`).
- Morphologie (`data/`) : dérivée du [Quranic Arabic Corpus](https://corpus.quran.com) de Kais Dukes, GNU GPL.
- Texte coranique : [Tanzil Project](https://tanzil.net), CC BY 3.0.
- Traductions, récitations et tafsirs : propriété de leurs auteurs, chargés depuis les API citées.
