"use client";

/**
 * Atelier : une coversheet, en plein écran, en trois temps.
 *
 *  1. Exigences : ce que la coversheet couvre, et ses documents joints ;
 *  2. Rédaction : la feuille à gauche, le document joint à droite ;
 *  3. Export : ce qui manque encore, et le fichier Word.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { DocumentPane } from "./document-pane";
import { gapId, PaperSection, sameGap, type GapRef } from "./paper";
import { Button, Field, FileButton, Notice, Panel, ProgressBar } from "./ui";
import type { Prepared, Work } from "./use-work";
import {
  AUTOMATIC_VARIABLES,
  chaptersFor,
  editSection,
  mocIdsOfDraft,
  removeSection,
  variableValues,
  type CoversheetDraft,
  type EnclosedDocument,
  type OpenIssue,
} from "@/lib/campaign";
import { checkChapters } from "@/lib/chapters";
import { covers } from "@/lib/coverage";
import { buildCoversheet, draftNotice, renderMarkdown, splitGaps } from "@/lib/coversheet";
import { DEMO_FILES, demoFile, describeLoadError } from "@/lib/demo";
import { renderDocx } from "@/lib/docx";
import { DOCX_TYPE, downloadBytes, downloadText, safeFileName } from "@/lib/download";
import { parseHeader } from "@/lib/headers";
import { describeMoc } from "@/lib/moc";
import { documentRankForSlot, splitPlaceholders } from "@/lib/placeholders";
import { requirementKey } from "@/lib/requirements";
import { companionsOf, knownRequirementsFor, normalizeDocumentType, profileFor } from "@/lib/templates";

const STEPS = [
  ["scope", "Exigences"],
  ["write", "Rédaction"],
  ["export", "Export"],
] as const;
type Step = (typeof STEPS)[number][0];

export function Workshop({ work, prepared, onClose }: { work: Work; prepared: Prepared; onClose: () => void }) {
  const { draft, sections, issues, progress } = prepared;
  const { campaign, library } = work;
  const [step, setStep] = useState<Step>(draft.selected.length ? "write" : "scope");
  const [active, setActive] = useState<GapRef>();
  const [busy, setBusy] = useState<number>();
  const [error, setError] = useState<string>();

  const update = useCallback(
    (change: (d: CoversheetDraft) => CoversheetDraft) => work.updateCoversheet(draft.id, change),
    [work, draft.id],
  );

  const gaps = useMemo<GapRef[]>(
    () => sections.flatMap((s) => Array.from({ length: s.slots }, (_, slot) => ({ section: s.key, slot }))),
    [sections],
  );

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  async function load(index: number, source: () => Promise<File | ArrayBuffer>, name: string) {
    setBusy(index);
    setError(undefined);
    try {
      const loaded = await work.loadDocument(draft.id, index, await source(), name);
      // La page de garde renseigne ce qui n'a pas encore été saisi.
      const header = parseHeader(loaded.pdf.text.pages[0]?.text ?? "");
      update((d) => ({
        ...d,
        enclosed: d.enclosed.map((doc, i) =>
          i === index
            ? {
                ref: doc.ref || header.documentRef || "",
                issue: doc.issue || header.issue || "",
                title: doc.title || header.title || "",
              }
            : doc,
        ),
      }));
    } catch (cause) {
      setError(describeLoadError(cause));
    }
    setBusy(undefined);
    // Le document est là : on reprend la main dans la phrase en cours.
    if (active) go(active);
  }

  const demoName = work.demo ? (DEMO_FILES as Record<string, string>)[normalizeDocumentType(draft.documentType)] : undefined;

  function fill(gap: GapRef, value: string) {
    const field = `${gap.section}#${gap.slot}`;
    update((d) => {
      const fills = { ...d.fills };
      if (value) fills[field] = value;
      else delete fills[field];
      return { ...d, fills };
    });
  }

  const go = useCallback((gap: GapRef | undefined) => {
    setActive(gap);
    if (!gap) return;
    // Après l'affichage : le repère peut venir d'une autre étape.
    setTimeout(() => {
      const input = document.getElementById(gapId(gap));
      input?.focus({ preventScroll: true });
      // Sur téléphone, le document occupe le bas de l'écran.
      const narrow = window.matchMedia("(max-width: 900px)").matches;
      input?.scrollIntoView({ block: narrow ? "start" : "center", behavior: "smooth" });
    }, 30);
  }, []);

  const neighbour = (gap: GapRef, by: 1 | -1) =>
    gaps[(gaps.findIndex((g) => sameGap(g, gap)) + by + gaps.length) % gaps.length];

  const isOpen = (gap: GapRef) => !sections.find((s) => s.key === gap.section)?.fills[gap.slot]?.trim();

  const remaining = gaps.filter(isOpen).length;

  /** Après une citation, le prochain repère encore vide. */
  function cite(gap: GapRef, chapter: string) {
    fill(gap, chapter);
    const at = gaps.findIndex((g) => sameGap(g, gap));
    const rest = [...gaps.slice(at + 1), ...gaps.slice(0, at)];
    const next = rest.find(isOpen);
    if (next) go(next);
    else setActive(undefined);
  }

  function goToIssue(issue: OpenIssue) {
    if (issue.kind === "header" || issue.kind === "selection") return setStep("scope");
    setStep("write");
    if (issue.section !== undefined && issue.slot !== undefined) go({ section: issue.section, slot: issue.slot });
    else if (issue.section) {
      const id = `section-${gapId({ section: issue.section, slot: 0 })}`;
      setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: "center" }), 60);
    }
  }

  // Repère en cours, et document qu'il désigne : "ref. [2] §x.x" vise le second.
  const section = sections.find((s) => s.key === active?.section);
  const documentIndex = Math.min(
    section && active ? (documentRankForSlot(section.source, active.slot) ?? 1) - 1 : 0,
    draft.enclosed.length - 1,
  );
  const part = section && splitPlaceholders(section.source).find((p) => p.kind === "slot" && p.index === active?.slot);
  const enclosed = draft.enclosed[documentIndex];
  const loadedChapters = Object.fromEntries(
    draft.enclosed.map((_, i) => [i, work.documentOf(draft.id, i)?.chapters]),
  );

  return (
    <div className="workshop">
      <header className="chrome">
        <Button kind="quiet" onClick={onClose} label="Revenir à la campagne">← Campagne</Button>
        <div className="workshop-title">
          <strong>{draft.documentType}</strong>
          <span>{draft.ref || "Référence à saisir"}</span>
          {work.demo && <span className="badge">Fictif</span>}
        </div>
        <nav aria-label="Étapes">
          {STEPS.map(([name, label], i) => (
            <button key={name} type="button" aria-current={step === name ? "step" : undefined} onClick={() => setStep(name)}>
              <i>{i + 1}</i> {label}
            </button>
          ))}
        </nav>
        <div className="workshop-progress">
          <ProgressBar ratio={progress.ratio} label="Avancement" />
          <span>{progress.done}/{progress.total}</span>
        </div>
      </header>

      {step === "scope" && (
        <Scope
          work={work}
          prepared={prepared}
          update={update}
          busy={busy}
          error={error}
          onLoad={(index, file) => void load(index, async () => file, file.name)}
          onNext={() => setStep("write")}
        />
      )}

      {step === "write" && (
        <div className="desk" data-pane={active ? true : undefined}>
          <div className="desk-paper">
            {!draft.selected.length ? (
              <div className="paper">
                <p>Aucune exigence choisie.</p>
                <Button kind="primary" onClick={() => setStep("scope")}>Choisir les exigences</Button>
              </div>
            ) : (
              <article className="paper" lang="en">
                <h2>Compliance Statement</h2>
                {sections.map((s) => (
                  <PaperSection
                    key={s.key}
                    section={s}
                    documentMoc={mocIdsOfDraft(library, draft).join(", ")}
                    onEdit={(text) => update((d) => editSection(d, s, text))}
                    onSplit={s.kind === "block" ? () => update((d) => ({ ...d, split: [...d.split, s.key] })) : undefined}
                    onRemove={s.kind === "block" ? () => update((d) => removeSection(d, sections, s.key)) : undefined}
                    on={{
                      values: variableValues(campaign, library, draft),
                      automatic: AUTOMATIC_VARIABLES,
                      active,
                      unknown: (gap) => {
                        const chapters = chaptersFor(s.source, gap.slot, loadedChapters);
                        return !!chapters?.length && checkChapters(s.fills[gap.slot] ?? "", chapters).missing.length > 0;
                      },
                      onFocusGap: setActive,
                      onFill: fill,
                      onNext: (gap, by) => go(neighbour(gap, by)),
                      onVariable: (name, value) =>
                        work.setCampaign((c) => ({ ...c, variables: { ...c.variables, [name]: value } })),
                      onMissingField: () => setStep("scope"),
                    }}
                  />
                ))}
              </article>
            )}
            {draft.split.length > 0 && (
              <Button kind="quiet" onClick={() => update((d) => ({ ...d, split: [] }))}>Regrouper à nouveau les exigences</Button>
            )}
            <div className="desk-next">
              {!gaps.some(isOpen) ? (
                <Button kind="primary" onClick={() => setStep("export")}>Relire et exporter</Button>
              ) : (
                !active && (
                  <Button kind="primary" onClick={() => go(gaps.find(isOpen))}>
                    {remaining > 1 ? `Pointer les ${remaining} chapitres restants` : "Pointer le dernier chapitre"}
                  </Button>
                )
              )}
            </div>
          </div>
          <DocumentPane
            title={enclosed?.title || enclosed?.ref || `Document joint [${documentIndex + 1}]`}
            loaded={work.documentOf(draft.id, documentIndex)}
            busy={busy !== undefined}
            error={error}
            gap={
              active && section && part?.kind === "slot"
                ? {
                    source: section.source,
                    slot: active.slot,
                    hint: part.hint,
                    value: section.fills[active.slot] ?? "",
                    position: gaps.findIndex((g) => sameGap(g, active)) + 1,
                    total: gaps.length,
                  }
                : undefined
            }
            onLoad={(file) => void load(documentIndex, async () => file, file.name)}
            onDemo={demoName && documentIndex === 0 ? () => void load(0, () => demoFile(demoName), demoName) : undefined}
            onCite={(chapter) => active && cite(active, chapter)}
            onType={(value) => active && fill(active, value)}
            onStep={(by) => active && go(neighbour(active, by))}
            onClose={() => setActive(undefined)}
          />
        </div>
      )}

      {step === "export" && <Export work={work} prepared={prepared} issues={issues} onIssue={goToIssue} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Scope({
  work,
  prepared: { draft },
  update,
  busy,
  error,
  onLoad,
  onNext,
}: {
  work: Work;
  prepared: Prepared;
  update: (change: (d: CoversheetDraft) => CoversheetDraft) => void;
  busy?: number;
  error?: string;
  onLoad: (index: number, file: File) => void;
  onNext: () => void;
}) {
  const { library } = work;
  const known = knownRequirementsFor(library, draft.documentType);
  const keys = known.map(requirementKey);
  const type = normalizeDocumentType(draft.documentType);
  const planned = (library.plan ?? []).filter((line) => normalizeDocumentType(line.documentType) === type);
  const absent = planned.filter((line) => !known.some((r) => covers(r, line.requirement)));
  const moc = mocIdsOfDraft(library, draft);
  const setEnclosed = (index: number, change: Partial<EnclosedDocument>) =>
    update((d) => ({ ...d, enclosed: d.enclosed.map((doc, i) => (i === index ? { ...doc, ...change } : doc)) }));

  return (
    <main className="scope">
      <Panel
        title="Exigences traitées"
        note={`Celles que le classeur sait traiter pour ${draft.documentType}.`}
        actions={
          <Button onClick={() => update((d) => ({ ...d, selected: d.selected.length === keys.length ? [] : keys }))}>
            {draft.selected.length === keys.length && keys.length ? "Tout décocher" : `Tout cocher (${keys.length})`}
          </Button>
        }
      >
        <ul className="pick-list">
          {known.map((requirement, i) => {
            const inPlan = planned.some((line) => covers(requirement, line.requirement));
            return (
              <li key={keys[i]}>
                <label>
                  <input
                    type="checkbox"
                    checked={draft.selected.includes(keys[i])}
                    onChange={() =>
                      update((d) => ({
                        ...d,
                        selected: d.selected.includes(keys[i])
                          ? d.selected.filter((k) => k !== keys[i])
                          : [...new Set([...d.selected, keys[i], ...companionsOf(library, d.documentType, requirement)])],
                      }))
                    }
                  />
                  <strong>{keys[i]}</strong>
                  {inPlan && <span className="muted">prévue au plan</span>}
                </label>
              </li>
            );
          })}
        </ul>
        {absent.length > 0 && (
          <Notice tone="warn">
            Le plan attend aussi {absent.map((line) => requirementKey(line.requirement)).join(", ")} dans ce document.
            Aucun bloc du classeur ne les traite.
          </Notice>
        )}
        <Button kind="primary" disabled={!draft.selected.length} onClick={onNext}>
          Rédiger
        </Button>
      </Panel>

      <div className="scope-side">
        <Panel title="Coversheet">
          <div className="fields">
            <Field label="Référence" value={draft.ref} onChange={(ref) => update((d) => ({ ...d, ref }))} />
            <Field label="Issue" value={draft.issue} placeholder="1" onChange={(issue) => update((d) => ({ ...d, issue }))} />
            <Field label="Date" value={draft.date} placeholder="aujourd'hui" onChange={(date) => update((d) => ({ ...d, date }))} />
            <Field
              label="Moyens de conformité"
              value={draft.moc}
              placeholder={profileFor(library, draft.documentType)?.mocIds?.join(", ") ?? "4, 6"}
              hint={moc.map(describeMoc).join(" ; ") || undefined}
              onChange={(value) => update((d) => ({ ...d, moc: value }))}
            />
          </div>
        </Panel>
        <Panel
          title="Documents joints"
          note="Ouvrir le PDF remplit la référence, l'issue et le titre s'ils figurent sur la page de garde."
          actions={
            <Button
              kind="quiet"
              onClick={() => update((d) => ({ ...d, enclosed: [...d.enclosed, { ref: "", issue: "", title: "" }] }))}
            >
              Ajouter un document
            </Button>
          }
        >
          {error && <Notice tone="error">{error}</Notice>}
          {draft.enclosed.map((doc, i) => {
            const loaded = work.documentOf(draft.id, i);
            return (
              <div key={i} className="enclosed">
                <div className="enclosed-head">
                  <b>[{i + 1}]</b>
                  <span className="muted">{loaded ? `${loaded.name}, ${loaded.chapters.length} chapitres` : "PDF non ouvert"}</span>
                  <FileButton accept=".pdf" disabled={busy !== undefined} onFiles={([file]) => onLoad(i, file)}>
                    {busy === i ? "Lecture…" : loaded ? "Changer" : "Ouvrir le PDF"}
                  </FileButton>
                  {/* Seul le dernier se retire : les numéros [1], [2] du texte restent justes. */}
                  {i > 0 && i === draft.enclosed.length - 1 && (
                    <Button
                      kind="quiet"
                      onClick={() => {
                        work.dropDocuments(draft.id, i);
                        update((d) => ({ ...d, enclosed: d.enclosed.slice(0, -1) }));
                      }}
                    >
                      Retirer
                    </Button>
                  )}
                </div>
                <div className="fields">
                  <Field label="Référence" value={doc.ref} onChange={(ref) => setEnclosed(i, { ref })} />
                  <Field label="Issue" value={doc.issue} onChange={(issue) => setEnclosed(i, { issue })} />
                  <Field label="Titre" value={doc.title} onChange={(title) => setEnclosed(i, { title })} />
                </div>
              </div>
            );
          })}
        </Panel>
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ */

/** Une ligne par bloc, et non une par repère : la liste reste lisible. */
function groupChapters(issues: OpenIssue[]): { issue: OpenIssue; message: string }[] {
  return issues.flatMap((issue, i) => {
    if (issue.kind !== "chapter") return [{ issue, message: issue.message }];
    const same = issues.filter((other) => other.kind === "chapter" && other.section === issue.section);
    if (same[0] !== issues[i]) return [];
    const where = issue.message.split(" : ")[0];
    return [{ issue, message: `${where} : ${same.length} chapitre${same.length > 1 ? "s" : ""} à pointer` }];
  });
}

function Export({
  work,
  prepared: { draft, sections },
  issues,
  onIssue,
}: {
  work: Work;
  prepared: Prepared;
  issues: OpenIssue[];
  onIssue: (issue: OpenIssue) => void;
}) {
  const document = buildCoversheet(work.campaign, work.library, draft, sections, issues);
  const name = [draft.ref || `coversheet-${draft.documentType}`, draft.issue && `Iss${draft.issue}`].filter(Boolean).join("_");
  const notice = draftNotice(document);
  const gapText = (text: string) =>
    splitGaps(text).map((piece, i) => (piece.gap ? <mark key={i}>{piece.text}</mark> : <span key={i}>{piece.text}</span>));

  return (
    <main className="export">
      <aside>
        <Panel
          title={issues.length ? "À vérifier avant l'envoi" : "Rien ne manque"}
          note={
            document.openItems
              ? "Vous pouvez exporter maintenant : le document portera la mention DRAFT et ses trous seront surlignés."
              : "La relecture technique reste à faire par l'ingénieur de certification."
          }
        >
          {issues.length > 0 && (
            <ul className="issue-list">
              {groupChapters(issues).map(({ issue, message }, i) => (
                <li key={i} data-tone={issue.blocking ? undefined : "info"}>
                  <button type="button" onClick={() => onIssue(issue)}>{message}</button>
                </li>
              ))}
            </ul>
          )}
          <div className="actions">
            <Button kind="primary" onClick={() => downloadBytes(safeFileName(name, "docx"), renderDocx(document), DOCX_TYPE)}>
              Télécharger en Word
            </Button>
            <Button kind="quiet" onClick={() => downloadText(safeFileName(name, "md"), renderMarkdown(document), "text/markdown")}>
              Texte brut
            </Button>
          </div>
        </Panel>
      </aside>
      <article className="paper" lang="en">
        {notice && <p className="draft-notice">{notice}</p>}
        <h1>{document.title}</h1>
        <table>
          <tbody>
            {document.fields.map(({ label, value }) => (
              <tr key={label}><th scope="row">{label}</th><td>{gapText(value)}</td></tr>
            ))}
          </tbody>
        </table>
        <h2>Enclosed document{document.enclosed.length > 1 ? "s" : ""}</h2>
        <table>
          <thead><tr><th>Ref.</th><th>Reference</th><th>Issue</th><th>Title</th></tr></thead>
          <tbody>
            {document.enclosed.map((d) => (
              <tr key={d.rank}><td>[{d.rank}]</td><td>{gapText(d.ref)}</td><td>{gapText(d.issue)}</td><td>{gapText(d.title)}</td></tr>
            ))}
          </tbody>
        </table>
        <h2>Compliance Statement</h2>
        <p className="final-text">{gapText(document.introduction)}</p>
        {document.blocks.map((block) => (
          <section key={block.heading}>
            <h3>{block.heading}</h3>
            {block.moc && <p>MoC {block.moc}</p>}
            <p className="final-text">{gapText(block.text)}</p>
          </section>
        ))}
        {document.conclusion && <p className="final-text">{gapText(document.conclusion)}</p>}
      </article>
    </main>
  );
}
