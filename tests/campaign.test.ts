import { describe, expect, it } from "vitest";
import {
  campaignVariables,
  coerceCampaign,
  composeSections,
  editSection,
  EMPTY_CAMPAIGN,
  newCoversheet,
  nextEditionLibrary,
  openIssues,
  progressOf,
  removeSection,
  type Campaign,
  type CoversheetDraft,
} from "../lib/campaign";
import { coverageOf, covers } from "../lib/coverage";
import { buildCoversheet, renderMarkdown } from "../lib/coversheet";
import { demoCampaign } from "../lib/demo";
import { demoLibrary } from "../lib/demo-library";
import { renderDocx } from "../lib/docx";
import { parseRequirementList, requirementKey } from "../lib/requirements";
import { knownRequirementsFor } from "../lib/templates";

const library = demoLibrary();
const campaign: Campaign = {
  ...EMPTY_CAMPAIGN,
  programme: "Heron HX-90",
  variables: { standard: "FC-Std 7" },
};
const LTR: CoversheetDraft = {
  ...newCoversheet("LTR", "1"),
  ref: "CVS-1",
  selected: knownRequirementsFor(library, "LTR").map(requirementKey),
  enclosed: [{ ref: "LTR-011", issue: "2", title: "Laboratory Test Report" }],
};
const sectionsOf = (draft: CoversheetDraft, c = campaign) => composeSections(c, library, draft);

/** Pointe tous les repères, chacun avec un chapitre. */
function filled(draft: CoversheetDraft): CoversheetDraft {
  const fills: Record<string, string> = {};
  for (const s of sectionsOf(draft)) for (let i = 0; i < s.slots; i += 1) fills[`${s.key}#${i}`] = "9.9";
  return { ...draft, fills };
}

describe("montage d'une coversheet", () => {
  it("met les valeurs communes et automatiques dans le texte", () => {
    const [intro, first] = sectionsOf(LTR);
    expect(intro.text).toBe(
      "The attached Laboratory Test Report, reference LTR-011 issue 2, records the bench results obtained with FC-Std 7. It supports, through MoC 4, the requirements below:",
    );
    expect(first.heading).toBe("CS 25.671(a) Amdt 27, CS 25.1301(a) Amdt 27");
  });

  it("scinder un bloc fait place au bloc plus petit, puis à un bloc à rédiger", () => {
    const [, first] = sectionsOf(LTR);
    expect(first.splittable).toBe(true);
    const headings = sectionsOf({ ...LTR, split: [first.key] }).map((s) => s.heading);
    expect(headings).toContain("CS 25.671(a) Amdt 27");
    expect(headings).toContain("CS 25.1301(a) Amdt 27");
  });

  it("retirer un bloc décoche ses exigences", () => {
    const sections = sectionsOf(LTR);
    const next = removeSection(LTR, sections, sections[1].key);
    expect(sectionsOf(next).some((s) => s.heading.includes("25.1301"))).toBe(false);
  });

  it("corriger un texte garde les chapitres déjà pointés", () => {
    const draft = filled(LTR);
    const section = sectionsOf(draft)[1];
    const next = editSection(draft, section, `New sentence. ${section.source}`);
    const after = sectionsOf(next)[1];
    expect(after.edited).toBe(true);
    expect(after.text).toContain("New sentence.");
    expect(after.fills).toEqual(section.fills);
  });
});

describe("points ouverts", () => {
  it("liste chaque trou, puis plus rien quand tout est pointé", () => {
    const sections = sectionsOf(LTR);
    const issues = openIssues(campaign, library, LTR, sections);
    expect(issues.filter((i) => i.kind === "chapter")).toHaveLength(4);
    expect(progressOf(sections).ratio).toBeLessThan(1);

    const done = filled(LTR);
    expect(openIssues(campaign, library, done, sectionsOf(done))).toEqual([]);
    expect(progressOf(sectionsOf(done)).ratio).toBe(1);
  });

  it("signale une valeur commune absente et une rédaction vide", () => {
    const empty = { ...campaign, variables: {} };
    const draft = { ...LTR, documentType: "SDD", selected: ["CS 25.677(b) Amdt 27", "CS 25.1301(a) Amdt 27", "CS 25.1301(b) Amdt 27"] };
    const kinds = openIssues(empty, library, draft, sectionsOf(draft, empty)).map((i) => i.kind);
    expect(kinds).toContain("variable");
    expect(kinds).toContain("text");
  });

  it("signale une exigence cochée que le classeur ne porte plus", () => {
    const draft = { ...LTR, selected: [...LTR.selected, "CS 25.9999"] };
    const [first] = openIssues(campaign, library, draft, sectionsOf(draft));
    expect(first).toMatchObject({ kind: "selection", blocking: true });
    expect(first.message).toContain("CS 25.9999");
  });

  it("signale sans bloquer un chapitre absent du document chargé", () => {
    const done = filled(LTR);
    const issues = openIssues(campaign, library, done, sectionsOf(done), {
      0: [{ number: "1", title: "Scope", page: 1, body: "" }],
    });
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.every((i) => i.kind === "unknown-chapter" && !i.blocking)).toBe(true);
  });
});

