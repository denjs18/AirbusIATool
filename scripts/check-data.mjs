/**
 * Garde-fou : le dépôt est public, aucun document réel ne doit y entrer.
 *
 *  - tout document bureautique suivi par git est refusé, sauf les PDF fictifs
 *    que scripts/make-fixtures.mjs régénère ;
 *  - les mots interdits listés dans .data-denylist (un par ligne, fichier local
 *    non suivi) sont cherchés partout. La liste reste hors du dépôt : la
 *    publier reviendrait à publier ce qu'elle protège.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const tracked = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" })
  .split("\0")
  .filter((file) => file && existsSync(file));
const generated = [...readFileSync("scripts/make-fixtures.mjs", "utf8").matchAll(/writePdf\("([^"]+)"/g)].map(
  ([, name]) => `public/fixtures/${name}`,
);

const problems = tracked
  .filter((file) => /\.(pdf|docx?|xlsx?|pptx?|msg|eml)$/i.test(file) && !generated.includes(file))
  .map((file) => `${file} : document bureautique non généré par scripts/make-fixtures.mjs`);

const words = existsSync(".data-denylist")
  ? readFileSync(".data-denylist", "utf8").split("\n").map((w) => w.trim().toLowerCase()).filter(Boolean)
  : [];
for (const file of tracked.filter((f) => !/\.pdf$|package-lock\.json$/.test(f))) {
  const content = readFileSync(file, "utf8").toLowerCase();
  for (const word of words) if (content.includes(word)) problems.push(`${file} : contient un terme de .data-denylist`);
}

if (problems.length) {
  console.error(`Données à retirer du dépôt :\n- ${[...new Set(problems)].join("\n- ")}`);
  process.exit(1);
}
console.log(`${tracked.length} fichiers vérifiés, ${words.length} termes interdits cherchés : rien à signaler.`);
