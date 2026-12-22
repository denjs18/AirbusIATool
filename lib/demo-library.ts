/**
 * Classeur de démonstration.
 *
 * TOUT EST INVENTÉ : l'avion « Heron HX-90 » n'existe pas, le CRI ZZ-101 non
 * plus, et les rédactions ont été écrites pour cette démonstration. Seuls les
 * numéros de paragraphes CS-25, qui sont publics, sont réels.
 *
 * Les données sont écrites comme les cellules d'un classeur et passent par le
 * même lecteur que les fichiers de l'équipe : la démonstration montre donc le
 * comportement exact de l'outil.
 */
import { BLOCKS_SHEET, DOCUMENTS_SHEET, PLAN_SHEET, readSheets, type WorkbookSheet } from "./workbook";
import type { TemplateLibrary } from "./templates";

const BLOCKS: string[][] = [
  ["Document de certification", "Exigences", "Moyens de conformité", "Rédaction", "Coversheet source"],
  [
    "SSA",
    "CS 25.671(c) Amdt 27",
    "3",
    [
      "The {standard} evolution was re-examined failure by failure:",
      "- the list of single failures and the way each one is contained are in §x.x[3.1];",
      "- the combinations that remain possible, with their computed rates, are in §x.x[4.2].",
      "No case leads to the loss of pitch or roll control within the Heron flight envelope.",
    ].join("\n"),
    "HX90-CVS-27-004 issue 1",
  ],
  [
    "SSA",
    "CS 25.1309(b) Amdt 27 as interpreted by CRI ZZ-101 Appendix 2",
    "3",
    [
      "Table 3 of §x.x[3.2] assigns a severity to every failure condition touched by {standard}.",
      "The matching probability targets are met with margin, as computed in §x.x[4.2]. Shared causes between lanes are ruled out in §x.x[5.1].",
    ].join("\n"),
    "HX90-CVS-27-004 issue 1",
  ],
  [
    "SSA",
    "CS 25.1309(c) Amdt 27",
    "3",
    "Crew messages raised after a lane shutdown, and the time left to react, are reviewed in §x.x[3.3]. The review found no message that could mislead the crew.",
    "HX90-CVS-27-004 issue 1",
  ],
  [
    "SSA",
    "CS 25.672(b) Amdt 27",
    "3",
    "§x.x[4.3] shows that the aeroplane stays controllable when yaw damping is lost at any speed up to VMO.",
    "HX90-CVS-27-004 issue 1",
  ],
  [
    "LTR",
    "CS 25.671(a) Amdt 27, CS 25.1301(a) Amdt 27",
    "4",
    [
      "The bench campaign run on the Heron iron bird is reported as follows:",
      "- surface response to stick inputs, over the full travel range: ref. [1] §x.x[2.1];",
      "- behaviour with one hydraulic source removed: ref. [1] §x.x[2.2].",
      "Every test case was passed with {standard} installed.",
    ].join("\n"),
    "HX90-CVS-27-011 issue 1",
  ],
  [
    "LTR",
    "CS 25.671(a) Amdt 27",
    "4",
    "Surface response to stick inputs was measured on the Heron iron bird over the full travel range. Curves and pass criteria are given in §x.x[2.1].",
    "HX90-CVS-27-011 issue 1",
  ],
  [
    "LTR",
    "CS 25.671(b) Amdt 27",
    "4",
    "Swapped-connector trials described in §x.x[3.1] confirm that a {standard} unit cannot be fitted in the wrong bay.",
    "HX90-CVS-27-011 issue 1",
  ],
  [
    "LTR",
    "CS 25.703 Amdt 27",
    "4",
    "The take-off configuration horn sounded in each of the wrong flap and trim settings listed in §x.x[3.2], and stayed silent in the correct ones.",
    "HX90-CVS-27-011 issue 1",
  ],
  [
    "SDD",
    "CS 25.1301(a) Amdt 27, CS 25.1301(b) Amdt 27",
    "1",
    "Chapter x.x[2] gives the purpose of each function carried by {standard}. The label fitted to the unit is drawn in chapter x.x[4].",
    "HX90-CVS-27-002 issue 1",
  ],
  [
    "SDD",
    "CS 25.1322 Amdt 27",
    "1",
    "Colours, wording and priority of the new crew messages are listed in chapter x.x[3].",
    "HX90-CVS-27-002 issue 1",
  ],
  // Une exigence connue dont la rédaction reste à écrire.
  ["SDD", "CS 25.677(b) Amdt 27", "1", "", ""],
];

const DOCUMENTS: string[][] = [
  ["Document de certification", "Nom complet", "Moyens de conformité", "Introduction", "Conclusion"],
  [
    "SSA",
    "System Safety Assessment",
    "3",
    "The attached {title}, reference {ref} issue {issue}, covers the {standard} evolution of the Heron flight controls. It supports, through MoC {moc}, the requirements below:",
    "",
  ],
  [
    "LTR",
    "Laboratory Test Report",
    "4",
    "The attached {title}, reference {ref} issue {issue}, records the bench results obtained with {standard}. It supports, through MoC {moc}, the requirements below:",
    "",
  ],
  ["SDD", "System Description Document", "1", "", ""],
];

const PLAN: string[][] = [
  ["Exigence", "Document de certification", "Moyens de conformité"],
  ["CS 25.671(a) Amdt 27", "LTR", "4"],
  ["CS 25.671(b) Amdt 27", "LTR", "4"],
  ["CS 25.671(c) Amdt 27", "SSA", "3"],
  ["CS 25.672(b) Amdt 27", "SSA", "3"],
  ["CS 25.677(b) Amdt 27", "SDD", "1"],
  // Écart volontaire : aucun bloc du classeur ne traite cette exigence.
  ["CS 25.683 Amdt 27", "LTR", "5"],
  ["CS 25.703 Amdt 27", "LTR", "4"],
  ["CS 25.1301(a) Amdt 27", "SDD, LTR", "1, 4"],
  ["CS 25.1301(b) Amdt 27", "SDD", "1"],
  ["CS 25.1309(b) Amdt 27", "SSA", "3"],
  ["CS 25.1309(c) Amdt 27", "SSA", "3"],
  ["CS 25.1322 Amdt 27", "SDD", "1"],
];

export const DEMO_SHEETS: WorkbookSheet[] = [
  { sheet: BLOCKS_SHEET, data: BLOCKS },
  { sheet: DOCUMENTS_SHEET, data: DOCUMENTS },
  { sheet: PLAN_SHEET, data: PLAN },
];

export function demoLibrary(): TemplateLibrary {
  return readSheets(DEMO_SHEETS).library;
}
