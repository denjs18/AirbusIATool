"use client";

import { useMemo, useState } from "react";
import { Button, FileButton, Notice, Panel } from "./ui";
import type { Work } from "./use-work";
import { coverageOf, coverageTable, MATCH_LABELS, STATE_LABELS, type CoverageState } from "@/lib/coverage";
import { DEMO_FILES, demoFile, describeLoadError } from "@/lib/demo";
import { downloadBytes, XLSX_TYPE } from "@/lib/download";
import { looksScanned, mocIdsOf, occurrencesOf, parsePlan } from "@/lib/parse-acp";
import { extractPdfText } from "@/lib/pdf";
import { requirementKey } from "@/lib/requirements";
import type { ParsedPlan } from "@/lib/types";
import { createWorkbook } from "@/lib/xlsx";

const STATES: CoverageState[] = ["done", "progress", "known", "missing"];

export function CoverageView({ work, onOpen }: { work: Work; onOpen: (id: string) => void }) {
  const [filter, setFilter] = useState<CoverageState>();
  const report = useMemo(
    () => coverageOf(work.campaign, work.library, work.prepared),
    [work.campaign, work.library, work.prepared],
  );
  const rows = report.rows.filter((row) => !filter || row.state === filter);

  return (
    <>
      <div className="page-title">
        <div>
          <h1>Plan et couverture</h1>
          <p>
            {report.hasPlan
              ? `${report.rows.length} exigences, comparées au travail en cours.`
              : "Sans plan, l'outil montre les exigences du classeur. Ajoutez l'ACP pour voir ce qui manque."}
          </p>
        </div>
        <Button
          disabled={!report.rows.length}
          onClick={() =>
            downloadBytes(
              "couverture.xlsx",
              createWorkbook([{ name: "Couverture", widths: [34, 14, 12, 14, 34, 60], rows: coverageTable(report) }]),
              XLSX_TYPE,
            )
          }
        >
          Exporter en Excel
        </Button>
      </div>

      <PlanPanel work={work} />

      {report.rows.length > 0 && (
        <section className="panel">
          <div className="filters" role="group" aria-label="Filtrer par état">
            {STATES.map((state) => (
              <button
                key={state}
                type="button"
                data-state={state}
                aria-pressed={filter === state}
                onClick={() => setFilter(filter === state ? undefined : state)}
              >
                <b>{report.counts[state]}</b> {STATE_LABELS[state]}
              </button>
            ))}
          </div>
          <div className="table-scroll">
            <table className="matrix">
              <thead>
                <tr>
                  <th scope="col">Exigence</th>
                  {report.documentTypes.map((type) => (
                    <th key={type} scope="col">{type}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key}>
                    <th scope="row">
                      {row.key}
                      {row.planMoc.length > 0 && <small>MoC {row.planMoc.join(", ")}</small>}
                      {report.hasPlan && !row.inPlan && <small>hors plan</small>}
                      {row.state === "missing" && !row.cells.length && <small className="alert">non couverte</small>}
                    </th>
                    {report.documentTypes.map((type) => {
                      const cell = row.cells.find((c) => c.documentType === type);
                      if (!cell) return <td key={type} />;
                      const notes = [
                        MATCH_LABELS[cell.match],
                        cell.missingMoc.length ? `MoC ${cell.missingMoc.join(", ")} attendu` : "",
                      ].filter(Boolean);
                      const content = (
                        <>
                          {STATE_LABELS[cell.state]}
                          {notes.map((note) => <small key={note}>{note}</small>)}
                        </>
                      );
                      return (
                        <td key={type}>
                          {cell.coversheetId ? (
                            <button type="button" className="cell" data-state={cell.state} onClick={() => onOpen(cell.coversheetId!)}>
                              {content}
                            </button>
                          ) : (
                            <span className="cell" data-state={cell.state}>{content}</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

/** Lecture de l'ACP : on propose, le rédacteur coche ce qui entre au plan. */
function PlanPanel({ work }: { work: Work }) {
  const [plan, setPlan] = useState<ParsedPlan>();
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<string>();
  const [error, setError] = useState<string>();

  async function read(source: () => Promise<File | ArrayBuffer>, name: string) {
    setError(undefined);
    setPlan(undefined);
    setProgress("Lecture…");
    try {
      const text = await extractPdfText(await source(), name, (page, total) => setProgress(`Page ${page} sur ${total}`));
      const parsed = parsePlan(text);
      if (looksScanned(text)) setError(`${name} est un document numérisé : il ne contient pas de texte à lire.`);
      else if (!parsed.requirements.length) setError(`Aucune exigence reconnue dans ${name}.`);
      else {
        setPlan(parsed);
        // Les CRI, AMC et conditions spéciales accompagnent une exigence : on
        // les montre, sans les compter d'office comme lignes du plan.
        setKept(new Set(parsed.requirements.filter((r) => /^(CS|JAR|FAR)$/.test(r.kind)).map(requirementKey)));
      }
    } catch (cause) {
      setError(describeLoadError(cause));
    }
    setProgress(undefined);
  }

  const known = new Set((work.library.plan ?? []).map((line) => requirementKey(line.requirement)));

  function add() {
    if (!plan) return;
    const lines = plan.requirements
      .filter((r) => kept.has(requirementKey(r)) && !known.has(requirementKey(r)))
      .map((requirement) => ({ requirement, documentType: "", mocIds: mocIdsOf(plan, requirement) }));
    work.setLibrary((library) => ({ ...library, plan: [...(library.plan ?? []), ...lines] }));
    work.setMessage({
      tone: "ok",
      text: `${lines.length} exigences ajoutées au plan. Pour préciser le document attendu, remplissez la feuille « Plan ACP » du classeur.`,
    });
    setPlan(undefined);
  }

  const fresh = plan?.requirements.filter((r) => kept.has(requirementKey(r)) && !known.has(requirementKey(r))).length ?? 0;

  return (
    <Panel
      title="Exigences de l'ACP"
      note="L'outil relève les exigences citées dans le plan de certification, avec leur page et leurs moyens de conformité."
      actions={
        <>
          <FileButton accept=".pdf" disabled={!!progress} onFiles={([file]) => void read(async () => file, file.name)}>
            {progress ?? "Lire un ACP (PDF)"}
          </FileButton>
          <Button kind="quiet" disabled={!!progress} onClick={() => void read(() => demoFile(DEMO_FILES.acp), DEMO_FILES.acp)}>
            Exemple fictif
          </Button>
        </>
      }
    >
      {error && <Notice tone="error" onClose={() => setError(undefined)}>{error}</Notice>}
      {plan && (
        <>
          <ul className="pick-list">
            {plan.requirements.map((requirement) => {
              const key = requirementKey(requirement);
              const seen = occurrencesOf(plan, requirement);
              return (
                <li key={key}>
                  <label>
                    <input
                      type="checkbox"
                      disabled={known.has(key)}
                      checked={known.has(key) || kept.has(key)}
                      onChange={() =>
                        setKept((current) => {
                          const next = new Set(current);
                          if (!next.delete(key)) next.add(key);
                          return next;
                        })
                      }
                    />
                    <strong>{key}</strong>
                    <span className="muted">
                      {known.has(key) ? "déjà au plan" : `p. ${[...new Set(seen.map((o) => o.page))].join(", ")}`}
                      {mocIdsOf(plan, requirement).length > 0 && `, MoC ${mocIdsOf(plan, requirement).join(", ")}`}
                      {seen[0]?.section && `, ${seen[0].section}`}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="actions">
            <Button kind="primary" disabled={!fresh} onClick={add}>
              Ajouter {fresh} exigence{fresh > 1 ? "s" : ""} au plan
            </Button>
            <Button kind="quiet" onClick={() => setPlan(undefined)}>Fermer</Button>
          </div>
        </>
      )}
    </Panel>
  );
}
