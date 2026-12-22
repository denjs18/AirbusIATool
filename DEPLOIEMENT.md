# Mettre l'outil à disposition

| Mode | Commande | Pour quoi |
| --- | --- | --- |
| Un seul fichier | `npm run build:single` | Essai sur un poste, sans installation ni réseau |
| Fichiers statiques | `npm run build:static` | Serveur de fichiers interne |
| Vercel | automatique | Démonstration à distance, **données fictives uniquement** |

## Un seul fichier

`dist/coversheets.html` (3,5 Mo) contient toute l'application et s'ouvre d'un double-clic. Sa
politique de sécurité interdit toute connexion : le navigateur lui-même bloquerait un envoi.
L'empreinte SHA-256 est écrite à côté, pour vérifier que le fichier n'a pas changé.

À savoir :
- le travail est gardé par le navigateur, pour ce fichier à cet emplacement. Avant de déplacer le
  fichier ou de changer de poste, utilisez « Enregistrer » puis « Ouvrir » ;
- certains postes d'entreprise bloquent l'ouverture de pages HTML locales : c'est à vérifier avec l'IT.

## Fichiers statiques

`out/` ne contient que des fichiers inertes. N'importe quel serveur de fichiers convient. Il n'y a
ni variable d'environnement, ni secret, ni base de données.

Pour l'IT : aucun document n'est transmis au serveur, qui ne voit que le chargement de la page. Le
contenu servi peut être relu et figé. Ce serveur devrait poser les mêmes en-têtes de sécurité que
`next.config.ts`, car un export statique ne peut pas les poser lui-même.

## Vercel

La page est servie par un tiers, et celui qui contrôle le déploiement peut changer le code servi.
C'est acceptable pour une démonstration, pas pour des documents réels.

## Avant chaque mise à disposition

```bash
npm run check
npm run build && npm run build:single
npm start &
npm install --no-save playwright && npx playwright install chromium
npm run smoke
npm run smoke -- dist/coversheets.html
npm run smoke -- --phone
```
