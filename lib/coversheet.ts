/**
 * Document produit : la coversheet, indépendante de son format de fichier.
 *
 * La coversheet est un livrable en anglais. Rien de ce que l'outil dit au
 * rédacteur (points ouverts, indications) n'y figure ; seuls les trous encore
 * ouverts restent visibles, avec une mention DRAFT.
 */
import {
  mocIdsOfDraft,
  variableValues,
  type Campaign,
  type CoversheetDraft,
  type OpenIssue,
  type Section,
} from "./campaign";
import { profileFor, type TemplateLibrary } from "./templates";

/** Marqueur d'une information manquante, surligné dans le document Word. */
export const TO_BE_COMPLETED = "[TO BE COMPLETED]";

export interface CoversheetBlock {
  heading: string;
  /** Moyens de conformité du bloc, seulement s'ils diffèrent du document. */
  moc?: string;
  text: string;
}

export interface CoversheetDocument {
  title: string;
  fields: { label: string; value: string }[];
  enclosed: { rank: number; ref: string; issue: string; title: string }[];
  introduction: string;
  blocks: CoversheetBlock[];
  conclusion: string;
  /** Nombre de trous ouverts : au-delà de zéro, le document est un brouillon. */
  openItems: number;
}

const orMissing = (value: string) => value.trim() || TO_BE_COMPLETED;

export function buildCoversheet(
  campaign: Campaign,
  library: TemplateLibrary,
  draft: CoversheetDraft,
  sections: Section[],
  issues: OpenIssue[],
  today = new Date().toISOString().slice(0, 10),
): CoversheetDocument {
  const profile = profileFor(library, draft.documentType);
  const moc = mocIdsOfDraft(library, draft).join(", ");
  const optional = [
    { label: "Programme", value: campaign.programme.trim() },
    { label: "ATA", value: campaign.ata.trim() },
    { label: "Prepared by", value: campaign.author.trim() },
  ].filter(({ value }) => value);

  // Une variable automatique sans valeur ("{ref}") se lit comme un trou.
  const values = variableValues(campaign, library, draft);
  const resolved = (text: string) =>
    text.replace(/\{(ref|issue|title|moc|programme)\}/gi, (marker, name: string) =>
      values[name.toLowerCase()] ? marker : TO_BE_COMPLETED,
    );

  return {
    title: `Compliance coversheet – ${profile?.name ?? draft.documentType}`,
    fields: [
      { label: "Coversheet reference", value: orMissing(draft.ref) },
      { label: "Issue", value: draft.issue.trim() || "1" },
      { label: "Date", value: draft.date.trim() || today },
      { label: "Means of compliance", value: orMissing(moc) },
      ...optional,
    ],
    enclosed: draft.enclosed.map((document, index) => ({
      rank: index + 1,
      ref: orMissing(document.ref),
      issue: orMissing(document.issue),
      title: orMissing(document.title || (index === 0 ? (profile?.name ?? "") : "")),
    })),
    introduction: resolved(sections.find((s) => s.kind === "introduction")?.text ?? ""),
    blocks: sections
      .filter((section) => section.kind === "block")
      .map((section) => {
        const own = section.mocIds.join(", ");
        return {
          heading: section.heading,
          moc: own && own !== moc ? own : undefined,
          text: resolved(section.text).trim() || TO_BE_COMPLETED,
        };
      }),
    conclusion: resolved(sections.find((s) => s.kind === "conclusion")?.text ?? ""),
    openItems: issues.filter((issue) => issue.blocking).length,
  };
}

/** Ce qui, dans un texte produit, est encore un trou. */
export const GAP_PATTERN = String.raw`§\s*x(?:\.x)*|\bx(?:\.x)+\b|\{[^{}\n]{1,42}\}|\[TO BE COMPLETED\]`;

/** Découpe un texte en morceaux, en isolant les trous. */
export function splitGaps(text: string): { text: string; gap: boolean }[] {
  return text
    .split(new RegExp(`(${GAP_PATTERN})`, "gi"))
    .map((piece, index) => ({ text: piece, gap: index % 2 === 1 }))
    .filter((piece) => piece.text);
}

/** Mention de brouillon, absente d'un document complet. */
export function draftNotice(document: CoversheetDocument): string | undefined {
  if (!document.openItems) return undefined;
  return `DRAFT – ${document.openItems} open item${document.openItems > 1 ? "s" : ""}`;
}

export function renderMarkdown(document: CoversheetDocument): string {
  const cell = (value: string) => value.replace(/\|/g, "\\|").replace(/\n/g, " ");
  const notice = draftNotice(document);
  const lines = [
    `# ${document.title}`,
    "",
    ...(notice ? [`**${notice}**`, ""] : []),
    "| Field | Value |",
    "| --- | --- |",
    ...document.fields.map(({ label, value }) => `| ${label} | ${cell(value)} |`),
    "",
    `## Enclosed document${document.enclosed.length > 1 ? "s" : ""}`,
    "",
    "| Ref. | Reference | Issue | Title |",
    "| --- | --- | --- | --- |",
    ...document.enclosed.map(
      (d) => `| [${d.rank}] | ${cell(d.ref)} | ${cell(d.issue)} | ${cell(d.title)} |`,
    ),
    "",
    "## Compliance Statement",
    "",
    document.introduction,
    "",
    ...document.blocks.flatMap((block) => [
      `### ${block.heading}`,
      "",
      ...(block.moc ? [`MoC ${block.moc}`, ""] : []),
      block.text,
      "",
    ]),
    ...(document.conclusion ? [document.conclusion, ""] : []),
  ];
  return `${lines.join("\n").trim()}\n`;
}
