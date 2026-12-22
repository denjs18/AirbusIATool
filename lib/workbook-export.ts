/**
 * Écriture du classeur de l'équipe : modèle vierge, ou bibliothèque courante.
 *
 * Le classeur est la source de vérité. L'outil le lit, l'enrichit pendant la
 * campagne, et le rend sous la même forme : ce qui sort d'ici est toujours
 * relisible par lib/workbook.ts (vérifié par les tests).
 */
import { requirementKey } from "./requirements";
import type { BlockTemplate, TemplateLibrary } from "./templates";
import { BLOCKS_SHEET, DOCUMENTS_SHEET, PLAN_SHEET } from "./workbook";
import { createWorkbook, type SheetSpec } from "./xlsx";

const BLOCK_HEADERS = [
  "Document de certification",
  "Exigences",
  "Moyens de conformité",
  "Rédaction",
  "Coversheet source",
];
const DOCUMENT_HEADERS = [
  "Document de certification",
  "Nom complet",
  "Moyens de conformité",
  "Introduction",
  "Conclusion",
];
const PLAN_HEADERS = ["Exigence", "Document de certification", "Moyens de conformité"];

const GUIDE: string[][] = [
  ["Mode d'emploi"],
  [""],
  ["Feuille « Blocs types » : une ligne par bloc de coversheet."],
  ["  • Document de certification : le sigle du document joint (SSA, LTR…)."],
  ["  • Exigences : une exigence, ou plusieurs si elles sont justifiées ensemble. Écrivez-les comme dans la coversheet, avec amendement, chapitre ou appendice."],
  ["  • Rédaction : le texte de la justification, en anglais, comme dans la coversheet."],
  ["  • Une exigence traitée dans deux documents occupe deux lignes : ce sont deux justifications différentes."],
  [""],
  ["Dans la rédaction :"],
  ["  • §x.x marque un chapitre à pointer dans le document joint."],
  ["  • §x.x[5.4] rappelle qu'il s'agissait du §5.4 à l'édition précédente. L'indication aide à chercher, elle ne sort jamais dans la coversheet."],
  ["  • chapter x.x[3] fonctionne aussi quand la phrase écrit « chapter » en toutes lettres."],
  ["  • {standard} est une valeur commune à la campagne : vous la saisissez une fois, elle s'applique partout. Le nom entre accolades est libre."],
  ["  • ref. [2] §x.x désigne un chapitre du deuxième document joint."],
  [""],
  ["Feuille « Documents » (facultative) : nom complet, moyens de conformité, phrase d'ouverture et phrase de clôture."],
  ["  • {ref}, {issue}, {title} et {moc} y sont remplis automatiquement."],
  [""],
  ["Feuille « Plan ACP » (facultative) : le tableau de l'ACP. Il sert à vérifier que chaque exigence est bien couverte par le document prévu."],
];

function requirementCell(template: BlockTemplate): string {
  return template.citation ?? template.requirements.map(requirementKey).join(", ");
}

const mocCell = (ids: string[] | undefined) => (ids ?? []).join(", ");

function librarySheets(library: TemplateLibrary): SheetSpec[] {
  return [
    {
      name: BLOCKS_SHEET,
      widths: [22, 38, 16, 90, 28],
      rows: [
        BLOCK_HEADERS,
        ...library.templates.map((t) => [
          t.documentType,
          requirementCell(t),
          mocCell(t.mocIds),
          t.text ?? "",
          t.source ?? "",
        ]),
      ],
    },
    {
      name: DOCUMENTS_SHEET,
      widths: [22, 38, 16, 70, 50],
      rows: [
        DOCUMENT_HEADERS,
        ...(library.profiles ?? []).map((p) => [
          p.documentType,
          p.name ?? "",
          mocCell(p.mocIds),
          p.introduction ?? "",
          p.conclusion ?? "",
        ]),
      ],
    },
    {
      name: PLAN_SHEET,
      widths: [38, 22, 16],
      rows: [
        PLAN_HEADERS,
        ...(library.plan ?? []).map((line) => [
          requirementKey(line.requirement),
          line.documentType,
          mocCell(line.mocIds),
        ]),
      ],
    },
  ];
}

const guideSheet: SheetSpec = { name: "Mode d'emploi", widths: [130], rows: GUIDE, plain: true };

/** Classeur portant une bibliothèque, prêt à être rechargé. */
export function libraryWorkbook(library: TemplateLibrary): Uint8Array<ArrayBuffer> {
  return createWorkbook([...librarySheets(library), guideSheet]);
}

/** Modèle à remplir, avec des exemples fictifs sur une feuille à part. */
export function templateWorkbook(examples: TemplateLibrary): Uint8Array<ArrayBuffer> {
  const [exampleBlocks] = librarySheets({ templates: examples.templates.slice(0, 6) });
  return createWorkbook([
    guideSheet,
    ...librarySheets({ templates: [] }),
    { ...exampleBlocks, name: "Exemples (non lus)" },
  ]);
}
