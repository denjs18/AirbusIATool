/**
 * Reprise d'une ancienne coversheet : du document émis aux lignes du classeur.
 *
 * Remplir le classeur à la main à partir de dizaines de coversheets est le vrai
 * coût d'entrée de l'outil. Ce module relit une coversheet (PDF ou texte
 * collé), en sépare les blocs, et transforme chaque chapitre cité en repère
 * portant son ancien numéro : « (§3.3.5) » devient « (§x.x[3.3.5]) ».
 *
 * Le résultat est une proposition que le rédacteur relit avant de l'ajouter. La
 * lecture se fait dans le navigateur, comme le reste.
 */
import { extractMocIds, parseRequirementList, saysMoreThanReferences } from "./requirements";
import { normalizeDocumentType, type BlockTemplate, type DocumentProfile } from "./templates";
import type { MocId, PdfPage } from "./types";

export interface ImportedCoversheet {
  /** Sigle proposé, à confirmer : déduit de « (SSA) » dans l'introduction. */
  documentType: string;
  profile: Omit<DocumentProfile, "documentType">;
  blocks: { citation: string; mocIds: MocId[]; text: string }[];
}

const RE_BULLET = /^\s*([•●▪○■*]|[-–−](?=\s)|o(?=\s))\s*/;
const RE_STATEMENT = /^\s*compliance\s+statement\b\s*:?\s*$/i;
const RE_CLOSING = /^this\s+demonstrates\s+compliance\s+with\b/i;
const STARTS_WITH_REQUIREMENT = /^(?:CS|JAR|AMC|FAR|14\s*CFR|CRI|SC|ESF)[\s-]?(?:\d{2}[.\-]\d|[A-Z]{1,3}[\s-]?\d)/;

const stripBullet = (line: string) => line.replace(RE_BULLET, "").trim();

/**
 * Une ligne de titre de bloc ne contient que des exigences, éventuellement
 * reliées par « as interpreted by ». Une phrase qui en cite une n'en est pas.
 */
function isBlockHeading(line: string): boolean {
  const content = stripBullet(line).replace(/\s*:$/, "");
  if (!STARTS_WITH_REQUIREMENT.test(content) || /[.;]$/.test(content)) return false;
  const linked = content.replace(/\bas\s+interpreted\s+(?:by|in|per)\b/gi, " ");
  return !saysMoreThanReferences(linked) && !/[§()]\s*\d+\.\d/.test(content);
}

/** Lignes répétées sur la plupart des pages : en-têtes et pieds de page. */
function repeatedLines(pages: PdfPage[]): Set<string> {
  const counts = new Map<string, number>();
  const shape = (line: string) => line.trim().replace(/\d+/g, "#");
  for (const page of pages) {
    for (const line of new Set(page.text.split("\n").map(shape))) {
      if (line) counts.set(line, (counts.get(line) ?? 0) + 1);
    }
  }
  const threshold = Math.max(3, Math.ceil(pages.length * 0.6));
  return new Set([...counts].filter(([, count]) => count >= threshold).map(([line]) => line));
}

/** Recolle les lignes coupées par la mise en page, sans fondre les listes. */
export function reflow(lines: string[]): string {
  const widest = Math.max(0, ...lines.map((line) => line.length));
  const out: string[] = [];
  let previous = "";
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const endsParagraph = /[.:;]$/.test(previous) && previous.length < widest * 0.8;
    if (!out.length || RE_BULLET.test(line) || endsParagraph || /:$/.test(previous)) out.push(line);
    else out[out.length - 1] += ` ${line}`;
    previous = line;
  }
  return out.join("\n");
}

const CHAPTER = String.raw`\d{1,2}(?:\.\d{1,2}){0,5}`;

/**
 * Transforme les chapitres cités en repères.
 *
 * Sont reconnus « §3.3.5 », « § APPENDIX 1 », « chapter 3 », « Chapters 3 & 4 »
 * et « Appendix B ». Les appendices d'un CRI ne sont pas des chapitres du
 * document joint : « Appendix 3 » écrit sans § est donc laissé tel quel.
 */
