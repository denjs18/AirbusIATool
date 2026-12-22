/**
 * Campagne de certification : l'ensemble des coversheets préparées pour un
 * standard, et les valeurs qu'elles partagent.
 *
 * Ce module porte l'état du travail et ce qu'on en déduit (textes résolus,
 * avancement, points ouverts). Il ne connaît ni React, ni le stockage.
 */
import { checkChapters } from "./chapters";
import { parseMocInput } from "./moc";
import {
  carryHints,
  documentRankForSlot,
  fillPlaceholders,
  fillVariables,
  normalizeVariable,
  remapFills,
  splitPlaceholders,
  variablesOf,
} from "./placeholders";
import { requirementKey } from "./requirements";
import {
  applyTemplates,
  blockKeyOf,
  knownRequirementsFor,
  mergeTemplates,
  profileFor,
  templatesFor,
  type BlockTemplate,
  type TemplateLibrary,
} from "./templates";
import type { DocumentChapter, MocId, RequirementRef } from "./types";

export interface EnclosedDocument {
  ref: string;
  issue: string;
  title: string;
}

export interface CoversheetDraft {
  id: string;
  documentType: string;
  /** Clés des exigences traitées (requirementKey). */
  selected: string[];
  /** Clés des blocs larges que le rédacteur a scindés. */
  split: string[];
  /** Référence, issue et date propres à la coversheet. */
  ref: string;
  issue: string;
  date: string;
  /** Saisie libre : "3", "4, 6", "S". Vide : valeur du classeur. */
  moc: string;
  enclosed: EnclosedDocument[];
  /** Textes modifiés à l'écran, par clé de section. */
  texts: Record<string, string>;
  /** Chapitres pointés, par « clé de section#rang ». */
  fills: Record<string, string>;
}

export interface Campaign {
  version: 1;
  name: string;
  programme: string;
  ata: string;
  author: string;
  /** Valeurs communes, par nom de variable normalisé. */
  variables: Record<string, string>;
  coversheets: CoversheetDraft[];
}

export const EMPTY_CAMPAIGN: Campaign = {
  version: 1,
  name: "",
  programme: "",
  ata: "",
  author: "",
  variables: {},
  coversheets: [],
};

const EMPTY_ENCLOSED: EnclosedDocument = { ref: "", issue: "", title: "" };

export function newCoversheet(documentType: string, id: string): CoversheetDraft {
  return {
    id,
    documentType,
    selected: [],
    split: [],
    ref: "",
    issue: "",
    date: "",
    moc: "",
    enclosed: [EMPTY_ENCLOSED],
    texts: {},
    fills: {},
  };
}

/* ------------------------------------------------------------------ */
/* Sections d'une coversheet                                           */
/* ------------------------------------------------------------------ */

export const INTRO_KEY = "@introduction";
export const CONCLUSION_KEY = "@conclusion";

/** Phrase d'ouverture utilisée quand le classeur n'en porte pas. */
const DEFAULT_INTRO_ONE =
  "The enclosed document {ref} issue {issue}, {title}, is provided as Means of Compliance {moc} for compliance demonstration with the following certification requirements:";
const DEFAULT_INTRO_MANY =
  "The enclosed documents listed above are provided as Means of Compliance {moc} for compliance demonstration with the following certification requirements:";

/** Variables que l'outil renseigne lui-même à partir de la coversheet. */
export const AUTOMATIC_VARIABLES = ["ref", "issue", "title", "moc", "programme"];

export interface Section {
  key: string;
  kind: "introduction" | "block" | "conclusion";
  /** Intitulé tel qu'il paraît dans la coversheet, vide hors blocs. */
  heading: string;
  requirements: RequirementRef[];
  mocIds: MocId[];
  /** Rédaction avec repères et variables ; vide si rien n'est écrit. */
  source: string;
  /** Vrai si le texte a été modifié à l'écran. */
  edited: boolean;
  /** Provenance indiquée dans le classeur. */
  origin?: string;
  template?: BlockTemplate;
  /** Vrai si des blocs plus petits du classeur peuvent remplacer celui-ci. */
  splittable: boolean;
  /** Chapitres pointés, par rang de repère. */
  fills: Record<number, string>;
  slots: number;
  /** Texte tel qu'il partira dans la coversheet. */
  text: string;
}

export function sectionFills(draft: CoversheetDraft, key: string): Record<number, string> {
  const values: Record<number, string> = {};
  const prefix = `${key}#`;
  for (const [field, value] of Object.entries(draft.fills)) {
    if (field.startsWith(prefix)) values[Number(field.slice(prefix.length))] = value;
  }
  return values;
}

