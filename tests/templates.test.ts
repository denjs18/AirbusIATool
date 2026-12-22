import { describe, expect, it } from "vitest";
import {
  applyTemplates,
  blockKeyOf,
  companionsOf,
  documentTypesOf,
  EMPTY_LIBRARY,
  forgetTemplate,
  coerceLibrary,
  knownRequirementsFor,
  mergeTemplates,
  templatesFor,
  type BlockTemplate,
} from "../lib/templates";
import { dedupeRequirements, extractOccurrencesFromPage } from "../lib/requirements";

const requirementsOf = (line: string) =>
  dedupeRequirements(extractOccurrencesFromPage(line, 1));

const A_B_C = requirementsOf(
  "CS 25.0671(a) amdt. 23, JAR 25.1301(a) ch. 11, JAR 25.1309(c) ch. 11",
);
const [A, B] = A_B_C;

/** Texte type d'un bloc a deux exigences, avec ses reperes de paragraphe. */
const TEXT_AB = "Purpose is given in §x.x and the fitted label in §x.x.";

/** Redaction differente quand la meme exigence est traitee seule. */
const TEXT_A = "Purpose alone is given in §x.x.";

const TPL_AB: BlockTemplate = {
  documentType: "NOTE",
  requirements: [A, B],
  text: TEXT_AB,
  source: "note 12",
};
const TPL_A: BlockTemplate = {
  documentType: "NOTE",
  requirements: [A],
  text: TEXT_A,
};

const library = mergeTemplates(EMPTY_LIBRARY, [TPL_AB, TPL_A]);

describe("applyTemplates", () => {
  it("restitue le texte du bloc quand toutes ses exigences sont selectionnees", () => {
    const { blocks } = applyTemplates("Note", [A, B], library);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].requirements.map((r) => r.id)).toEqual([A.id, B.id]);
    expect(blocks[0].justification).toBe(TEXT_AB);
  });

  it("restitue une autre redaction quand l'exigence est seule", () => {
    const { blocks } = applyTemplates("Note", [A], library);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].justification).toBe(TEXT_A);
  });

  it("n'applique pas un bloc dont une exigence manque a la selection", () => {
    // B seule : ni le bloc {A, B} ni le bloc {A} ne peuvent s'appliquer.
    const { blocks, uncovered } = applyTemplates("Note", [B], library);
    expect(blocks[0].justification).toBeUndefined();
    expect(uncovered.map((r) => r.id)).toEqual([B.id]);
  });

  it("privilegie le bloc le plus large sur celui qui le recoupe", () => {
    const { blocks } = applyTemplates("Note", A_B_C, library);
    expect(blocks[0].requirements.map((r) => r.id)).toEqual([A.id, B.id]);
    expect(blocks[0].justification).toBe(TEXT_AB);
    // L'exigence restante n'a pas de bloc type : elle reste a rediger.
    expect(blocks[1].justification).toBeUndefined();
  });

  it("laisse sans texte une exigence inconnue de la bibliotheque", () => {
    const { blocks, uncovered } = applyTemplates("Note", A_B_C, library);
    expect(uncovered).toHaveLength(1);
    expect(blocks.filter((b) => !b.justification)).toHaveLength(1);
  });

  it("n'applique pas les blocs d'une autre famille de document", () => {
    const { blocks } = applyTemplates("SSA", [A, B], library);
    expect(blocks.every((block) => block.justification === undefined)).toBe(true);
  });

  it("ignore la casse de la famille de document", () => {
    expect(applyTemplates("note", [A, B], library).blocks[0].justification).toBe(TEXT_AB);
  });

  it("conserve l'ordre de la selection", () => {
    const { blocks } = applyTemplates("Note", A_B_C, library);
    expect(blocks.map((block) => block.requirements[0].id)).toEqual([A.id, A_B_C[2].id]);
  });

  it("rend la bibliotheque vide sans texte et sans regroupement", () => {
    const { blocks } = applyTemplates("Note", A_B_C, EMPTY_LIBRARY);
    expect(blocks).toHaveLength(3);
    expect(blocks.every((block) => block.justification === undefined)).toBe(true);
  });
});

