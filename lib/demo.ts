/**
 * Chargement de la démonstration, et messages d'erreur de lecture.
 */
import { EMPTY_CAMPAIGN, newCoversheet, type Campaign } from "./campaign";
import { embedded } from "./pdf";
import { requirementKey } from "./requirements";
import { blockKeyOf, knownRequirementsFor, type TemplateLibrary } from "./templates";

export const DEMO_FILES = {
  acp: "HX90-ACP-27_Iss3.pdf",
  SSA: "HX90-27-SSA-004_Iss2.pdf",
  LTR: "HX90-27-LTR-011_Iss2.pdf",
  coversheet: "HX90-CVS-27-015_Iss1.pdf",
} as const;

/** Lit un PDF fictif, servi par l'application ou écrit dans la page. */
export async function demoFile(name: string): Promise<ArrayBuffer> {
  const inPage = embedded()?.file(name);
  if (inPage) return inPage;
  const response = await fetch(`/fixtures/${name}`);
  if (!response.ok) throw new Error(`Exemple fictif introuvable (${name}).`);
  return response.arrayBuffer();
}

/** Campagne d'exemple : une coversheet presque finie, une autre commencée. */
export function demoCampaign(library: TemplateLibrary): Campaign {
  const keys = (type: string) => knownRequirementsFor(library, type).map(requirementKey);
  const failures = library.templates.find((template) => template.documentType === "SSA");
  return {
    ...EMPTY_CAMPAIGN,
    name: "Heron FC-Std 7",
    programme: "Heron HX-90",
    ata: "27",
    variables: { standard: "FC-Std 7" },
    coversheets: [
      {
        ...newCoversheet("SSA", "demo-ssa"),
        ref: "HX90-CVS-27-004",
        issue: "2",
        selected: keys("SSA"),
        enclosed: [{ ref: "HX90-27-SSA-004", issue: "2", title: "System Safety Assessment" }],
        fills: failures ? { [`${blockKeyOf(failures.requirements)}#0`]: "3.2" } : {},
      },
      {
        ...newCoversheet("LTR", "demo-ltr"),
        ref: "HX90-CVS-27-011",
        issue: "2",
        enclosed: [{ ref: "HX90-27-LTR-011", issue: "2", title: "Laboratory Test Report" }],
      },
    ],
  };
}

/**
 * Message d'erreur utilisable par quelqu'un qui n'est pas développeur : la
 * cause probable, puis quoi faire.
 */
export function describeLoadError(cause: unknown): string {
  const raw = cause instanceof Error ? cause.message : String(cause);
  if (/withResolvers|not a function|undefined is not/i.test(raw)) {
    return `Le lecteur PDF n'a pas pu démarrer sur ce navigateur. Mettez-le à jour, ou ouvrez l'outil depuis un ordinateur. (Détail : ${raw})`;
  }
  if (/introuvable|404|Failed to fetch|NetworkError|Load failed/i.test(raw)) {
    return `Le fichier n'a pas pu être récupéré. Vérifiez la connexion, puis réessayez. (Détail : ${raw})`;
  }
  if (/password|encrypted/i.test(raw)) {
    return "Ce PDF est protégé par mot de passe : l'outil ne peut pas en lire le texte.";
  }
  if (/Invalid PDF|corrupt|structure/i.test(raw)) {
    return "Ce fichier n'est pas un PDF lisible, ou il est endommagé.";
  }
  return `Lecture impossible. (Détail : ${raw})`;
}
