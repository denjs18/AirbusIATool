/**
 * Parcours complet dans un vrai navigateur.
 *
 *   node scripts/smoke.mjs                          http://localhost:3000
 *   node scripts/smoke.mjs http://localhost:3210    une autre adresse
 *   node scripts/smoke.mjs dist/coversheets.html    la version autonome
 *
 * Options :
 *   --phone       écran d'un téléphone
 *   --legacy      navigateur sans Promise.withResolvers (iPhone avant iOS 17.4)
 *   --no-worker   navigateur sans worker de module (iPhone avant iOS 15)
 *
 * Demande Playwright (npm install --no-save playwright), absent des dépendances
 * parce qu'il télécharge un navigateur entier.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium, devices } = createRequire(import.meta.url)("playwright");
const flags = process.argv.slice(2);
const has = (flag) => flags.includes(flag);
const target = flags.find((arg) => !arg.startsWith("--")) ?? "http://localhost:3000";
const single = existsSync(target);
const url = single ? pathToFileURL(resolve(target)).href : target;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const context = await browser.newContext({
  ...(has("--phone") ? devices["iPhone 13"] : { viewport: { width: 1440, height: 900 } }),
  acceptDownloads: true,
});
const page = await context.newPage();
page.setDefaultTimeout(15000);

const errors = [];
const requests = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(e.message));
page.on("request", (r) => requests.push(r.url()));

if (has("--legacy")) {
  await page.addInitScript(() => {
    delete Promise.withResolvers;
  });
}
if (has("--no-worker")) {
  await page.addInitScript(() => {
    const Original = window.Worker;
    window.Worker = function (source, options) {
      if (options?.type === "module") throw new Error("simulation");
      return new Original(source, options);
    };
  });
  await page.route("**/pdf.worker.min.mjs", (route) => route.abort());
}

const button = (name) => page.getByRole("button", { name });
const step = (text) => console.log(`  ok  ${text}`);
async function download(name) {
  const [file] = await Promise.all([page.waitForEvent("download"), button(name).click()]);
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()), path: await file.path() };
}

if (!single) {
  const blocked = await context.newPage();
  await blocked.route(/\/_next\/.*\.js/, (route) => route.abort());
  await blocked.goto(url);
  await blocked.getByText("ne finit pas de s'ouvrir").waitFor({ timeout: 12000 });
  await blocked.close();
  step("fichier bloqué : la page le dit");
}

await page.goto(url);
await button("Essayer avec des données fictives").click();
assert.equal(await page.locator(".card").count(), 2);
step("démonstration ouverte");

// Lecture de l'ACP et ajout au plan.
await button("Plan et couverture").click();
await button("Exemple fictif").click();
await page.locator(".pick-list li").first().waitFor();
assert.ok((await page.locator(".pick-list li").count()) >= 12);
await button("Fermer").last().click();
assert.match((await download("Exporter en Excel")).name, /\.xlsx$/);
step("ACP lu, couverture exportée");

// Reprise d'une ancienne coversheet.
await button("Bibliothèque").click();
await button("Exemple fictif").click();
await button("Ajouter 2 blocs").click();
await page.getByRole("heading", { name: "BAN" }).waitFor();
const workbook = await download("Télécharger le classeur");
step("ancienne coversheet reprise dans la bibliothèque");

// Rédaction avec le document joint.
await button("Campagne").click();
await page.locator(".card-main").first().click();
await button(/^Pointer/).click();
if (has("--phone")) await page.locator(".pane").waitFor();
await button("Ouvrir le document fictif").click();
await page.locator(".pdf-mark").waitFor({ state: "attached" });
const drawn = await page.locator(".pdf-page canvas").evaluate((canvas) => {
  const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
  return data.some((value, i) => i % 4 === 0 && value < 100);
});
assert.ok(drawn, "la page du PDF est restée blanche");
step("document joint affiché, chapitre surligné");

await page.locator(".gap input:focus").waitFor();
for (let guard = 0; guard < 20 && (await page.locator('.gap[data-state="open"]').count()); guard += 1) {
  await button(/^Citer/).first().click();
}
assert.equal(await page.locator('.gap[data-state="open"]').count(), 0);
assert.equal(await page.locator('.gap[data-state="unknown"]').count(), 0);
step("tous les chapitres pointés");

await button(/Export$/).click();
await page.getByText("Rien ne manque").waitFor();
const word = await download("Télécharger en Word");
assert.equal(word.name, "HX90-CVS-27-004_Iss2.docx");
const content = word.bytes.toString("utf8");
assert.ok(content.includes("§3.2") && !content.includes("DRAFT") && !content.includes("x.x"));
step("coversheet complète exportée en Word");

// Le travail survit à un rechargement, et le classeur se recharge.
await page.reload();
await page.getByText("Prête à exporter").waitFor();
step("travail retrouvé après rechargement");
await page.locator('input[type="file"]').first().setInputFiles({
  name: "classeur.xlsx",
  mimeType: "application/octet-stream",
  buffer: workbook.bytes,
});
await page.getByText("13 blocs lus").waitFor();
step("classeur téléchargé puis rechargé");

const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
assert.ok(overflow <= 0, `débordement horizontal de ${overflow} px`);
const origin = single ? "file:" : new URL(url).origin;
const outside = requests.filter((r) => !r.startsWith(origin) && !/^(blob|data):/.test(r));
assert.deepEqual(outside, [], "aucune requête ne doit sortir");
const unexpected = errors.filter((e) => !(has("--no-worker") && /ERR_FAILED/.test(e)));
assert.deepEqual(unexpected, []);
step("aucune erreur, aucune requête vers l'extérieur");

await browser.close();