describe("bibliotheque", () => {
  it("liste les familles de documents", () => {
    const wider = mergeTemplates(library, [{ ...TPL_A, documentType: "ssa" }]);
    expect(documentTypesOf(wider)).toEqual(["NOTE", "SSA"]);
  });

  it("liste les exigences qu'un document sait couvrir, avec leur citation", () => {
    const known = knownRequirementsFor(library, "Note");
    expect(known.map((r) => r.id).sort()).toEqual([A.id, B.id].sort());
    // Le qualifieur voyage avec l'exigence : sans lui, la coversheet citerait
    // le mauvais amendement.
    expect(known.find((r) => r.id === A.id)?.qualifier).toBe("Amdt 23");
  });

  it("remplace un bloc type de meme jeu d'exigences", () => {
    const updated = mergeTemplates(library, [{ ...TPL_AB, text: "nouvelle redaction" }]);
    expect(templatesFor(updated, "Note")).toHaveLength(2);
    expect(
      templatesFor(updated, "Note").find((t) => t.requirements.length === 2)?.text,
    ).toBe("nouvelle redaction");
  });

  it("considere un bloc identique quel que soit l'ordre des exigences", () => {
    const reversed = { ...TPL_AB, requirements: [B, A] };
    expect(mergeTemplates(library, [reversed]).templates).toHaveLength(2);
  });

  it("retire un bloc type", () => {
    expect(forgetTemplate(library, TPL_A).templates).toHaveLength(1);
  });

  it("valide la forme d'une bibliotheque", () => {
    expect(coerceLibrary({ templates: [TPL_AB] })).toBeDefined();
    expect(coerceLibrary({ templates: [{ documentType: "X", requirements: [1] }] })).toBeUndefined();
    expect(coerceLibrary(null)).toBeUndefined();
  });

  it("accepte une exigence citee en clair", () => {
    const library = coerceLibrary({
      templates: [{ documentType: "SSA", requirements: ["CS 25.0671(a) amdt. 23"], text: "t" }],
    });
    expect(library?.templates[0].requirements[0].id).toBe("CS 25.671(a)");
    expect(library?.templates[0].requirements[0].qualifier).toBe("Amdt 23");
  });

  /**
   * Forme ecrite par une version anterieure, qui ne gardait que les
   * identifiants. Elle doit etre convertie, sinon tout ce qui lit
   * `template.requirements` tombe sur undefined.
   */
  it("convertit une bibliotheque ecrite au format historique", () => {
    const library = coerceLibrary({
      templates: [{ documentType: "NOTE", requirementIds: ["CS 25.671(a)"], text: "t" }],
    });
    expect(library?.templates[0].requirements.map((r) => r.id)).toEqual(["CS 25.671(a)"]);
  });
});

describe("blocs qui se recoupent", () => {
  const app1 = requirementsOf("CS 25.1309(b) Amdt 27 as interpreted by CRI ZZ-101 Appendix 1");
  const app2 = requirementsOf("CS 25.1309(b) Amdt 27 as interpreted by CRI ZZ-101 Appendix 2");
  const both = mergeTemplates(EMPTY_LIBRARY, [
    { documentType: "SSA", requirements: app1, text: "un" },
    { documentType: "SSA", requirements: app2, text: "deux" },
  ]);

  it("garde deux justifications pour deux appendices du meme CRI", () => {
    expect(both.templates).toHaveLength(2);
    const { blocks } = applyTemplates("SSA", knownRequirementsFor(both, "SSA"), both);
    expect(blocks.map((b) => b.justification)).toEqual(["un", "deux"]);
  });

  it("fait suivre le CRI quand il accompagne toujours l'exigence", () => {
    const one = mergeTemplates(EMPTY_LIBRARY, [{ documentType: "SSA", requirements: app1 }]);
    expect(companionsOf(one, "SSA", app1[0])).toEqual(["CRI ZZ-101 Appendix 1"]);
    // Deux appendices au choix : au redacteur de decider.
    expect(companionsOf(both, "SSA", app1[0])).toEqual([]);
  });

  it("laisse les petits blocs apparaitre quand le grand est scinde", () => {
    const { blocks } = applyTemplates("NOTE", [A, B], library, [blockKeyOf([A, B])]);
    expect(blocks[0].justification).toBe(TEXT_A);
    expect(blocks[1].justification).toBeUndefined();
  });
});
