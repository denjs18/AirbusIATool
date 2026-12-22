import readXlsxFile from "read-excel-file/node";
import { describe, expect, it } from "vitest";
import { demoLibrary, DEMO_SHEETS } from "../lib/demo-library";
import { parseBlockRows, readSheets } from "../lib/workbook";
import { libraryWorkbook, templateWorkbook } from "../lib/workbook-export";

const HEADER = ["Document de certification", "Exigences", "Moyens de conformité", "Rédaction"];
const reread = async (bytes: Uint8Array) => readSheets(await readXlsxFile(Buffer.from(bytes)));

describe("lecture des blocs types", () => {
  it("lit les colonnes dans n'importe quel ordre, sans tenir compte des accents", () => {
    const { library, issues } = parseBlockRows([
      ["REDACTION", "Exigences", "Document"],
      ["See §x.x.", "CS 25.671(a) Amdt 27", "ssa"],
    ]);
    expect(issues).toEqual([]);
    expect(library.templates[0].text).toBe("See §x.x.");
  });

  it("signale chaque ligne écartée avec son numéro Excel", () => {
    const { library, issues, rowsRead } = parseBlockRows([
      HEADER,
      ["", "CS 25.671(a)", "", "x"],
      [null, null, null, null],
      ["SSA", "to be defined", "", "x"],
      ["SSA", "CS 25.671(a)", "3", "x"],
    ]);
    expect(rowsRead).toBe(3);
    expect(library.templates).toHaveLength(1);
    expect(issues.map((i) => [i.row, i.rejected])).toEqual([
      [2, true],
      [4, true],
    ]);
  });

  it("ne confond pas deux appendices, mais signale un vrai doublon", () => {
    const row = (appendix: number, text: string) => [
      "SSA",
      `CS 25.1309(b) as interpreted by CRI ZZ-101 Appendix ${appendix}`,
      "3",
      text,
    ];
    const { library, issues } = parseBlockRows([HEADER, row(1, "a"), row(2, "b"), row(2, "c")]);
    expect(library.templates.map((t) => t.text)).toEqual(["a", "c"]);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain("ligne 3");
  });

  it("garde l'intitulé quand il dit plus que les références", () => {
    const { library } = parseBlockRows([
      HEADER,
      ["SSA", "CS 25.1309(b) as interpreted by CRI ZZ-101 Appendix 2", "3", "x"],
      ["SSA", "CS 25.671(a), CS 25.1301(a)", "3", "x"],
    ]);
    expect(library.templates.map((t) => t.citation)).toEqual([
      "CS 25.1309(b) as interpreted by CRI ZZ-101 Appendix 2",
      undefined,
    ]);
  });

  it("refuse clairement une feuille sans en-têtes", () => {
    const { issues } = readSheets([{ sheet: "Feuil1", data: [["a", "b"]] }]);
    expect(issues[0]).toMatchObject({ rejected: true, row: 0 });
  });

  it("retrouve les blocs dans un onglet renommé, sans lire les exemples", () => {
    const data = [HEADER, ["SSA", "CS 25.671(a)", "3", "x"]];
    expect(readSheets([{ sheet: "Mes textes", data }]).library.templates).toHaveLength(1);
    expect(readSheets([{ sheet: "Exemples (non lus)", data }]).library.templates).toHaveLength(0);
  });
});

describe("feuilles Documents et Plan ACP", () => {
  const { library, issues } = readSheets(DEMO_SHEETS);

  it("lit les fiches des documents et le tableau de l'ACP", () => {
    expect(library.profiles?.find((p) => p.documentType === "SSA")?.name).toBe(
      "System Safety Assessment",
    );
    // Une cellule « SDD, LTR » vaut deux lignes.
    expect(library.plan?.filter((l) => l.requirement.id === "CS 25.1301(a)")).toHaveLength(2);
    expect(issues.every((i) => !i.rejected)).toBe(true);
  });
});

describe("écriture du classeur", () => {
  it("produit un fichier Excel que l'outil relit à l'identique", async () => {
    const { library } = await reread(libraryWorkbook(demoLibrary()));
    expect(library).toEqual(demoLibrary());
  });

  it("garde les signes spéciaux et n'écrit jamais de formule", async () => {
    const text = '=HYPERLINK("x") <b> & "§x.x[1]"\nline 2';
    const source = parseBlockRows([HEADER, ["SSA", "CS 25.671(a)", "3", text]]).library;
    const { library } = await reread(libraryWorkbook(source));
    expect(library.templates[0].text).toBe(text);
  });

  it("donne un modèle vierge dont les exemples ne sont pas lus", async () => {
    const { library, rowsRead } = await reread(templateWorkbook(demoLibrary()));
    expect(library.templates).toEqual([]);
    expect(rowsRead).toBe(0);
  });
});
