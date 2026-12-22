"use client";

import { useMemo, useState } from "react";
import { Button, Field, FileButton, Notice, Panel } from "./ui";
import type { Work } from "./use-work";
import { importCoversheets, toTemplates, type ImportedCoversheet } from "@/lib/coversheet-import";
import { DEMO_FILES, demoFile, describeLoadError } from "@/lib/demo";
import { demoLibrary } from "@/lib/demo-library";
import { downloadBytes, XLSX_TYPE } from "@/lib/download";
import { looksScanned } from "@/lib/parse-acp";
import { extractPdfText } from "@/lib/pdf";
import { countPlaceholders, normalizeVariable } from "@/lib/placeholders";
import { requirementKey } from "@/lib/requirements";
import { documentTypesOf, mergeTemplates, normalizeDocumentType, profileFor, templatesFor } from "@/lib/templates";
import { libraryWorkbook, templateWorkbook } from "@/lib/workbook-export";

export function LibraryView({ work }: { work: Work }) {
  const { library } = work;
  const types = documentTypesOf(library);

  return (
    <>
      <div className="page-title">
        <div>
          <h1>Bibliothèque</h1>
          <p>
            {library.templates.length
              ? `${library.templates.length} blocs pour ${types.length} documents de certification.`
              : "Aucun bloc chargé."}
          </p>
        </div>
        <div className="actions">
          <FileButton accept=".xlsx" kind="primary" onFiles={([file]) => void work.openFile(file)}>
            Charger un classeur
          </FileButton>
          <Button
            disabled={!library.templates.length}
            onClick={() => downloadBytes("classeur.xlsx", libraryWorkbook(library), XLSX_TYPE)}
          >
            Télécharger le classeur
          </Button>
          <Button
            kind="quiet"
            onClick={() => downloadBytes("modele-classeur.xlsx", templateWorkbook(demoLibrary()), XLSX_TYPE)}
          >
            Modèle vierge
          </Button>
        </div>
      </div>

      {work.workbookIssues.length > 0 && (
        <Panel title="Remarques sur le dernier classeur" note="Les numéros sont ceux des lignes dans Excel.">
          <ul className="issue-list">
            {work.workbookIssues.map((issue, i) => (
              <li key={i} data-tone={issue.rejected ? "error" : undefined}>
                <b>{issue.row ? `${issue.sheet}, ligne ${issue.row}` : issue.sheet || "Classeur"}</b> {issue.message}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <ImportPanel work={work} />

      {types.map((type) => (
        <Panel key={type} title={type} note={profileFor(library, type)?.name}>
          <ul className="blocks">
            {templatesFor(library, type).map((template) => {
              const slots = countPlaceholders(template.text);
              return (
                <li key={template.requirements.map(requirementKey).join()}>
                  <details>
                    <summary>
                      <strong>{template.citation ?? template.requirements.map(requirementKey).join(", ")}</strong>
                      <span className="muted">
                        {template.text ? `${slots} chapitre${slots > 1 ? "s" : ""} à pointer` : "texte à écrire"}
                      </span>
                    </summary>
                    <p className="source-text">{template.text || "Aucune rédaction dans le classeur."}</p>
                  </details>
                </li>
              );
            })}
          </ul>
        </Panel>
      ))}

      {library.templates.length > 0 && <VariablePanel work={work} />}
    </>
  );
}

/** Reprise d'anciennes coversheets : lecture, relecture, puis ajout. */
function ImportPanel({ work }: { work: Work }) {
  const [sheets, setSheets] = useState<(ImportedCoversheet & { source: string })[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function read(files: { name: string; data: File | ArrayBuffer }[]) {
    setBusy(true);
    setError(undefined);
    const problems: string[] = [];
    for (const { name, data } of files) {
      try {
        const text = await extractPdfText(data, name);
        const found = importCoversheets(text.pages);
        if (found.length) setSheets((s) => [...s, ...found.map((sheet) => ({ ...sheet, source: name }))]);
        else {
          problems.push(
            looksScanned(text)
              ? `${name} est un document numérisé : il ne contient pas de texte à lire.`
              : `${name} : aucun bloc reconnu. Un bloc commence par une ligne qui ne contient que des exigences.`,
          );
        }
      } catch (cause) {
        problems.push(`${name} : ${describeLoadError(cause)}`);
      }
    }
    setError(problems.join("\n") || undefined);
    setBusy(false);
  }

  function add(index: number) {
    const { source, ...sheet } = sheets[index];
    const type = normalizeDocumentType(sheet.documentType);
    work.setLibrary((library) => {
      const merged = mergeTemplates(library, toTemplates(sheet, type, source));
      const others = (merged.profiles ?? []).filter((p) => normalizeDocumentType(p.documentType) !== type);
      const existing = profileFor(merged, type);
      return { ...merged, profiles: [...others, { ...sheet.profile, ...existing, documentType: type }] };
    });
    work.setMessage({ tone: "ok", text: `${sheet.blocks.length} blocs ajoutés à ${type}. Téléchargez le classeur pour les garder.` });
    setSheets((s) => s.filter((_, i) => i !== index));
  }

  return (
    <Panel
      title="Partir d'anciennes coversheets"
      note="Donnez les PDF déjà émis. L'outil sépare les blocs et change chaque chapitre cité en repère à pointer. Vous relisez avant d'ajouter."
      actions={
        <>
          <FileButton
            accept=".pdf"
            multiple
            disabled={busy}
            onFiles={(files) => void read(files.map((file) => ({ name: file.name, data: file })))}
          >
            {busy ? "Lecture…" : "Choisir des PDF"}
          </FileButton>
          <Button
            kind="quiet"
            disabled={busy}
            onClick={() =>
              void demoFile(DEMO_FILES.coversheet).then(
                (data) => read([{ name: DEMO_FILES.coversheet, data }]),
                (cause) => setError(describeLoadError(cause)),
              )
            }
          >
            Exemple fictif
          </Button>
        </>
      }
    >
      {error && <Notice tone="error" onClose={() => setError(undefined)}>{error}</Notice>}
      {sheets.map((sheet, index) => {
        const update = (change: Partial<ImportedCoversheet>) =>
          setSheets((s) => s.map((item, i) => (i === index ? { ...item, ...change } : item)));
        const existing = templatesFor(work.library, sheet.documentType).length;
        return (
          <article key={index} className="import">
            <div className="import-head">
              <Field
                label="Document de certification"
                value={sheet.documentType}
                placeholder="SSA, LTR…"
                onChange={(documentType) => update({ documentType })}
              />
              <div className="actions">
                <Button kind="quiet" onClick={() => setSheets((s) => s.filter((_, i) => i !== index))}>
                  Écarter
                </Button>
                <Button kind="primary" disabled={!sheet.documentType.trim()} onClick={() => add(index)}>
                  Ajouter {sheet.blocks.length} bloc{sheet.blocks.length > 1 ? "s" : ""}
                </Button>
              </div>
            </div>
            <p className="muted">
              {sheet.source}
              {existing > 0 && `. ${sheet.documentType} a déjà ${existing} blocs : ceux qui citent les mêmes exigences seront remplacés.`}
            </p>
            {sheet.blocks.map((block, b) => (
              <label key={b} className="import-block">
                <strong>{block.citation}</strong>
                <textarea
                  value={block.text}
                  rows={Math.min(10, 2 + Math.ceil(block.text.length / 90))}
                  onChange={(e) =>
                    update({ blocks: sheet.blocks.map((x, i) => (i === b ? { ...x, text: e.target.value } : x)) })
                  }
                />
              </label>
            ))}
          </article>
        );
      })}
    </Panel>
  );
}

/** Change un nom qui varie à chaque campagne en valeur commune. */
function VariablePanel({ work }: { work: Work }) {
  const [text, setText] = useState("");
  const [name, setName] = useState("standard");
  const key = normalizeVariable(name);
  const needle = text.trim();

  const count = useMemo(() => {
    if (needle.length < 2) return 0;
    const texts = [
      ...work.library.templates.map((t) => t.text),
      ...(work.library.profiles ?? []).flatMap((p) => [p.introduction, p.conclusion]),
    ];
    return texts.reduce((sum, t) => sum + (t ? t.split(needle).length - 1 : 0), 0);
  }, [needle, work.library]);

  function apply() {
    const swap = (value?: string) => value?.split(needle).join(`{${key}}`);
    work.setLibrary((library) => ({
      ...library,
      templates: library.templates.map((t) => ({ ...t, text: swap(t.text) })),
      profiles: library.profiles?.map((p) => ({
        ...p,
        introduction: swap(p.introduction),
        conclusion: swap(p.conclusion),
      })),
    }));
    work.setCampaign((c) => ({ ...c, variables: { [key]: needle, ...c.variables } }));
    work.setMessage({ tone: "ok", text: `${count} remplacements par {${key}}.` });
    setText("");
  }

  return (
    <Panel
      title="Un nom qui change à chaque campagne ?"
      note="Remplacez-le par une valeur commune : vous ne le saisirez plus qu'une fois, dans Campagne."
    >
      <div className="fields">
        <Field label="Texte à remplacer" value={text} onChange={setText} placeholder="FC-Std 7" />
        <Field label="Nom de la valeur commune" value={name} onChange={setName} />
        <div className="field-action">
          <Button disabled={!count || !key} onClick={apply}>
            {needle.length < 2 ? "Remplacer" : `Remplacer ${count} fois`}
          </Button>
        </div>
      </div>
    </Panel>
  );
}