export function mocIdsOfDraft(library: TemplateLibrary, draft: CoversheetDraft): MocId[] {
  if (draft.moc.trim()) return parseMocInput(draft.moc);
  return profileFor(library, draft.documentType)?.mocIds ?? [];
}

/** Valeurs des variables pour une coversheet : communes, puis automatiques. */
export function variableValues(
  campaign: Campaign,
  library: TemplateLibrary,
  draft: CoversheetDraft,
): Record<string, string> {
  const [first = EMPTY_ENCLOSED] = draft.enclosed;
  const profile = profileFor(library, draft.documentType);
  return {
    ...campaign.variables,
    ref: first.ref,
    issue: first.issue,
    title: first.title || profile?.name || "",
    moc: mocIdsOfDraft(library, draft).join(", "),
    programme: campaign.programme,
  };
}

/** Exigences retenues, dans l'ordre de lecture. */
export function selectedRequirements(
  library: TemplateLibrary,
  draft: CoversheetDraft,
): RequirementRef[] {
  return knownRequirementsFor(library, draft.documentType).filter((requirement) =>
    draft.selected.includes(requirementKey(requirement)),
  );
}

/** Monte toutes les sections d'une coversheet, textes résolus compris. */
export function composeSections(
  campaign: Campaign,
  library: TemplateLibrary,
  draft: CoversheetDraft,
): Section[] {
  const profile = profileFor(library, draft.documentType);
  const values = variableValues(campaign, library, draft);
  const documentMoc = mocIdsOfDraft(library, draft);

  const finish = (
    base: Pick<Section, "key" | "kind" | "heading" | "requirements" | "mocIds" | "splittable"> &
      Partial<Section>,
    memorized: string,
  ): Section => {
    const source = draft.texts[base.key] ?? memorized;
    const fills = sectionFills(draft, base.key);
    return {
      ...base,
      source,
      edited: draft.texts[base.key] !== undefined && draft.texts[base.key] !== memorized,
      fills,
      slots: splitPlaceholders(source).filter((part) => part.kind === "slot").length,
      text: fillVariables(fillPlaceholders(source, fills), values),
    };
  };

  const { blocks } = applyTemplates(
    draft.documentType,
    selectedRequirements(library, draft),
    library,
    draft.split,
  );
  const known = templatesFor(library, draft.documentType);

  const sections = blocks.map((block) => {
    const keys = new Set(block.requirements.map(requirementKey));
    return finish(
      {
        key: blockKeyOf(block.requirements),
        kind: "block",
        heading: block.citation ?? block.requirements.map(requirementKey).join(", "),
        requirements: block.requirements,
        mocIds: block.mocIds.length ? block.mocIds : documentMoc,
        origin: block.template?.source,
        template: block.template,
        splittable: known.some(
          (other) =>
            other.requirements.length < keys.size &&
            other.requirements.every((requirement) => keys.has(requirementKey(requirement))),
        ),
      },
      block.justification ?? "",
    );
  });

  const edge = (key: string, kind: "introduction" | "conclusion", memorized: string) =>
    finish({ key, kind, heading: "", requirements: [], mocIds: [], splittable: false }, memorized);

  return [
    edge(
      INTRO_KEY,
      "introduction",
      profile?.introduction ?? (draft.enclosed.length > 1 ? DEFAULT_INTRO_MANY : DEFAULT_INTRO_ONE),
    ),
    ...sections,
    edge(CONCLUSION_KEY, "conclusion", profile?.conclusion ?? ""),
  ];
}

/* ------------------------------------------------------------------ */
/* Avancement et points ouverts                                        */
/* ------------------------------------------------------------------ */

export type IssueKind = "selection" | "header" | "text" | "chapter" | "variable" | "unknown-chapter";

export interface OpenIssue {
  kind: IssueKind;
  message: string;
  /** Section concernée, pour y amener le rédacteur. */
  section?: string;
  slot?: number;
  /** Faux pour un point à vérifier qui ne laisse pas de trou dans le document. */
  blocking: boolean;
}

export interface Progress {
  done: number;
  total: number;
  ratio: number;
}

const plural = (count: number, one: string, many: string) => (count > 1 ? many : one);

