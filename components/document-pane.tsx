"use client";

/**
 * Document joint : la page affichée, les chapitres, et les propositions pour
 * le repère en cours.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, FileButton, Notice } from "./ui";
import type { LoadedDocument } from "./use-work";
import { queryForSlot, rankLexical } from "@/lib/chapter-search";
import { findChapter, nearestChapters, readHeading } from "@/lib/chapters";
import type { PageLine } from "@/lib/pdf";
import type { DocumentChapter } from "@/lib/types";

export interface ActiveGap {
  source: string;
  slot: number;
  hint?: string;
  value: string;
  position: number;
  total: number;
}

export function DocumentPane({
  title,
  loaded,
  busy,
  error,
  gap,
  onLoad,
  onDemo,
  onCite,
  onType,
  onStep,
  onClose,
}: {
  title: string;
  loaded?: LoadedDocument;
  busy: boolean;
  error?: string;
  gap?: ActiveGap;
  onLoad: (file: File) => void;
  onDemo?: () => void;
  onCite: (chapter: string) => void;
  onType: (value: string) => void;
  onStep: (step: 1 | -1) => void;
  onClose: () => void;
}) {
  const [shown, setShown] = useState<DocumentChapter>();
  const chapters = useMemo(() => loaded?.chapters ?? [], [loaded]);

  const query = gap ? queryForSlot(gap.source, gap.slot) : "";
  const candidates = useMemo(() => {
    const ranked = rankLexical(query, chapters, 3);
    // Un chapitre très en dessous du premier distrait plus qu'il n'aide.
    return ranked.filter((candidate) => candidate.score > ranked[0].score * 0.3);
  }, [query, chapters]);
  const previous = gap?.hint ? findChapter(chapters, gap.hint) : undefined;
  const typed = gap?.value ? findChapter(chapters, gap.value) : undefined;

  // À chaque nouveau repère, montrer d'office le chapitre le plus utile :
  // celui déjà pointé, sinon la meilleure proposition, sinon l'ancien.
  const gapKey = gap ? `${gap.source}#${gap.slot}` : "";
  useEffect(() => {
    setShown(typed ?? candidates[0]?.chapter ?? previous ?? chapters[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gapKey, chapters, typed?.number]);

  return (
    <aside className="pane" data-open={gap ? true : undefined} aria-label="Document joint">
      <header>
        <div>
          <strong>{title}</strong>
          {loaded && <small>{loaded.name}</small>}
        </div>
        <FileButton accept=".pdf" kind={loaded ? "quiet" : "plain"} disabled={busy} onFiles={([file]) => onLoad(file)}>
          {busy ? "Lecture…" : loaded ? "Changer" : "Ouvrir le PDF"}
        </FileButton>
        <span className="pane-close">
          <Button kind="quiet" label="Fermer le panneau" onClick={onClose}>✕</Button>
        </span>
      </header>

      {error && <Notice tone="error">{error}</Notice>}
      {loaded?.scanned && (
        <Notice tone="warn">
          Ce PDF est numérisé : ses pages sont des images. L&apos;outil les affiche, mais ne peut pas y chercher.
        </Notice>
      )}

      {gap && (
        <div className="gap-panel">
          <div className="gap-head">
            <span>Repère {gap.position} sur {gap.total}</span>
            <Button kind="quiet" label="Repère précédent" onClick={() => onStep(-1)}>←</Button>
            <Button kind="quiet" label="Repère suivant" onClick={() => onStep(1)}>→</Button>
          </div>
          <label className="gap-field">
            <span>Chapitre cité</span>
            <input
              value={gap.value}
              placeholder={gap.hint ? `était ${gap.hint}` : "5.4"}
              autoComplete="off"
              onChange={(event) => onType(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && onStep(1)}
            />
          </label>
          {chapters.length > 0 && gap.value && !typed && !/,|&/.test(gap.value) && (
            <p className="gap-warning">
              {gap.value} n&apos;existe pas dans ce document.
              {nearestChapters(gap.value, chapters).length > 0 &&
                ` Chapitres proches : ${nearestChapters(gap.value, chapters).slice(0, 4).map((c) => c.number).join(", ")}.`}
            </p>
          )}
          {gap.hint && !gap.value && (
            <div className="previous">
              <span>
                Édition précédente : <b>{gap.hint}</b>
                {previous ? `, aujourd'hui « ${previous.title} »` : chapters.length ? ", ce chapitre n'existe plus" : ""}
              </span>
              {previous && previous !== shown && <Button kind="quiet" onClick={() => setShown(previous)}>Voir</Button>}
              {(previous || !chapters.length) && <Button onClick={() => onCite(gap.hint!)}>Toujours valable</Button>}
            </div>
          )}
          {candidates.length > 0 && (
            <ul className="candidates" aria-label="Chapitres proposés">
              {candidates.map(({ chapter, matched }) => (
                <li key={chapter.number} data-shown={shown?.number === chapter.number || undefined}>
                  <button type="button" onClick={() => setShown(chapter)}>
                    <b>{chapter.number}</b> {chapter.title}
                    <small>mots communs : {matched.slice(0, 4).join(", ")}</small>
                  </button>
                  <Button label={`Citer ${chapter.number}`} onClick={() => onCite(chapter.number)}>Citer</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {loaded ? (
        <>
          {chapters.length > 0 && (
            <label className="chapter-select">
              <span>Aller au chapitre</span>
              <select
                value={shown?.number ?? ""}
                onChange={(event) => setShown(chapters.find((c) => c.number === event.target.value))}
              >
                {chapters.map((chapter) => (
                  <option key={chapter.number} value={chapter.number}>
                    {chapter.number} {chapter.title}
                  </option>
                ))}
              </select>
              {gap && shown && !candidates.some((c) => c.chapter === shown) && (
                <Button onClick={() => onCite(shown.number)}>Citer {shown.number}</Button>
              )}
            </label>
          )}
          <PdfPages loaded={loaded} chapter={shown} />
        </>
      ) : (
        <div className="pane-empty">
          <p>Ouvrez le document joint : l&apos;outil retrouve ses chapitres et propose ceux qui répondent à chaque phrase.</p>
          {onDemo && <Button kind="primary" disabled={busy} onClick={onDemo}>Ouvrir le document fictif</Button>}
        </div>
      )}
    </aside>
  );
}

/** Page du PDF, avec le titre du chapitre surligné. */
function PdfPages({ loaded, chapter }: { loaded: LoadedDocument; chapter?: DocumentChapter }) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [page, setPage] = useState(chapter?.page ?? 1);
  const [width, setWidth] = useState(0);
  const [lines, setLines] = useState<PageLine[]>([]);
  const [failed, setFailed] = useState(false);
  const total = loaded.pdf.text.pageCount;

  useEffect(() => {
    if (chapter) setPage(chapter.page);
  }, [chapter]);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const measure = () => setWidth(Math.round(element.clientWidth));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!width || !canvas.current) return;
    setLines([]);
    setFailed(false);
    let current = true;
    const job = loaded.pdf.render(page, canvas.current, width);
    job.done.then(
      (found) => current && setLines(found),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
      job.cancel();
    };
  }, [loaded, page, width]);

  const heading =
    chapter?.page === page ? lines.find((line) => readHeading(line.text)?.number === chapter.number) : undefined;

  useEffect(() => {
    const element = frame.current;
    if (element && heading) element.scrollTop = Math.max(0, heading.top * element.scrollHeight - 60);
  }, [heading]);

  return (
    <div className="pdf">
      <div className="pdf-bar">
        <Button kind="quiet" label="Page précédente" disabled={page <= 1} onClick={() => setPage(page - 1)}>←</Button>
        <span>Page {page} sur {total}</span>
        <Button kind="quiet" label="Page suivante" disabled={page >= total} onClick={() => setPage(page + 1)}>→</Button>
      </div>
      <div className="pdf-frame" ref={frame}>
        {failed && <Notice tone="warn">Cette page ne peut pas être affichée ici. La recherche de chapitres reste valable.</Notice>}
        <div className="pdf-page">
          {/* Un canevas neuf par rendu : pdf.js refuse deux dessins sur le même. */}
          <canvas key={`${loaded.name}-${page}-${width}`} ref={canvas} role="img" aria-label={`Page ${page} du document joint`} />
          {heading && <span className="pdf-mark" style={{ top: `${heading.top * 100}%`, height: `${heading.height * 100}%` }} />}
        </div>
      </div>
    </div>
  );
}
