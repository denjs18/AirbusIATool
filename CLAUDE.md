# Consignes pour ce dépôt

- **Dépôt public : aucune donnée réelle**, ni dans le code, ni dans les tests, les commentaires ou les
  messages de commit (textes de coversheets, références de documents, noms de personnes, numéros de
  CRI, noms de standards). Tout exemple est inventé : avion « Heron HX-90 », CRI « ZZ-101 ».
- Lancer `npm run check` avant chaque commit. Après un changement d'interface ou de `lib/pdf.ts`,
  lancer aussi `npm run smoke` (voir l'en-tête de `scripts/smoke.mjs`).
- Les règles vont dans `lib/`, sans React et avec un test. `components/` ne fait qu'afficher.
- L'outil ne rédige rien et n'appelle aucun service extérieur. Un trou est toujours visible ; le rappel
  `[5.4]` d'un repère ne doit jamais sortir dans un document produit.
- Interface en français accentué. Documents produits en anglais.
- Pas de lookbehind `(?<=…)` : Safari avant 16.4 ne charge plus le fichier.
- Peu de dépendances : chacune doit être validée par l'IT.
- Architecture et pièges : `docs/GUIDE-STAGIAIRE.md`.
