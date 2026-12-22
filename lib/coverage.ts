/**
 * Couverture des exigences par les documents de certification.
 *
 * L'unité est le couple (exigence, document), comme dans le tableau de l'ACP :
 * une exigence traitée par deux documents n'est pas un doublon, c'est le cas
 * normal. Le tableau se recalcule à partir du travail en cours, il n'y a pas de
 * registre à tenir à jour à côté.
 */
import {
  mocIdsOfDraft,
  progressOf,
  type Campaign,
  type CoversheetDraft,
  type Section,
} from "./campaign";
import { dedupeRequirements, requirementKey, sortRequirements, subparagraphsOf } from "./requirements";
import { normalizeDocumentType, templatesFor, type TemplateLibrary } from "./templates";
import type { MocId, RequirementRef } from "./types";

/** Voir covers(). */
export type Match = "exact" | "paragraph" | "partial";

const GRADES: Match[] = ["exact", "paragraph", "partial"];
const bestMatch = (provided: RequirementRef[], asked: RequirementRef): Match | undefined => {
  const grades = provided.map((p) => covers(p, asked));
  return GRADES.find((grade) => grades.includes(grade));
};

/** Du plus avancé au moins avancé. */
export type CoverageState = "done" | "progress" | "known" | "missing";

export interface CoverageCell {
  documentType: string;
  state: CoverageState;
  /** Vrai si l'ACP attend ce document pour cette exigence. */
  expected: boolean;
  /** Précision de la correspondance entre ce que l'ACP cite et ce qui est traité. */
  match: Match;
  /** Moyens annoncés par l'ACP et absents de la coversheet. */
  missingMoc: MocId[];
  coversheetId?: string;
}

export interface CoverageRow {
  requirement: RequirementRef;
  key: string;
  /** Vrai si l'exigence figure au plan. */
  inPlan: boolean;
  planMoc: MocId[];
  cells: CoverageCell[];
  state: CoverageState;
}

export interface CoverageReport {
  rows: CoverageRow[];
  documentTypes: string[];
  counts: Record<CoverageState, number>;
  /** Vrai si on dispose d'un périmètre de référence, sinon rien n'est « manquant ». */
  hasPlan: boolean;
}

/**
 * La citation `provided` couvre-t-elle `asked` ?
 *
 *  - "exact" : mêmes alinéas, ou "(b)(c)(d)" pour "(c)", ou "(c)" pour "(c)(1)" ;
 *  - "paragraph" : le paragraphe entier est justifié, un alinéa est demandé.
 *    C'est admis par certains programmes et pas par d'autres : on le signale ;
 *  - "partial" : seule une partie des alinéas demandés est justifiée.
 */
export function covers(
  provided: RequirementRef,
  asked: RequirementRef,
): Match | undefined {
  if (provided.kind !== asked.kind || provided.paragraph !== asked.paragraph) return undefined;
  const contradicts = (a?: string, b?: string) => Boolean(a && b && a !== b);
  if (contradicts(provided.qualifier, asked.qualifier)) return undefined;
  if (asked.appendices?.length && provided.appendices?.length) {
    if (!asked.appendices.every((a) => provided.appendices!.includes(a))) return undefined;
  }

  const have = subparagraphsOf(provided);
  const want = subparagraphsOf(asked);
  if (!want.length) return have.length ? "partial" : "exact";
  if (!have.length) return "paragraph";
  const held = want.filter((atom) => have.some((mine) => atom.startsWith(mine)));
  if (held.length === want.length) return "exact";
  const nested = have.some((mine) => want.some((atom) => mine.startsWith(atom)));
  return held.length || nested ? "partial" : undefined;
}

const ORDER: CoverageState[] = ["done", "progress", "known", "missing"];
const best = (states: CoverageState[]) =>
  ORDER.find((state) => states.includes(state)) ?? "missing";

export interface PreparedCoversheet {
  draft: CoversheetDraft;
  sections: Section[];
  /** Vrai si aucun point bloquant ne reste ouvert. */
  ready: boolean;
}

