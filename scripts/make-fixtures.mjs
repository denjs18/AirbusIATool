/**
 * Génère les PDF fictifs de la démonstration.
 *
 * TOUT EST INVENTÉ : avion, références, résultats. Aucun contenu réel n'entre
 * dans ce dépôt, qui est public. Les numéros de chapitres diffèrent exprès de
 * ceux que rappelle le classeur de démonstration : c'est ce qui se passe quand
 * un document change d'édition, et c'est ce que l'outil aide à rattraper.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const OUT_DIR = join("public", "fixtures");
const MARGIN = 56;

const t = (text) => ({ text, bold: true });
const NOTICE = "FICTITIOUS DOCUMENT - invented for a software demonstration.";

async function writePdf(fileName, pages) {
  const pdf = await PDFDocument.create();
  // Dates fixes : régénérer sans rien changer ne modifie pas les fichiers.
  pdf.setCreationDate(new Date("2026-01-01T00:00:00Z"));
  pdf.setModificationDate(new Date("2026-01-01T00:00:00Z"));
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  pages.forEach((lines, index) => {
    const page = pdf.addPage([595, 842]);
    let y = 842 - MARGIN;
    for (const line of lines) {
      const title = typeof line === "object";
      if (title) y -= 6;
      page.drawText(title ? line.text : line, {
        x: MARGIN,
        y,
        size: title ? 13 : 10,
        font: title ? bold : font,
        color: title ? rgb(0.06, 0.14, 0.24) : rgb(0.15, 0.16, 0.18),
      });
      y -= title ? 20 : 15;
    }
    page.drawText(`${fileName.replace(/\.pdf$/, "")} - page ${index + 1}`, {
      x: MARGIN,
      y: 30,
      size: 8,
      font,
      color: rgb(0.45, 0.48, 0.52),
    });
  });

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, fileName), await pdf.save());
  console.log(`[fixtures] ${fileName} (${pages.length} pages)`);
}

const cover = (title, ref, issue) => [
  t(title),
  "",
  `Document reference: ${ref}`,
  `Title: ${title}`,
  `Issue: ${issue}`,
  "Date: 2026-03-02",
  "ATA chapter: 27",
  "Programme: Heron HX-90",
  "",
  NOTICE,
  "",
];

const plan = [
  [
    ...cover("Aircraft Certification Plan", "HX90-ACP-27", "3"),
    t("1 Purpose"),
    "This plan lists the requirements touched by the flight control evolution",
    "FC-Std 7 of the Heron, and the document that answers each of them.",
  ],
  [
    t("2 Certification basis"),
    "The basis is CS-25 at amendment 27, completed by one review item, CRI ZZ-101.",
    "",
    t("2.1 Flight controls"),
    "- CS 25.671(a) Amdt 27 Operation of the controls. MoC: 4.",
    "- CS 25.671(b) Amdt 27 Incorrect assembly. MoC: 4.",
    "- CS 25.671(c) Amdt 27 Failures and jamming. MoC: 3.",
    "- CS 25.672(b) Amdt 27 Loss of augmentation. MoC: 3.",
    "- CS 25.677(b) Amdt 27 Trim indication. MoC: 1.",
    "- CS 25.683 Amdt 27 Operation tests. MoC: 5.",
    "- CS 25.703 Amdt 27 Take-off warning. MoC: 4.",
    "",
    t("2.2 Systems"),
    "- CS 25.1301(a) Amdt 27 Intended function. MoC: 1 and 4.",
    "- CS 25.1301(b) Amdt 27 Labelling. MoC: 1.",
    "- CS 25.1309(b) Amdt 27 as interpreted by CRI ZZ-101 Appendix 2. MoC: 3.",
    "- CS 25.1309(c) Amdt 27 Crew information. MoC: 3.",
    "- CS 25.1322 Amdt 27 Crew alerting. MoC: 1.",
  ],
  [
    t("3 Compliance documents"),
    "- HX90-27-SSA-004 System Safety Assessment (SSA)",
    "- HX90-27-LTR-011 Laboratory Test Report (LTR)",
    "- HX90-27-SDD-002 System Description Document (SDD)",
  ],
];

const safety = [
  [
    ...cover("System Safety Assessment", "HX90-27-SSA-004", "2"),
    t("Contents"),
    "1 Introduction ........................................ 2",
    "2 System overview ..................................... 2",
    "3 Failure conditions .................................. 3",
    "4 Analyses ............................................ 4",
    "5 Independence ........................................ 5",
    "Appendix A Failure rate sources ....................... 6",
  ],
  [
    t("1 Introduction"),
    "This assessment covers the evolution FC-Std 7 of the Heron flight controls.",
    t("2 System overview"),
    "Two flight control units drive the elevators, ailerons and rudder.",
    t("2.1 Changes since issue 1"),
    "A chapter was added on single failures, so later sections were renumbered.",
  ],
  [
    t("3 Failure conditions"),
    "Failure conditions are numbered FC-01 to FC-14.",
    t("3.1 Method"),
    "Each function is taken in turn and its loss or erroneous output is examined.",
    t("3.2 Single failures and containment"),
    "The list of single failures is given with the way each one is contained:",
    "detection by the opposite lane, then disconnection of the faulty lane.",
    t("3.3 Severity of failure conditions"),
    "Table 3 assigns a severity to every failure condition, from minor to",
    "catastrophic, with the effect on the aeroplane and its occupants.",
    t("3.4 Crew messages after a lane shutdown"),
    "Messages shown to the crew are reviewed, with the time left to react.",
  ],
  [
    t("4 Analyses"),
    "Numerical results use the failure rates of Appendix A.",
    t("4.1 Fault trees"),
    "One fault tree is built per catastrophic failure condition.",
    t("4.2 Combinations and computed rates"),
    "Remaining combinations are listed with their computed probability. All",
    "probability targets are met with margin.",
    t("4.3 Loss of yaw damping"),
    "The aeroplane stays controllable without yaw damping at any speed up to VMO.",
  ],
  [
    t("5 Independence"),
    "The two lanes use different processors and separate power supplies.",
    t("5.1 Zonal review"),
    "Routing of the harnesses in the avionics bay was inspected.",
    t("5.2 Shared causes between lanes"),
    "Shared causes are ruled out: no common part, software or supply remains.",
  ],
  [t("Appendix A Failure rate sources"), "Rates come from an invented reliability handbook."],
];

const bench = [
  [...cover("Laboratory Test Report", "HX90-27-LTR-011", "2"), t("1 Test means"), "Tests were run on the Heron iron bird with FC-Std 7 installed."],
  [
    t("2 Surface control tests"),
    "Stick inputs were injected at each of the two pilot stations.",
    t("2.1 Surface response to stick inputs"),
    "Response curves and pass criteria are given over the full travel range.",
    t("2.2 One hydraulic source removed"),
    "Behaviour with one hydraulic source removed stays within the pass criteria.",
  ],
  [
    t("3 Installation and warning tests"),
    "These tests were repeated after the harness change.",
    t("3.1 Take-off configuration horn"),
    "The horn sounded in each wrong flap and trim setting listed in table 5.",
    t("3.2 Swapped connectors"),
    "Swapped connector trials confirm that a unit cannot be fitted in the wrong bay.",
  ],
  [t("4 Results"), "All 42 test cases were passed."],
];

const previousCoversheet = [
  [
    "HX90-CVS-27-015 issue 1",
    NOTICE,
    "Compliance Statement",
    "The attached Brake Assist Note (BAN) covers FC-Std 6 and is provided as Mean of",
    "Compliance n\u00b01 for the following certification requirements:",
    "",
    "\u2022 CS 25.735(b) Amdt 27",
    "Pedal effort with one brake circuit lost is plotted in \u00a72.4, and the stopping distance",
    "in \u00a72.5.",
    "",
    "\u2022 CS 25.735(c) Amdt 27, CS 25.1301(a) Amdt 27",
    "MoC 1, 5",
    "The note describes:",
    "- the brake commands given to each pilot (chapter 3);",
    "- the parking brake light and its test on ground (\u00a73.2, \u00a73.3).",
    "",
    "This demonstrates compliance with CS 25.735 as interpreted by CRI ZZ-101 Appendix 1.",
  ],
];

await writePdf("HX90-ACP-27_Iss3.pdf", plan);
await writePdf("HX90-27-SSA-004_Iss2.pdf", safety);
await writePdf("HX90-27-LTR-011_Iss2.pdf", bench);
await writePdf("HX90-CVS-27-015_Iss1.pdf", previousCoversheet);