/** Tout ce qui manque encore pour que la coversheet parte sans trou. */
export function openIssues(
  campaign: Campaign,
  library: TemplateLibrary,
  draft: CoversheetDraft,
  sections: Section[],
  chaptersByDocument: Record<number, DocumentChapter[] | undefined> = {},
): OpenIssue[] {
  const issues: OpenIssue[] = [];
  const add = (issue: Omit<OpenIssue, "blocking"> & { blocking?: boolean }) =>
    issues.push({ blocking: true, ...issue });

  if (!draft.selected.length) add({ kind: "selection", message: "Aucune exigence retenue." });
  // Un classeur rechargé peut ne plus porter une exigence cochée auparavant.
  const known = knownRequirementsFor(library, draft.documentType).map(requirementKey);
  for (const key of draft.selected.filter((selected) => !known.includes(selected))) {
    add({ kind: "selection", message: `${key} : absente du classeur chargé.` });
  }
  if (!draft.ref.trim()) add({ kind: "header", message: "Référence de la coversheet absente." });
  if (!mocIdsOfDraft(library, draft).length) {
    add({ kind: "header", message: "Moyens de conformité non renseignés." });
  }
  draft.enclosed.forEach((document, index) => {
    const missing = [
      !document.ref.trim() && "référence",
      !document.issue.trim() && "issue",
      !document.title.trim() && !profileFor(library, draft.documentType)?.name && "titre",
    ].filter(Boolean);
    if (missing.length) {
      add({ kind: "header", message: `Document joint [${index + 1}] : ${missing.join(", ")} à saisir.` });
    }
  });

  const values = variableValues(campaign, library, draft);
  const missingVariables = new Set<string>();

  for (const section of sections) {
    if (section.kind === "block" && !section.source.trim()) {
      add({ kind: "text", section: section.key, message: `${section.heading} : justification à rédiger.` });
      continue;
    }
    for (const name of variablesOf(section.source)) {
      if (!values[name]?.trim() && !AUTOMATIC_VARIABLES.includes(name)) missingVariables.add(name);
    }
    for (const part of splitPlaceholders(section.source)) {
      if (part.kind !== "slot") continue;
      const value = section.fills[part.index]?.trim();
      const where = section.heading || (section.kind === "introduction" ? "Introduction" : "Conclusion");
      if (!value) {
        add({
          kind: "chapter",
          section: section.key,
          slot: part.index,
          message: `${where} : repère ${part.index + 1} à pointer.`,
        });
        continue;
      }
      const chapters = chaptersFor(section.source, part.index, chaptersByDocument);
      const { missing } = chapters?.length ? checkChapters(value, chapters) : { missing: [] };
      if (missing.length) {
        add({
          kind: "unknown-chapter",
          section: section.key,
          slot: part.index,
          blocking: false,
          message: `${where} : ${missing.join(", ")} ${plural(missing.length, "introuvable", "introuvables")} dans le document chargé.`,
        });
      }
    }
  }
  for (const name of missingVariables) {
    add({ kind: "variable", message: `Valeur commune {${name}} à renseigner.` });
  }
  return issues;
}

/** Structure du document que vise un repère, si ce document est chargé. */
export function chaptersFor(
  source: string,
  slot: number,
  chaptersByDocument: Record<number, DocumentChapter[] | undefined>,
): DocumentChapter[] | undefined {
  return chaptersByDocument[(documentRankForSlot(source, slot) ?? 1) - 1];
}

/** Avancement : repères pointés et textes écrits, sur l'ensemble attendu. */
export function progressOf(sections: Section[]): Progress {
  let done = 0;
  let total = 0;
  for (const section of sections) {
    total += section.slots;
    done += splitPlaceholders(section.source).filter(
      (part) => part.kind === "slot" && section.fills[part.index]?.trim(),
    ).length;
    if (section.kind === "block") {
      total += 1;
      if (section.source.trim()) done += 1;
    }
  }
  return { done, total, ratio: total ? done / total : 0 };
}

/* ------------------------------------------------------------------ */
/* Modifications                                                       */
/* ------------------------------------------------------------------ */

/** Change le texte d'une section, en gardant les chapitres encore valables. */
export function editSection(
  draft: CoversheetDraft,
  section: Section,
  text: string,
): CoversheetDraft {
  const kept = remapFills(section.source, text, section.fills);
  const prefix = `${section.key}#`;
  const fills = Object.fromEntries(
    Object.entries(draft.fills).filter(([field]) => !field.startsWith(prefix)),
  );
  for (const [slot, value] of Object.entries(kept)) fills[`${prefix}${slot}`] = value;
  return { ...draft, texts: { ...draft.texts, [section.key]: text }, fills };
}

