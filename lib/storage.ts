/**
 * Mémoire du poste : bibliothèque et campagne en cours, gardées dans le
 * navigateur. Il n'y a pas de serveur. Le fichier de travail (JSON) sert à
 * changer de poste ou à partager ; il contient la campagne et sa bibliothèque,
 * pour qu'un collègue l'ouvre sans rien d'autre.
 */
import { coerceCampaign, EMPTY_CAMPAIGN, type Campaign } from "./campaign";
import { coerceLibrary, EMPTY_LIBRARY, type TemplateLibrary } from "./templates";

/** Clé déjà utilisée par la première version : ses données sont reprises. */
const LIBRARY_KEY = "airbus-ia-tool.block-templates";
const CAMPAIGN_KEY = "airbus-ia-tool.campaign";
const DEMO_KEY = "airbus-ia-tool.demo";

/**
 * Une valeur du stockage a pu être écrite par une version antérieure : elle est
 * toujours convertie, jamais rendue telle quelle.
 */
function read<T>(key: string, coerce: (value: unknown) => T | undefined, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return (raw ? coerce(JSON.parse(raw)) : undefined) ?? fallback;
  } catch {
    // Navigation privée, stockage refusé, contenu corrompu : on repart à vide
    // plutôt que d'empêcher l'outil de s'ouvrir.
    return fallback;
  }
}

/** Rend faux si le navigateur a refusé : l'utilisateur doit alors le savoir. */
function write(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const loadLibrary = () => read(LIBRARY_KEY, coerceLibrary, EMPTY_LIBRARY);
export const saveLibrary = (library: TemplateLibrary) => write(LIBRARY_KEY, library);
export const loadCampaign = () => read(CAMPAIGN_KEY, coerceCampaign, EMPTY_CAMPAIGN);
export const saveCampaign = (campaign: Campaign) => write(CAMPAIGN_KEY, campaign);
export const loadDemoFlag = () => read(DEMO_KEY, (v) => v === true, false);
export const saveDemoFlag = (demo: boolean) => write(DEMO_KEY, demo);

export interface WorkFile {
  campaign: Campaign;
  library: TemplateLibrary;
}

export function serializeWork(work: WorkFile): string {
  return JSON.stringify({ format: "coversheet-campaign", version: 1, ...work }, null, 1);
}

/** Relit un fichier de travail, ou une ancienne bibliothèque exportée seule. */
export function parseWork(text: string): Partial<WorkFile> | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof value !== "object" || value === null) return undefined;
  const raw = value as Record<string, unknown>;
  const campaign = coerceCampaign(raw.campaign);
  if (campaign) return { campaign, library: coerceLibrary(raw.library) ?? EMPTY_LIBRARY };
  const library = coerceLibrary(value);
  return library && { library };
}
