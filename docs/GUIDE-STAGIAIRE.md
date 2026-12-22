# Guide de prise en main

## Première heure

1. `npm install`, puis `npm run dev`. Ouvrez la démonstration et menez la coversheet SSA jusqu'à Word.
2. Dans Bibliothèque, téléchargez le classeur et ouvrez-le dans Excel. Changez un texte, rechargez-le.
3. `npm run check` : types, tests et contrôle des données. Tout doit être vert avant chaque envoi.

**La règle qui passe avant toutes les autres :** le dépôt est public. Aucun texte, référence, nom de
personne, numéro de CRI ou nom de standard réel n'y entre, même dans un test, un commentaire ou un
message de commit. Pour vérifier l'outil sur un vrai document, faites-le dans l'application ouverte
sur votre poste, sans rien copier ici. Créez un fichier `.data-denylist` (ignoré par git) avec les
termes internes à surveiller, un par ligne : `npm run check:data` les cherchera partout.

## Vocabulaire

- **ACP** : plan de certification. Son tableau relie chaque exigence aux documents qui y répondent.
- **Document de certification** : SSA, rapport d'essais, etc. L'outil le désigne par son sigle.
- **Coversheet** : document court joint à un document de certification. Elle dit comment ce document
  répond à chaque exigence.
- **MoC** : moyen de conformité, numéroté de 0 à 9 (essai en laboratoire, analyse, etc.).
- **CRI** : fiche qui fixe l'interprétation d'une exigence. Ses appendices comptent : l'appendice 1 et
  l'appendice 3 d'un même CRI donnent deux justifications différentes.
- **Bloc** : dans une coversheet, un titre (une ou plusieurs exigences) et sa justification.
- **Repère** : `§x.x` dans un texte, le chapitre qui reste à pointer.

## Organisation du code

`lib/` porte toutes les règles, sans React, testées. `components/` affiche. `app/` ne fait qu'héberger.

| Fichier | Rôle |
| --- | --- |
| `lib/requirements.ts` | Reconnaît et compare les exigences. **Le plus délicat** : lisez ses tests avant |
| `lib/placeholders.ts` | Repères, rappels et valeurs communes dans un texte |
| `lib/templates.ts` | Bibliothèque de blocs, et choix du bloc selon les exigences cochées |
| `lib/workbook.ts`, `workbook-export.ts` | Classeur Excel, lecture et écriture |
| `lib/campaign.ts` | Coversheets en cours, textes montés, points ouverts, avancement |
| `lib/coverage.ts` | Couverture par couple (exigence, document) |
| `lib/chapters.ts`, `chapter-search.ts` | Chapitres d'un PDF, et classement selon une phrase |
| `lib/coversheet-import.ts` | Ancienne coversheet vers lignes de classeur |
| `lib/coversheet.ts`, `docx.ts` | Document produit, puis Markdown et Word |
| `lib/pdf.ts` | Lecture et affichage des PDF, avec repli pour les vieux navigateurs |
| `lib/demo-library.ts`, `scripts/make-fixtures.mjs` | Toutes les données fictives |
| `components/use-work.ts` | État de l'application et enregistrement automatique |
| `components/workshop.tsx`, `paper.tsx`, `document-pane.tsx` | L'atelier de rédaction |

Un bloc est identifié par son document et par `requirementKey` de ses exigences : numéro,
amendement et appendices compris. Presque tout le reste en découle.

## Pièges connus

- **`lib/pdf.ts`** : l'ordre des étapes compte. pdf.js garde en mémoire un premier échec. Après une
  modification, lancez `npm run smoke` avec `--legacy` et avec `--no-worker`.
- **Expressions régulières** : pas de `(?<=…)`. Safari avant 16.4 refuse de charger tout le fichier.
- **Données enregistrées** : un utilisateur peut avoir en mémoire le format d'une ancienne version.
  Toute lecture passe par `coerceLibrary` ou `coerceCampaign`. Ajoutez vos champs comme facultatifs.
- **Version autonome** : pas de `fetch` d'un fichier voisin. Passez par `embedded()`.

## Par où commencer

Dans cet ordre, parce que chaque étape dépend de la précédente :

1. **Mesurer sur de vrais documents, sur votre poste.** Reprenez cinq anciennes coversheets de sigles
   différents. Notez les blocs mal séparés et les exigences mal lues. Chaque défaut devient un test,
   avec des références inventées de même forme.
2. **Remplir le classeur avec l'équipe**, puis chronométrer une coversheet avec et sans l'outil.
3. **Le gabarit Word officiel.** L'export utilise des styles standards. Il reste à reprendre la page
   de garde du gabarit de l'équipe.
4. **Mieux proposer les chapitres.** La recherche compare des mots. Elle ne rapproche pas deux
   formulations différentes. `ChapterScorer` dans `lib/chapter-search.ts` est le point d'entrée prévu
   pour une autre méthode. Constituez d'abord un jeu de réponses attendues pour pouvoir comparer.
5. **Lire le tableau de l'ACP avec ses documents.** Aujourd'hui l'outil relève les exigences et les
   MoC, et le document attendu se saisit dans la feuille « Plan ACP ».

## Questions à poser à l'équipe

- Couvrir un paragraphe entier (25.671) vaut-il pour ses alinéas (25.671(a)) ? L'outil le signale
  sans trancher.
- Faut-il empêcher l'export d'une coversheet incomplète ? Aujourd'hui il est permis, marqué DRAFT.
- Un texte d'AMC doit-il compter comme une ligne du plan ? Aujourd'hui il est montré, non coché.
