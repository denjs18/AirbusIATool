import type { NextConfig } from "next";

/**
 * L'application n'a aucune route serveur : tout le traitement documentaire se
 * fait dans le navigateur (voir lib/pdf.ts). Elle peut donc etre construite de
 * deux facons :
 *
 *  - build standard, pour un hebergement de type Vercel ;
 *  - export statique (STATIC_EXPORT=1), qui produit un dossier out/ de fichiers
 *    inertes, servable depuis n'importe quel serveur de fichiers interne, voire
 *    ouvrable derriere un simple serveur statique local.
 *
 * Le second mode est celui a presenter a l'IT : il n'y a alors aucun serveur
 * applicatif, donc aucun endroit ou un document pourrait transiter ou etre
 * stocke.
 */
const headers = [
  {
    key: "Content-Security-Policy",
    // connect-src : la page ne peut rien envoyer ailleurs qu'a son propre site.
    value:
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' data: blob:; worker-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data: blob:; connect-src 'self' data: blob:; form-action 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // L'export statique n'a pas de serveur pour poser des en-tetes, et le serveur
  // de developpement a besoin d'evaluer du code.
  ...(process.env.STATIC_EXPORT === "1"
    ? { output: "export" as const }
    : process.env.NODE_ENV === "production"
      ? { headers: async () => [{ source: "/(.*)", headers }] }
      : {}),
};

export default nextConfig;
