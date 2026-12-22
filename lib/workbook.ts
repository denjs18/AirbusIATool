/**
 * Lecture du classeur Excel de l'équipe.
 *
 * Le classeur est rempli à la main et rechargé d'une campagne à l'autre. Il est
 * lu avec indulgence sur la forme (ordre des colonnes, accents, casse) et avec
 * rigueur sur le fond : chaque ligne écartée est signalée avec son numéro et sa
 * raison. Un fichier à moitié lu sans que personne ne le sache serait pire
 * qu'un fichier refusé.
 *
 * Trois feuilles :
 *  - « Blocs types » (indispensable) : une ligne = une exigence, ou un groupe
 *    d'exigences traité ensemble, pour UN document de certification ;
 *  - « Documents » (facultative) : nom complet, MoC, phrases d'ouverture et de
 *    clôture de chaque document ;
 *  - « Plan ACP » (facultative) : le tableau de l'ACP qui relie chaque exigence
 *    au document qui y répond.
 */
import { parseMocInput } from "./moc";
import { parseRequirementList, saysMoreThanReferences } from "./requirements";
import {
  EMPTY_LIBRARY,
  mergeTemplates,
  normalizeDocumentType,
  templateKey,
  type BlockTemplate,
  type DocumentProfile,
  type PlanLine,
  type TemplateLibrary,
} from "./templates";

export const BLOCKS_SHEET = "Blocs types";
export const DOCUMENTS_SHEET = "Documents";
export const PLAN_SHEET = "Plan ACP";

/** Intitulés reconnus, à l'accent et à la casse près. */
const DOCUMENT_ALIASES = [
  "document de certification",
  "document",
  "famille de coversheet",
  "famille",
  "coversheet",
  "type de document",
];
const MOC_ALIASES = ["moyens de conformite", "moyen de conformite", "moc", "means of compliance"];
const REQUIREMENT_ALIASES = ["exigences", "exigence", "requirements", "requirement"];

const BLOCK_COLUMNS = {
  documentType: DOCUMENT_ALIASES,
  requirements: REQUIREMENT_ALIASES,
  moc: MOC_ALIASES,
  text: ["redaction", "texte", "justification"],
  source: ["coversheet source", "source"],
};
const DOCUMENT_COLUMNS = {
  documentType: DOCUMENT_ALIASES,
  name: ["nom complet", "nom", "intitule", "titre"],
  moc: MOC_ALIASES,
  introduction: ["introduction", "phrase d ouverture", "ouverture"],
  conclusion: ["conclusion", "phrase de cloture", "cloture"],
};
const PLAN_COLUMNS = {
  requirements: REQUIREMENT_ALIASES,
  documentType: DOCUMENT_ALIASES,
  moc: MOC_ALIASES,
};

export interface WorkbookIssue {
  sheet: string;
  /** Numéro de ligne tel qu'affiché dans Excel, 0 pour la feuille entière. */
  row: number;
  message: string;
  /** Vrai si la ligne n'a pas été retenue ; faux pour une simple remarque. */
  rejected: boolean;
}

export interface WorkbookParseResult {
  library: TemplateLibrary;
  issues: WorkbookIssue[];
  /** Lignes de données rencontrées dans la feuille des blocs, retenues ou non. */
  rowsRead: number;
}

export interface WorkbookSheet {
  sheet: string;
  data: unknown[][];
}

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).replace(/\r\n?/g, "\n").trim();
}

type Row<K extends string> = { row: number; at: (key: K) => string };

/**
 * Lignes de données d'une feuille, lues par intitulé de colonne.
 *
 * L'ordre des colonnes n'est pas imposé : une colonne insérée à la main ne
 * casse donc rien. Les lignes entièrement vides sont sautées.
 */
function readTable<K extends string>(
  data: unknown[][],
  aliases: Record<K, string[]>,
  required: NoInfer<K>[],
): Row<K>[] | undefined {
  const keys = Object.keys(aliases) as K[];
  for (let index = 0; index < Math.min(data.length, 20); index += 1) {
    const headers = (data[index] ?? []).map(normalizeHeader);
    const columns = new Map<K, number>();
    for (const key of keys) {
      const position = headers.findIndex((header) => aliases[key].includes(header));
      if (position >= 0) columns.set(key, position);
    }
    if (!required.every((key) => columns.has(key))) continue;

    return data.slice(index + 1).flatMap((cells, offset) => {
      const at = (key: K) => {
        const column = columns.get(key);
        return column === undefined ? "" : cellText(cells?.[column]);
      };
      return keys.some((key) => at(key)) ? [{ row: index + offset + 2, at }] : [];
    });
  }
  return undefined;
}

