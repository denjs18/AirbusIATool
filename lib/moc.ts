/**
 * Moyens de conformité EASA (MC0 à MC9).
 *
 * Libellés de l'appendice A de l'AMC 21.A.15(b). Les plans rencontrés utilisent
 * aussi des lettres internes (ex. "S" pour une synthèse de vérification) : un
 * identifiant sans définition reste donc valide et s'affiche tel quel.
 */
import type { MocId } from "./types";

export const MOC_LABELS: Record<MocId, string> = {
  "0": "Déclaration de conformité",
  "1": "Revue de conception",
  "2": "Calcul / analyse",
  "3": "Analyse de sécurité",
  "4": "Essais en laboratoire",
  "5": "Essais au sol sur avion",
  "6": "Essais en vol",
  "7": "Inspection / audit de conception",
  "8": "Simulation",
  "9": "Qualification d'équipement",
};

/** Libellé affichable, y compris pour un identifiant non répertorié. */
export function describeMoc(id: MocId): string {
  const label = MOC_LABELS[id];
  return label ? `MoC ${id} – ${label}` : `MoC ${id}`;
}

/** Lit une saisie libre : "3", "4, 6", "4/6", "S", "MoC 3". */
export function parseMocInput(value: string): MocId[] {
  const found = value
    .replace(/\bM(?:oC|C)s?\b/gi, " ")
    .split(/[,;/&\s]+/)
    .map((token) => token.trim().toUpperCase())
    .filter((token) => /^(?:[0-9]|[A-Z])$/.test(token));
  return [...new Set(found)];
}
