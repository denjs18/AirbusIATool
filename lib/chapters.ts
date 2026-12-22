/**
 * Structure en chapitres d'un document joint, et contrôle des renvois.
 *
 * Tout est déterministe : même document, même structure. Le contrôle d'un
 * chapitre pointé dit seulement s'il existe dans l'édition chargée. Il ne dit
 * pas si ce chapitre répond à l'exigence : cela reste la lecture de l'ingénieur.
 */
import { chaptersOf } from "./placeholders";
import { normalizeExtractedText } from "./requirements";
import type { DocumentChapter, PdfPage } from "./types";

const STOPWORDS = new Set([
  "le", "la", "les", "de", "des", "du", "un", "une", "et", "ou", "a", "au", "aux",
  "pour", "par", "dans", "sur", "the", "of", "and", "or", "for", "in", "on", "to",
  "with", "at", "as", "is", "are", "be", "by", "from", "this", "that",
]);

/** Découpe en mots, sans tenir compte des accents, de la casse ni de la ponctuation. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((token) => token.length > 2 && !STOPWORDS.has(token));
}

/** Une ligne de sommaire ("4.3.2 Titre ......... 14") n'est pas un vrai chapitre. */
export function isTableOfContentsLine(line: string): boolean {
  return /\.{3,}\s*\d{1,4}\s*$/.test(line) || /(?:\s\.){3,}\s*\d{1,4}\s*$/.test(line);
}

const RE_NUMBERED = /^(\d{1,2}(?:\.\d{1,2}){0,5})\.?\s+(\S.{2,140})$/;
const RE_APPENDIX = /^((?:appendix|annex|annexe)\s+(?:\d{1,2}|[a-z]))\s*(?:[-–—:.]\s*|\s)(\S.{2,140})?$/i;
const RE_APPENDIX_ALONE = /^((?:appendix|annex|annexe)\s+(?:\d{1,2}|[a-z]))\s*$/i;

/**
 * Lit une ligne comme titre de chapitre ou d'annexe.
 *
 * Une phrase du corps commence parfois par un nombre ("12 failures were
 * recorded") : un titre s'ouvre sur une majuscule et ne se termine pas comme
 * une phrase.
 */
export function readHeading(rawLine: string): { number: string; title: string } | undefined {
  const line = rawLine.trim();
  if (!line || isTableOfContentsLine(line)) return undefined;

  const alone = RE_APPENDIX_ALONE.exec(line);
  if (alone) return { number: canonicalAppendix(alone[1]), title: "" };

  const appendix = RE_APPENDIX.exec(line);
  const match = appendix ?? RE_NUMBERED.exec(line);
  if (!match) return undefined;

  const title = normalizeExtractedText(match[2] ?? "");
  const firstLetter = title.match(/\p{L}/u)?.[0];
  if (!firstLetter || firstLetter !== firstLetter.toUpperCase()) return undefined;
  if (!/\p{L}{3}/u.test(title) || /[.;,:]$/.test(title)) return undefined;

  return { number: appendix ? canonicalAppendix(match[1]) : match[1], title };
}

/** "APPENDIX 1", "appendix b" → "Appendix 1", "Appendix B". */
function canonicalAppendix(value: string): string {
  const [word, id] = value.trim().split(/\s+/);
  return `${/^annex/i.test(word) ? "Annex" : "Appendix"} ${id.toUpperCase()}`;
}

/** Taille de corps conservée par chapitre : de quoi chercher, sans tout garder. */
const BODY_LIMIT = 6000;

/**
 * Reconstitue la structure en chapitres d'un document à partir de ses pages.
 *
 * Un même numéro peut apparaître plusieurs fois : au sommaire quand les points
 * de conduite manquent, ou en en-tête de page répété. On garde alors la
 * rencontre qui porte le plus de texte, donc le chapitre lui-même.
 */
export function extractChapters(pages: PdfPage[]): DocumentChapter[] {
  const found: DocumentChapter[] = [];
  let current: DocumentChapter | undefined;

  for (const { page, text } of pages) {
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;

      const heading = readHeading(line);
      if (heading && current?.number === heading.number && current.title === heading.title) {
        // En-tête courant répété en haut de page : le chapitre continue.
        continue;
      }
      if (heading) {
        current = { ...heading, page, body: "" };
        found.push(current);
      } else if (current && current.body.length < BODY_LIMIT) {
        if (!current.title && !current.body) current.title = normalizeExtractedText(line).slice(0, 140);
        else current.body = `${current.body} ${line}`.trim();
      }
    }
  }

  const best = new Map<string, DocumentChapter>();
  for (const chapter of found) {
    const kept = best.get(chapter.number);
    if (!kept || chapter.body.length > kept.body.length) best.set(chapter.number, chapter);
  }
  return found.filter((chapter) => best.get(chapter.number) === chapter);
}

/** Chapitre désigné par une saisie : "5.4", "§5.4", "ch. 5.4", "appendix b". */
export function findChapter(
  chapters: DocumentChapter[],
  value: string,
): DocumentChapter | undefined {
  const cleaned = value
    .trim()
    .replace(/^§\s*/, "")
    .replace(/^(?:chapters?|chapitres?|ch\.?|sections?|para\.?)\s+/i, "")
    .toLowerCase();
  return chapters.find((chapter) => chapter.number.toLowerCase() === cleaned);
}

export interface ChapterCheck {
  /** Chapitres de la saisie retrouvés dans le document. */
  found: DocumentChapter[];
  /** Morceaux de la saisie sans chapitre correspondant. */
  missing: string[];
}

/** Confronte une saisie à la structure du document chargé. */
export function checkChapters(value: string, chapters: DocumentChapter[]): ChapterCheck {
  const found: DocumentChapter[] = [];
  const missing: string[] = [];
  for (const piece of chaptersOf(value)) {
    const chapter = findChapter(chapters, piece);
    if (chapter) found.push(chapter);
    else missing.push(piece);
  }
  return { found, missing };
}

/** Chapitres proches d'un numéro absent : parent, puis chapitres du même parent. */
export function nearestChapters(target: string, chapters: DocumentChapter[]): DocumentChapter[] {
  const parent = target.split(".").slice(0, -1).join(".");
  if (!parent) return [];
  return [
    ...chapters.filter((chapter) => chapter.number === parent),
    ...chapters.filter(
      (chapter) => chapter.number.startsWith(`${parent}.`) && chapter.number !== target,
    ),
  ].slice(0, 4);
}