/** Lit la feuille des blocs types. */
export function parseBlockRows(data: unknown[][], sheet = BLOCKS_SHEET): WorkbookParseResult {
  const rows = readTable(data, BLOCK_COLUMNS, ["documentType", "requirements"]);
  if (!rows) {
    return {
      library: EMPTY_LIBRARY,
      rowsRead: 0,
      issues: [
        {
          sheet,
          row: 0,
          rejected: true,
          message:
            "En-têtes introuvables. La feuille doit comporter au moins les colonnes « Document de certification » et « Exigences ». Repartez du modèle téléchargeable.",
        },
      ],
    };
  }

  const issues: WorkbookIssue[] = [];
  const templates: BlockTemplate[] = [];
  const seen = new Map<string, number>();
  const note = (row: number, message: string, rejected = false) =>
    issues.push({ sheet, row, message, rejected });

  for (const { row, at } of rows) {
    const documentType = at("documentType");
    const cited = at("requirements");
    const text = at("text");

    if (!documentType) {
      note(row, "Document de certification absent : ligne ignorée.", true);
      continue;
    }
    const requirements = parseRequirementList(cited);
    if (!requirements.length) {
      note(row, `Aucune exigence reconnue dans « ${cited || "(vide)"} » : ligne ignorée.`, true);
      continue;
    }

    const mocIds = parseMocInput(at("moc"));
    const template: BlockTemplate = {
      documentType,
      requirements,
      citation: saysMoreThanReferences(cited) ? cited.replace(/\s*\n\s*/g, ", ") : undefined,
      text: text || undefined,
      mocIds: mocIds.length ? mocIds : undefined,
      source: at("source") || undefined,
    };

    // Une même combinaison ne porte qu'une rédaction : un doublon serait
    // silencieusement écrasé, on préfère le dire.
    const key = templateKey(template);
    const previous = seen.get(key);
    if (previous !== undefined) {
      note(
        row,
        `Même document et mêmes exigences qu'à la ligne ${previous} : cette ligne remplace la précédente.`,
      );
    }
    seen.set(key, row);
    if (!text) note(row, "Rédaction vide : le regroupement est retenu, le texte restera à écrire.");
    templates.push(template);
  }

  return { library: mergeTemplates(EMPTY_LIBRARY, templates), issues, rowsRead: rows.length };
}

function parseDocumentRows(data: unknown[][]): DocumentProfile[] {
  const rows = readTable(data, DOCUMENT_COLUMNS, ["documentType"]) ?? [];
  return rows
    .filter(({ at }) => at("documentType"))
    .map(({ at }) => {
      const mocIds = parseMocInput(at("moc"));
      return {
        documentType: normalizeDocumentType(at("documentType")),
        name: at("name") || undefined,
        mocIds: mocIds.length ? mocIds : undefined,
        introduction: at("introduction") || undefined,
        conclusion: at("conclusion") || undefined,
      };
    });
}

function parsePlanRows(data: unknown[][], issues: WorkbookIssue[]): PlanLine[] {
  const rows = readTable(data, PLAN_COLUMNS, ["requirements", "documentType"]) ?? [];
  return rows.flatMap(({ row, at }) => {
    const requirements = parseRequirementList(at("requirements"));
    if (!requirements.length) {
      issues.push({
        sheet: PLAN_SHEET,
        row,
        rejected: true,
        message: `Exigence non reconnue dans « ${at("requirements") || "(vide)"} » : ligne ignorée.`,
      });
      return [];
    }
    // Une cellule peut citer plusieurs documents : "SSA, LTR". Vide, elle garde
    // l'exigence dans le périmètre, le document restant à décider.
    const named = at("documentType").split(/[,;\n]+/).map(normalizeDocumentType).filter(Boolean);
    const documents = named.length ? named : [""];
    const mocIds = parseMocInput(at("moc"));
    return documents.flatMap((documentType) =>
      requirements.map((requirement) => ({ requirement, documentType, mocIds })),
    );
  });
}

/**
 * Lit un classeur entier.
 *
 * La feuille des blocs attendue passe en premier ; à défaut, on retient la
 * première qui donne des blocs, pour qu'un onglet renommé ne bloque rien. Les
 * feuilles d'exemple et de mode d'emploi sont écartées.
 */
export function readSheets(sheets: WorkbookSheet[]): WorkbookParseResult {
  const normalized = (name: string) => normalizeHeader(name);
  const named = (name: string) =>
    sheets.find((s) => normalized(s.sheet) === normalized(name));
  const reserved = [DOCUMENTS_SHEET, PLAN_SHEET].map(normalized);

  const candidates = sheets.filter(
    (s) =>
      !reserved.includes(normalized(s.sheet)) && !/exemple|example|mode d emploi/.test(normalized(s.sheet)),
  );
  const expected = named(BLOCKS_SHEET);
  if (expected) candidates.sort((a, b) => Number(b === expected) - Number(a === expected));

  let result: WorkbookParseResult | undefined;
  for (const { sheet, data } of candidates) {
    const parsed = parseBlockRows(data, sheet);
    if (parsed.library.templates.length) {
      result = parsed;
      break;
    }
    result ??= parsed;
  }
  result ??= {
    library: EMPTY_LIBRARY,
    issues: [
      { sheet: "", row: 0, rejected: true, message: "Aucune feuille exploitable dans ce classeur." },
    ],
    rowsRead: 0,
  };

  const documents = named(DOCUMENTS_SHEET);
  const plan = named(PLAN_SHEET);
  const profiles = documents ? parseDocumentRows(documents.data) : [];
  const lines = plan ? parsePlanRows(plan.data, result.issues) : [];
  return {
    ...result,
    library: {
      ...result.library,
      profiles: profiles.length ? profiles : undefined,
      plan: lines.length ? lines : undefined,
    },
  };
}
