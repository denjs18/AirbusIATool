# Coversheets de certification

Outil d'aide à la rédaction des coversheets de certification. Il remet en place les textes déjà
écrits par l'équipe, ouvre le document joint à côté et aide à retrouver les chapitres à citer.

**Ce dépôt est public et ne contient que des données inventées.** L'avion « Heron HX-90 », les
références et les textes d'exemple n'existent pas. Aucun document réel ne doit y entrer.

## Essayer

```bash
npm install
npm run dev            # http://localhost:3000, puis « Essayer avec des données fictives »
```

Ou, sans rien installer sur le poste d'arrivée :

```bash
npm run build:single   # dist/coversheets.html, à ouvrir d'un double-clic
```

## Ce que fait l'outil

1. **Le classeur Excel de l'équipe** contient les textes : une ligne par exigence, ou par groupe
   d'exigences traité ensemble, pour un document de certification. L'outil le lit, l'enrichit et
   le rend sous la même forme. On peut le remplir à partir d'anciennes coversheets en PDF.
2. **Une coversheet par document de certification.** On coche les exigences, les textes se placent.
3. **Les chapitres se pointent dans la phrase**, document joint ouvert à côté. L'outil propose les
   chapitres qui partagent le plus de mots avec la phrase, et rappelle celui de l'édition précédente.
4. **L'export Word** est en anglais. Incomplet, il porte la mention DRAFT et ses trous sont surlignés.
5. **La couverture** compare le travail en cours au plan de certification (ACP).
6. **En fin de campagne**, le classeur enrichi garde les textes corrigés et les nouveaux chapitres.

### Écriture dans le classeur

| Dans le texte | Signification |
| --- | --- |
| `§x.x` | chapitre à pointer |
| `§x.x[5.4]` | le même, qui était au §5.4 à l'édition précédente |
| `chapter x.x[3]` | même chose quand la phrase écrit « chapter » |
| `{standard}` | valeur commune à la campagne, saisie une fois |
| `ref. [2] §x.x` | chapitre du deuxième document joint |

## Principes

- **Rien ne sort du poste.** Pas de serveur, pas de base de données, pas de service extérieur.
- **L'outil n'écrit jamais à la place du rédacteur.** Il n'utilise pas d'IA générative. Une même
  entrée donne toujours le même résultat.
- **Aucun trou ne passe inaperçu.** Un chapitre non pointé, une valeur absente ou une ligne de
  classeur illisible est toujours signalé. L'ancien numéro de chapitre ne sort jamais dans le document.

L'outil aide à rédiger. Il ne démontre pas la conformité et ne remplace pas la relecture d'un
ingénieur de certification.

## Pour aller plus loin

- [docs/GUIDE-STAGIAIRE.md](docs/GUIDE-STAGIAIRE.md) : comprendre le code et savoir par où commencer
- [docs/RAPPORT.md](docs/RAPPORT.md) : état des lieux, corrections faites, limites, suite proposée
- [DEPLOIEMENT.md](DEPLOIEMENT.md) : les trois façons de mettre l'outil à disposition