/** Retire un bloc : décoche les exigences qu'aucun autre bloc ne reprend. */
export function removeSection(
  draft: CoversheetDraft,
  sections: Section[],
  key: string,
): CoversheetDraft {
  const target = sections.find((section) => section.key === key);
  if (!target) return draft;
  const elsewhere = new Set(
    sections
      .filter((section) => section.key !== key)
      .flatMap((section) => section.requirements.map(requirementKey)),
  );
  const own = target.requirements.map(requirementKey);
  const exclusive = own.filter((id) => !elsewhere.has(id));
  const removed = exclusive.length ? exclusive : own;
  return { ...draft, selected: draft.selected.filter((id) => !removed.includes(id)) };
}

/** Variables communes citées par le classeur et par les textes modifiés. */
export function campaignVariables(campaign: Campaign, library: TemplateLibrary): string[] {
  const used = campaign.coversheets.map((sheet) => sheet.documentType);
  const relevant = (type: string) => !used.length || used.includes(type);
  const texts = [
    ...library.templates.filter((t) => relevant(t.documentType)).map((t) => t.text),
    ...(library.profiles ?? [])
      .filter((p) => relevant(p.documentType))
      .flatMap((p) => [p.introduction, p.conclusion]),
    ...campaign.coversheets.flatMap((sheet) => Object.values(sheet.texts)),
  ];
  return [...new Set(texts.flatMap(variablesOf))].filter(
    (name) => !AUTOMATIC_VARIABLES.includes(name),
  );
}

/* ------------------------------------------------------------------ */
/* Fin de campagne                                                     */
/* ------------------------------------------------------------------ */

/**
 * Bibliothèque pour l'édition suivante.
 *
 * Les textes écrits ou corrigés pendant la campagne y entrent, et chaque
 * chapitre pointé devient l'indication de recherche de la prochaine fois.
 */
export function nextEditionLibrary(campaign: Campaign, library: TemplateLibrary): TemplateLibrary {
  let next = library;
  for (const draft of campaign.coversheets) {
    const sections = composeSections(campaign, library, draft);
    const blocks = sections
      .filter((section) => section.kind === "block" && section.source.trim())
      .map((section): BlockTemplate => ({
        ...section.template,
        documentType: draft.documentType,
        requirements: section.requirements,
        citation: section.template?.citation,
        text: carryHints(section.source, section.fills),
        source: draft.ref.trim() || section.origin,
      }));
    next = mergeTemplates(next, blocks);
  }
  return next;
}

/* ------------------------------------------------------------------ */
/* Relecture d'un fichier                                              */
/* ------------------------------------------------------------------ */

const str = (value: unknown) => (typeof value === "string" ? value : "");
const strings = (value: unknown) =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
const dictionary = (value: unknown): Record<string, string> =>
  typeof value === "object" && value !== null
    ? Object.fromEntries(
        Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
      )
    : {};
const objects = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.filter((v): v is Record<string, unknown> => typeof v === "object" && v !== null)
    : [];

/**
 * Relit une campagne venue d'un fichier ou du stockage du navigateur.
 * Un champ manquant reçoit sa valeur vide ; une forme inconnue est refusée.
 */
export function coerceCampaign(value: unknown): Campaign | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const raw = value as Record<string, unknown>;
  if (raw.version !== 1 || !Array.isArray(raw.coversheets)) return undefined;

  const coversheets = objects(raw.coversheets)
    .filter((sheet) => str(sheet.documentType))
    .map((sheet, index): CoversheetDraft => {
      const enclosed = objects(sheet.enclosed).map((d) => ({
        ref: str(d.ref),
        issue: str(d.issue),
        title: str(d.title),
      }));
      return {
        id: str(sheet.id) || `coversheet-${index + 1}`,
        documentType: str(sheet.documentType),
        selected: strings(sheet.selected),
        split: strings(sheet.split),
        ref: str(sheet.ref),
        issue: str(sheet.issue),
        date: str(sheet.date),
        moc: str(sheet.moc),
        enclosed: enclosed.length ? enclosed : [EMPTY_ENCLOSED],
        texts: dictionary(sheet.texts),
        fills: dictionary(sheet.fills),
      };
    });

  return {
    version: 1,
    name: str(raw.name),
    programme: str(raw.programme),
    ata: str(raw.ata),
    author: str(raw.author),
    variables: Object.fromEntries(
      Object.entries(dictionary(raw.variables)).map(([name, v]) => [normalizeVariable(name), v]),
    ),
    coversheets,
  };
}
