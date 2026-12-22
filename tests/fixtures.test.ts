/**
 * Chaîne complète sur les PDF de démonstration : si ces tests tombent, la
 * démonstration ne marche plus.
 */
import { describe, expect, it } from "vitest";
import { queryForSlot, rankLexical } from "../lib/chapter-search";
import { extractChapters } from "../lib/chapters";
import { importCoversheets, reflow, toTemplates } from "../lib/coversheet-import";
import { DEMO_FILES } from "../lib/demo";
import { demoLibrary } from "../lib/demo-library";
import { looksScanned, mocIdsOf, parsePlan } from "../lib/parse-acp";
import { requirementKey } from "../lib/requirements";
import { templatesFor } from "../lib/templates";
import { extractPdfTextNode } from "./pdf-node";

const read = (name: string) => extractPdfTextNode(`public/fixtures/${name}`);
const [acp, ssa, ltr, old] = await Promise.all([
  read(DEMO_FILES.acp),
  read(DEMO_FILES.SSA),
  read(DEMO_FILES.LTR),
  read(DEMO_FILES.coversheet),
]);

describe("ACP", () => {
  const plan = parsePlan(acp);

  it("retrouve toutes les exigences du classeur de démonstration", () => {
    const keys = plan.requirements.map(requirementKey);
    for (const line of demoLibrary().plan ?? []) expect(keys).toContain(requirementKey(line.requirement));
    expect(plan.header.programme).toBe("Heron HX-90");
  });

  it("rattache chaque exigence à sa section et à ses MoC", () => {
    const row = plan.occurrences.find((o) => o.id === "CS 25.672(b)")!;
    expect(row).toMatchObject({ page: 2, section: "2.1 Flight controls" });
    expect(mocIdsOf(plan, row)).toEqual(["3"]);
  });

  it("reconnaît un PDF numérisé, sans texte", () => {
    expect(looksScanned(acp)).toBe(false);
    expect(looksScanned({ sourceName: "x", pageCount: 2, pages: [{ page: 1, text: "" }, { page: 2, text: "3" }] })).toBe(true);
  });
});

describe("documents joints", () => {
  const chapters = extractChapters(ssa.pages);

  it("relève la structure, appendice compris, à la bonne page", () => {
    expect(chapters.map((c) => c.number)).toEqual([
      "1", "2", "2.1", "3", "3.1", "3.2", "3.3", "3.4", "4", "4.1", "4.2", "4.3", "5", "5.1", "5.2", "Appendix A",
    ]);
    expect(chapters.find((c) => c.number === "3.2")?.page).toBe(3);
  });

  it("met en tête le bon chapitre pour chaque repère, malgré la renumérotation", () => {
    const best = (type: string, block: number, slot: number, source = chapters) =>
      rankLexical(queryForSlot(templatesFor(demoLibrary(), type)[block].text!, slot), source)[0]?.chapter.number;
    expect(best("SSA", 0, 0)).toBe("3.2");
    expect(best("SSA", 0, 1)).toBe("4.2");
    expect(best("SSA", 1, 0)).toBe("3.3");
    expect(best("SSA", 1, 2)).toBe("5.2");
    expect(best("SSA", 2, 0)).toBe("3.4");
    expect(best("SSA", 3, 0)).toBe("4.3");
    const bench = extractChapters(ltr.pages);
    expect(best("LTR", 0, 0, bench)).toBe("2.1");
    expect(best("LTR", 0, 1, bench)).toBe("2.2");
    expect(best("LTR", 2, 0, bench)).toBe("3.2");
    expect(best("LTR", 3, 0, bench)).toBe("3.1");
  });
});

describe("reprise d'une ancienne coversheet", () => {
  const [sheet, ...others] = importCoversheets(old.pages);

  it("sépare introduction, blocs et conclusion", () => {
    expect(others).toEqual([]);
    expect(sheet.documentType).toBe("BAN");
    expect(sheet.profile.mocIds).toEqual(["1"]);
    expect(sheet.profile.introduction).toMatch(/^The attached Brake Assist Note/);
    expect(sheet.profile.conclusion).toMatch(/^This demonstrates compliance/);
    expect(sheet.blocks.map((b) => [b.citation, b.mocIds])).toEqual([
      ["CS 25.735(b) Amdt 27", []],
      ["CS 25.735(c) Amdt 27, CS 25.1301(a) Amdt 27", ["1", "5"]],
    ]);
  });

  it("change chaque chapitre cité en repère qui rappelle l'ancien numéro", () => {
    expect(sheet.blocks[0].text).toBe(
      "Pedal effort with one brake circuit lost is plotted in §x.x[2.4], and the stopping distance in §x.x[2.5].",
    );
    expect(sheet.blocks[1].text.split("\n")).toEqual([
      "The note describes:",
      "- the brake commands given to each pilot (chapter x.x[3]);",
      "- the parking brake light and its test on ground (§x.x[3.2], §x.x[3.3]).",
    ]);
  });

  it("donne des lignes de classeur", () => {
    const rows = toTemplates(sheet, "ban", "old.pdf");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ documentType: "BAN", source: "old.pdf" });
  });

  it("ne prend pas une phrase qui cite une exigence pour un titre", () => {
    const [read] = importCoversheets([
      { page: 1, text: "CS 25.671(a)\nCS 25.671(a) is met by design.\nSee §4." },
    ]);
    expect(read.blocks).toHaveLength(1);
    expect(read.blocks[0].text).toContain("is met by design");
  });

  it("recolle les lignes coupées", () => {
    expect(reflow(["one long line that is", "cut here.", "- item"])).toBe("one long line that is cut here.\n- item");
  });
});
