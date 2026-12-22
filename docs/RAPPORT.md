# Rapport de reprise, version 1.0

Décembre 2026. L'application a été relue en entier, corrigée et réorganisée.

## En bref

L'ancienne version était un prototype à cinq onglets. Elle montait des textes, mais il fallait
naviguer entre des écrans techniques, retaper des informations et finir le travail hors de l'outil.
La version 1.0 suit le travail réel : une campagne, des coversheets, un atelier où l'on rédige avec
le document joint sous les yeux, et un export Word.

## Défauts corrigés

| Défaut | Conséquence | Correction |
| --- | --- | --- |
| Appendices et amendements ignorés dans l'identité d'un bloc | Un texte en remplaçait un autre sans avertir | Ils font partie de l'identité du bloc |
| Amendement attribué aussi à l'exigence précédente | Citation fausse dans la coversheet | Chaque amendement reste avec sa référence |
| Deux blocs partageant une exigence | Le second n'apparaissait jamais | Les deux s'appliquent |
| Phrase coupée après « ref. » | Mauvaise proposition de chapitre | Découpage corrigé |
| Titres d'appendices et sommaires mal lus | Chapitres manquants ou en double | Lecture des titres réécrite |
| Libellé du MoC 7 erroné | Information fausse à l'écran | Corrigé |
| Bibliothèque PDF avec une faille critique | Un PDF piégé pouvait exécuter du code | Mise à jour ; 0 vulnérabilité connue, contre 13 |
| Export en Markdown seul, avec des notes en français | Livrable à refaire à la main | Word en anglais |
| Une seule coversheet à la fois | Travail perdu en changeant de document | Campagne enregistrée en continu |

## Ce qui est nouveau

- **Atelier plein écran** : les chapitres se saisissent dans la phrase, la page du PDF s'affiche à
  côté, le titre du chapitre est surligné.
- **Export Word**, avec mention DRAFT et trous surlignés tant que tout n'est pas rempli.
- **Reprise d'anciennes coversheets** : un PDF devient des lignes de classeur, à relire.
- **Valeurs communes** : le nom du standard se saisit une seule fois.
- **Classeur enrichi en fin de campagne** : les chapitres pointés servent de rappel à la suivante.
- **Couverture** par exigence et par document, calculée sur le travail en cours. L'ancien module
  demandait un registre que personne ne tenait.
- **Version en un seul fichier**, qui s'ouvre d'un double-clic et ne peut rien envoyer.

## Ce qui a été retiré

Le contrôle de cohérence des renvois est devenu un contrôle immédiat dans l'atelier : un chapitre
absent du document passe en rouge. L'onglet, le registre JSON et l'export CSV ont disparu.

## Vérifications

- 145 tests automatiques sur les règles.
- Un parcours complet dans un navigateur, de l'ouverture à l'export Word, réussi dans six
  configurations : ordinateur, téléphone, anciens iPhone simulés, version en ligne et version autonome.
- Un plan fictif de 100 pages est lu en une seconde environ sur la machine de test.
- Fichiers Word et Excel relus avec des logiciels tiers (LibreOffice, python-docx, openpyxl).

Non vérifié : un vrai iPhone, Microsoft Word lui-même, et le gabarit officiel de l'équipe.

## Limites

- La recherche de chapitre compare des mots. Deux formulations différentes d'une même idée ne se
  rapprochent pas.
- Un PDF numérisé s'affiche, mais son texte n'est pas lu. L'outil le signale.
- La reprise d'anciennes coversheets reste à relire : une mise en page inhabituelle peut mal se découper.
- Le document attendu pour chaque exigence se saisit dans la feuille « Plan ACP ».
- Une seule personne travaille sur une campagne à la fois ; l'échange passe par un fichier.

## Suite proposée

Voir « Par où commencer » dans [GUIDE-STAGIAIRE.md](GUIDE-STAGIAIRE.md). La priorité est de mesurer
l'outil sur de vrais documents, sur un poste autorisé, avant d'ajouter des fonctions.
