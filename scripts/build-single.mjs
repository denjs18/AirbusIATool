/**
 * Construit dist/coversheets.html : l'application entière dans un seul fichier.
 *
 * Il s'ouvre par double-clic, sans installation, sans serveur et sans réseau.
 * Une page ouverte ainsi n'a pas le droit de lire les fichiers voisins : le
 * lecteur PDF, les styles et les documents fictifs sont donc écrits dedans.
 */
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const shared = {
  bundle: true,
  write: false,
  minify: true,
  target: ["chrome90", "firefox90", "safari14.1"],
  legalComments: "none",
  logLevel: "error",
};
const text = (result) => result.outputFiles[0].text;

const [app, worker, css] = await Promise.all([
  build({
    ...shared,
    format: "iife",
    jsx: "automatic",
    alias: { "@": process.cwd() },
    define: { "process.env.NODE_ENV": '"production"' },
    stdin: {
      loader: "tsx",
      resolveDir: process.cwd(),
      contents: `
        import { createRoot } from "react-dom/client";
        import App from "@/components/app";
        createRoot(document.getElementById("root")).render(<App />);`,
    },
  }).then(text),
  // Le lecteur PDF tourne en tâche de fond, comme module : sous une autre forme
  // pdf.js ne le reconnaît pas.
  build({ ...shared, format: "esm", entryPoints: ["pdfjs-dist/legacy/build/pdf.worker.mjs"] }).then(text),
  build({ ...shared, bundle: false, entryPoints: ["app/globals.css"] }).then(text),
]);

const files = Object.fromEntries(
  readdirSync("public/fixtures")
    .filter((name) => name.endsWith(".pdf"))
    .map((name) => [name, readFileSync(`public/fixtures/${name}`).toString("base64")]),
);

/** Une balise fermante dans du code couperait la page en deux. */
const inline = (code) => code.replace(/<\/(script|style)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");

const assets = `
(() => {
  const files = ${JSON.stringify(files)};
  const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  let url;
  globalThis.__EMBEDDED_ASSETS__ = {
    workerUrl: () => (url ??= URL.createObjectURL(
      new Blob([document.getElementById("pdf-worker").textContent.replaceAll("<\\\\/", "</")], { type: "text/javascript" }))),
    file: (name) => files[name] && bytes(files[name]).buffer,
  };
})();`;

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<!-- Aucune connexion n'est permise : le navigateur lui-même bloque tout envoi. -->
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob: data:; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; connect-src blob: data:; form-action 'none'; base-uri 'none'">
<title>Coversheets de certification ${version}</title>
<style>${inline(css)}</style>
</head>
<body>
<div id="root"></div>
<script type="text/plain" id="pdf-worker">${inline(worker)}</script>
<script>${inline(assets)}</script>
<script>${inline(app)}</script>
</body>
</html>
`;

mkdirSync("dist", { recursive: true });
writeFileSync("dist/coversheets.html", html);
const sha = createHash("sha256").update(html).digest("hex");
writeFileSync("dist/coversheets.html.sha256", `${sha}  coversheets.html\n`);
console.log(`dist/coversheets.html : ${(html.length / 1e6).toFixed(1)} Mo\nsha256 ${sha}`);