export function chaptersToSlots(text: string): string {
  return text
    .replace(
      new RegExp(String.raw`§\s*(${CHAPTER}|APPENDIX\s+\w{1,2}|Appendix\s+\w{1,2})\b`, "g"),
      (_, chapter: string) => `§x.x[${chapter}]`,
    )
    .replace(
      new RegExp(
        String.raw`\b(chapters?|sections?)\s+(${CHAPTER}(?:\s*(?:,|&|and)\s*${CHAPTER})*)\b(?!\s*of\s+CRI)`,
        "gi",
      ),
      (_, word: string, list: string) =>
        `${word} ${list.replace(new RegExp(CHAPTER, "g"), (chapter) => `x.x[${chapter}]`)}`,
    )
    .replace(/(^|[^\w\[])(Appendix\s+[A-Z])\b(?!\s+of\s+CRI)/g, (_, before: string, appendix: string) =>
      `${before}x.x[${appendix}]`,
    );
}

/** Sigle entre parenthèses dans l'introduction : « … Safety Assessment (SSA) ». */
function guessDocumentType(introduction: string): string {
  const found = introduction.match(/\(([A-Z][A-Za-z&]{1,7})\)/)?.[1];
  return found ? normalizeDocumentType(found) : "";
}

/** Relit une ou plusieurs coversheets mises bout à bout. */
export function importCoversheets(pages: PdfPage[]): ImportedCoversheet[] {
  const noise = pages.length >= 3 ? repeatedLines(pages) : new Set<string>();
  const lines = pages
    .flatMap((page) => page.text.split(/\r?\n/))
    .filter((line) => line.trim() && !noise.has(line.trim().replace(/\d+/g, "#")));

  // Un même PDF rassemble souvent les coversheets d'une campagne.
  const sections: string[][] = [];
  for (const line of lines) {
    if (RE_STATEMENT.test(line)) {
      // Une étiquette "MoC 2 :" posée avant le titre annonce la coversheet qui
      // commence, pas la fin de la précédente.
      const previous = sections[sections.length - 1];
      const label = previous?.[previous.length - 1] ?? "";
      sections.push(/^\s*MoC\s*[0-9A-Z]\s*:?\s*$/i.test(label) ? [previous.pop()!] : []);
    } else (sections[sections.length - 1] ?? sections[sections.push([]) - 1]).push(line);
  }

  return sections.map(readSection).filter((sheet) => sheet.blocks.length > 0);
}

function readSection(lines: string[]): ImportedCoversheet {
  const intro: string[] = [];
  const blocks: { heading: string[]; mocIds: MocId[]; body: string[] }[] = [];

  for (const line of lines) {
    const current = blocks[blocks.length - 1];
    if (isBlockHeading(line)) {
      // Une liste d'exigences coupée en deux lignes reste un seul titre.
      const continues =
        current && !current.body.length && !current.mocIds.length &&
        (!RE_BULLET.test(line) || /,$/.test(current.heading[current.heading.length - 1]));
      if (continues) current.heading.push(stripBullet(line));
      else blocks.push({ heading: [stripBullet(line)], mocIds: [], body: [] });
      continue;
    }
    if (!current) {
      intro.push(line);
      continue;
    }
    const moc = /^MoCs?\s*:?\s*[0-9A-Z]\b/i.test(stripBullet(line)) && stripBullet(line).length < 24;
    if (moc && !current.body.length) current.mocIds = extractMocIds(stripBullet(line));
    else current.body.push(line);
  }

  // La phrase de clôture porte sur toute la coversheet, pas sur le dernier bloc.
  let conclusion: string | undefined;
  const last = blocks[blocks.length - 1];
  const closing = last?.body.findIndex((line) => RE_CLOSING.test(line.trim())) ?? -1;
  if (last && closing >= 0) conclusion = reflow(last.body.splice(closing));

  const [label = ""] = intro;
  const labelled = /^\s*MoC\s*[0-9A-Z]\s*:?\s*$/i.test(label);
  const introduction = reflow(labelled ? intro.slice(1) : intro);
  // Le texte de la coversheet prime sur l'étiquette : "MoC S" y devient "4, 6".
  const written = extractMocIds(introduction);
  const mocIds = written.length || !labelled ? written : extractMocIds(label);
  return {
    documentType: guessDocumentType(introduction),
    profile: {
      introduction: chaptersToSlots(introduction) || undefined,
      conclusion,
      mocIds: mocIds.length ? mocIds : undefined,
    },
    blocks: blocks.map((block) => ({
      citation: block.heading.join(" ").replace(/\s+/g, " ").replace(/[,:]$/, "").trim(),
      mocIds: block.mocIds,
      text: chaptersToSlots(reflow(block.body)),
    })),
  };
}

/** Lignes de classeur issues d'une coversheet relue, une fois le sigle confirmé. */
export function toTemplates(
  sheet: ImportedCoversheet,
  documentType: string,
  source?: string,
): BlockTemplate[] {
  return sheet.blocks.flatMap((block) => {
    const requirements = parseRequirementList(block.citation);
    if (!requirements.length) return [];
    return [
      {
        documentType: normalizeDocumentType(documentType),
        requirements,
        citation: saysMoreThanReferences(block.citation) ? block.citation : undefined,
        text: block.text || undefined,
        mocIds: block.mocIds.length ? block.mocIds : undefined,
        source,
      },
    ];
  });
}