export function coverageOf(
  campaign: Campaign,
  library: TemplateLibrary,
  prepared: PreparedCoversheet[],
): CoverageReport {
  const planned = dedupeRequirements((library.plan ?? []).map((line) => line.requirement));
  const hasPlan = planned.length > 0;

  // Sans ACP, on montre ce que le classeur connaît ; avec, on y ajoute ce que
  // les coversheets traitent hors du plan.
  const treated = dedupeRequirements(
    hasPlan
      ? prepared.flatMap(({ sections }) => sections.flatMap((s) => s.requirements))
      : library.templates.flatMap((t) => t.requirements),
  );
  const extra = treated.filter(
    (requirement) => !planned.some((p) => covers(requirement, p)),
  );

  const documentTypes = [
    ...new Set(
      [
        ...library.templates.map((t) => t.documentType),
        ...(library.plan ?? []).map((line) => line.documentType),
        ...campaign.coversheets.map((sheet) => sheet.documentType),
      ]
        .map(normalizeDocumentType)
        .filter(Boolean),
    ),
  ].sort();

  const rows = sortRequirements([...planned, ...extra]).map((requirement): CoverageRow => {
    const lines = (library.plan ?? []).filter(
      (line) => covers(line.requirement, requirement) === "exact",
    );
    const planMoc = [...new Set(lines.flatMap((line) => line.mocIds))].sort();

    const cells = documentTypes.flatMap((documentType): CoverageCell[] => {
      const line = lines.find((l) => normalizeDocumentType(l.documentType) === documentType);
      const cell: CoverageCell = {
        documentType,
        state: "missing",
        expected: Boolean(line),
        match: "exact",
        missingMoc: [],
      };

      for (const { draft, sections, ready } of prepared) {
        if (normalizeDocumentType(draft.documentType) !== documentType) continue;
        const matching = sections.filter((s) =>
          s.requirements.some((provided) => covers(provided, requirement)),
        );
        if (!matching.length) continue;
        const written = progressOf(matching).ratio === 1;
        cell.match = bestMatch(matching.flatMap((s) => s.requirements), requirement) ?? "exact";
        cell.state = (ready || written) && cell.match !== "partial" ? "done" : "progress";
        cell.coversheetId = draft.id;
        const announced = new Set([
          ...mocIdsOfDraft(library, draft),
          ...matching.flatMap((s) => s.mocIds),
        ]);
        cell.missingMoc = (line?.mocIds ?? []).filter((id) => !announced.has(id));
        return [cell];
      }

      const known = bestMatch(
        templatesFor(library, documentType).flatMap((t) => t.requirements),
        requirement,
      );
      if (known) return [{ ...cell, state: "known", match: known }];
      return line ? [cell] : [];
    });

    // Une exigence n'est tenue que si tous les documents que l'ACP attend le
    // sont : la meilleure case ne suffit pas à masquer une case manquante.
    const expected = cells.filter((cell) => cell.expected);
    const state = expected.length
      ? ([...ORDER].reverse().find((s) => expected.some((cell) => cell.state === s)) ?? "missing")
      : best(cells.map((cell) => cell.state));

    return {
      requirement,
      key: requirementKey(requirement),
      inPlan: planned.includes(requirement),
      planMoc,
      cells,
      state,
    };
  });

  const counts: Record<CoverageState, number> = { done: 0, progress: 0, known: 0, missing: 0 };
  for (const row of rows) counts[row.state] += 1;
  return { rows, documentTypes, counts, hasPlan };
}

export const STATE_LABELS: Record<CoverageState, string> = {
  done: "Rédigée",
  progress: "En cours",
  known: "Au classeur",
  missing: "Non couverte",
};

export const MATCH_LABELS: Record<Match, string> = {
  exact: "",
  paragraph: "traitée au niveau du paragraphe entier",
  partial: "traitée en partie seulement",
};

/** Lignes du tableau, pour l'export Excel. */
export function coverageTable(report: CoverageReport): string[][] {
  return [
    ["Exigence", "État", "Dans l'ACP", "MoC de l'ACP", "Documents", "Remarques"],
    ...report.rows.map((row) => [
      row.key,
      STATE_LABELS[row.state],
      report.hasPlan ? (row.inPlan ? "oui" : "non") : "",
      row.planMoc.join(", "),
      row.cells.map((c) => `${c.documentType} : ${STATE_LABELS[c.state].toLowerCase()}`).join("\n"),
      row.cells
        .flatMap((c) => [
          c.match !== "exact" ? `${c.documentType} : ${MATCH_LABELS[c.match]}` : "",
          c.missingMoc.length ? `${c.documentType} : MoC ${c.missingMoc.join(", ")} attendu` : "",
        ])
        .filter(Boolean)
        .join("\n"),
    ]),
  ];
}