describe("document produit", () => {
  const produce = (draft: CoversheetDraft, c = campaign) => {
    const sections = sectionsOf(draft, c);
    return buildCoversheet(c, library, draft, sections, openIssues(c, library, draft, sections), "2026-01-02");
  };

  it("est en anglais, sans indication de recherche, et marqué DRAFT s'il a des trous", () => {
    const text = renderMarkdown(produce(LTR));
    expect(text).toContain("DRAFT – 4 open items");
    expect(text).toContain("§x.x");
    expect(text).not.toMatch(/\[2\.1\]|\[3\.\d\]/);
    expect(text).not.toMatch(/[éèàçù]/);
  });

  it("est propre une fois complet", () => {
    const text = renderMarkdown(produce(filled(LTR)));
    expect(text).not.toMatch(/DRAFT|TO BE COMPLETED|x\.x|\{/);
  });

  it("marque comme trou une information automatique absente", () => {
    const text = renderMarkdown(produce({ ...LTR, enclosed: [{ ref: "", issue: "", title: "" }] }));
    expect(text).toContain("reference [TO BE COMPLETED] issue [TO BE COMPLETED]");
  });

  it("donne un fichier Word où les trous sont surlignés", () => {
    const word = new TextDecoder().decode(renderDocx(produce(LTR)));
    expect(word.startsWith("PK")).toBe(true);
    expect(word).toContain('<w:highlight w:val="yellow"/></w:rPr><w:t xml:space="preserve">§x.x</w:t>');
    expect(word).toContain('<w:pStyle w:val="ListBullet"/>');
    expect(new TextDecoder().decode(renderDocx(produce(filled(LTR))))).not.toContain("w:highlight");
  });
});

describe("édition suivante", () => {
  it("les chapitres pointés deviennent les indications du prochain classeur", () => {
    const next = nextEditionLibrary({ ...campaign, coversheets: [filled(LTR)] }, library);
    const block = next.templates.find((t) => t.documentType === "LTR" && t.requirements.length === 2);
    expect(block?.text).toContain("§x.x[9.9]");
    expect(block?.text).toContain("{standard}");
    expect(block?.source).toBe("CVS-1");
    // Les autres documents et le plan restent intacts.
    expect(next.templates).toHaveLength(library.templates.length);
    expect(next.plan).toEqual(library.plan);
  });
});

describe("couverture", () => {
  const one = (text: string) => parseRequirementList(text)[0];

  it("compare les alinéas", () => {
    expect(covers(one("CS 25.1309(b)(c)"), one("CS 25.1309(c)"))).toBe("exact");
    expect(covers(one("CS 25.671"), one("CS 25.671(a)"))).toBe("paragraph");
    expect(covers(one("CS 25.1309(b)"), one("CS 25.1309(b)(c)"))).toBe("partial");
    expect(covers(one("CS 25.671(a)"), one("CS 25.671(b)"))).toBeUndefined();
    expect(covers(one("CS 25.671(a) Amdt 23"), one("CS 25.671(a) Amdt 27"))).toBeUndefined();
  });

  const demo = demoCampaign(library);
  const prepared = [filled({ ...LTR }), demo.coversheets[0]].map((draft) => {
    const c = { ...demo, coversheets: [draft] };
    const sections = composeSections(c, library, draft);
    return { draft, sections, ready: openIssues(c, library, draft, sections).every((i) => !i.blocking) };
  });
  const report = coverageOf(demo, library, prepared);
  const state = (key: string) => report.rows.find((row) => row.key.startsWith(key))?.state;

  it("donne l'état de chaque exigence du plan", () => {
    expect(state("CS 25.671(b)")).toBe("done");
    expect(state("CS 25.671(c)")).toBe("progress");
    expect(state("CS 25.1322")).toBe("known");
    expect(state("CS 25.683")).toBe("missing");
  });

  it("exige tous les documents attendus, pas un seul", () => {
    // LTR est rédigé, mais l'ACP attend aussi le SDD.
    expect(state("CS 25.1301(a)")).toBe("known");
  });
});

describe("fichier de campagne", () => {
  it("se relit à l'identique, et refuse un fichier étranger", () => {
    const demo = demoCampaign(library);
    expect(coerceCampaign(JSON.parse(JSON.stringify(demo)))).toEqual(demo);
    expect(coerceCampaign({ templates: [] })).toBeUndefined();
    expect(coerceCampaign({ version: 1, coversheets: [{ documentType: "SSA" }] })?.coversheets[0].enclosed).toHaveLength(1);
  });

  it("ne demande que les valeurs utiles aux coversheets de la campagne", () => {
    expect(campaignVariables(demoCampaign(library), library)).toEqual(["standard"]);
  });
});
