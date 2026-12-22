import { describe, expect, it } from "vitest";
import {
  checkChapters,
  extractChapters,
  findChapter,
  nearestChapters,
  readHeading,
  tokenize,
} from "../lib/chapters";

const page = (text: string, number = 1) => ({ page: number, text });

describe("readHeading", () => {
  it("lit un titre numéroté et une annexe", () => {
    expect(readHeading("4.3.2 Zonal analysis")).toEqual({ number: "4.3.2", title: "Zonal analysis" });
    expect(readHeading("APPENDIX 1 - Open points")).toEqual({
      number: "Appendix 1",
      title: "Open points",
    });
    expect(readHeading("Appendix B: Tool list")?.number).toBe("Appendix B");
  });

  it("écarte sommaire, phrases et valeurs numériques", () => {
    expect(readHeading("4.3 Results ............ 14")).toBeUndefined();
    expect(readHeading("4.3 Results . . . . . 14")).toBeUndefined();
    expect(readHeading("12 failures were recorded during the campaign")).toBeUndefined();
    expect(readHeading("3 Analysis is performed as described below.")).toBeUndefined();
    expect(readHeading("25.671 General, control systems")).toBeUndefined();
    expect(readHeading("Appendix 3 of the plan applies here.")).toBeUndefined();
  });
});

describe("extractChapters", () => {
  it("rattache le corps, la page et l'ordre du document", () => {
    const chapters = extractChapters([
      page("1 Introduction\nPurpose of the document."),
      page("1.1 Scope\nPrimary controls.\n2 Results\nAll objectives met.", 2),
    ]);
    expect(chapters.map((c) => [c.number, c.page])).toEqual([["1", 1], ["1.1", 2], ["2", 2]]);
    expect(chapters[2].body).toBe("All objectives met.");
  });

  it("garde le chapitre et non sa ligne de sommaire sans points de conduite", () => {
    const chapters = extractChapters([
      page("1 Introduction 2\n2 Results 3"),
      page("1 Introduction\nReal text.", 2),
      page("2 Results\nReal results.", 3),
    ]);
    expect(chapters.find((c) => c.number === "2")).toMatchObject({ page: 3, title: "Results" });
    expect(chapters).toHaveLength(2);
  });

  it("ne coupe pas un chapitre sur son titre répété en en-tête de page", () => {
    const chapters = extractChapters([
      page("3 Safety analysis\nFirst part."),
      page("3 Safety analysis\nSecond part.", 2),
    ]);
    expect(chapters).toHaveLength(1);
    expect(chapters[0].body).toBe("First part. Second part.");
  });

  it("rend les annexes désignables, y compris quand le titre est à la ligne", () => {
    const chapters = extractChapters([page("5 Conclusion\nDone.\nAPPENDIX 1\nOpen problem reports\nNone.")]);
    expect(findChapter(chapters, "appendix 1")).toMatchObject({ title: "Open problem reports" });
  });
});

describe("contrôle d'une saisie", () => {
  const chapters = extractChapters([
    page("3 Analysis\nx\n3.1 Method\nx\n3.2 Results\nx\nAppendix B Tools\nx"),
  ]);

  it("retrouve plusieurs chapitres et signale les absents", () => {
    const check = checkChapters("3.1, 3.9 & Appendix B", chapters);
    expect(check.found.map((c) => c.number)).toEqual(["3.1", "Appendix B"]);
    expect(check.missing).toEqual(["3.9"]);
  });

  it("propose les voisins d'un chapitre absent", () => {
    expect(nearestChapters("3.9", chapters).map((c) => c.number)).toEqual(["3", "3.1", "3.2"]);
    expect(nearestChapters("9", chapters)).toEqual([]);
  });

  it("accepte les façons courantes d'écrire un chapitre", () => {
    for (const value of ["3.1", "§3.1", "ch. 3.1", "Chapter 3.1"]) {
      expect(findChapter(chapters, value)?.number).toBe("3.1");
    }
  });
});

describe("tokenize", () => {
  it("ignore accents, casse, ponctuation et mots outils", () => {
    expect(tokenize("L'analyse de Sécurité, for the SYSTEM")).toEqual(["analyse", "securite", "system"]);
  });
});
