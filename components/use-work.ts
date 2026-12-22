"use client";

/**
 * État de l'application : la campagne, la bibliothèque et les PDF ouverts.
 *
 * Tout est enregistré dans le navigateur à chaque modification, sauf les PDF,
 * qui restent en mémoire le temps de la session et ne sont jamais écrits.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  composeSections,
  EMPTY_CAMPAIGN,
  openIssues,
  progressOf,
  type Campaign,
  type CoversheetDraft,
  type OpenIssue,
  type Progress,
  type Section,
} from "@/lib/campaign";
import { extractChapters } from "@/lib/chapters";
import { demoCampaign, describeLoadError } from "@/lib/demo";
import { demoLibrary } from "@/lib/demo-library";
import { looksScanned } from "@/lib/parse-acp";
import { openPdf, type OpenPdf } from "@/lib/pdf";
import {
  loadCampaign,
  loadDemoFlag,
  loadLibrary,
  parseWork,
  saveCampaign,
  saveDemoFlag,
  saveLibrary,
} from "@/lib/storage";
import { EMPTY_LIBRARY, type TemplateLibrary } from "@/lib/templates";
import type { DocumentChapter } from "@/lib/types";
import type { WorkbookIssue } from "@/lib/workbook";

export interface LoadedDocument {
  name: string;
  pdf: OpenPdf;
  chapters: DocumentChapter[];
  scanned: boolean;
}

export interface Prepared {
  draft: CoversheetDraft;
  sections: Section[];
  issues: OpenIssue[];
  progress: Progress;
  ready: boolean;
}

export interface Message {
  tone: "info" | "warn" | "error" | "ok";
  text: string;
}

const documentKey = (coversheetId: string, index: number) => `${coversheetId}/${index}`;

export function useWork() {
  const [campaign, setCampaign] = useState<Campaign>(EMPTY_CAMPAIGN);
  const [library, setLibrary] = useState<TemplateLibrary>(EMPTY_LIBRARY);
  const [demo, setDemo] = useState(false);
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(true);
  const [message, setMessage] = useState<Message>();
  const [workbookIssues, setWorkbookIssues] = useState<WorkbookIssue[]>([]);
  const [documents, setDocuments] = useState<Record<string, LoadedDocument>>({});
  const openDocuments = useRef(documents);
  openDocuments.current = documents;

  // Le stockage n'existe pas au rendu serveur : lecture après montage.
  useEffect(() => {
    setCampaign(loadCampaign());
    setLibrary(loadLibrary());
    setDemo(loadDemoFlag());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const results = [saveCampaign(campaign), saveLibrary(library), saveDemoFlag(demo)];
    setSaved(results.every(Boolean));
  }, [ready, campaign, library, demo]);

  const prepared = useMemo<Prepared[]>(
    () =>
      campaign.coversheets.map((draft) => {
        const sections = composeSections(campaign, library, draft);
        const chapters = Object.fromEntries(
          draft.enclosed.map((_, i) => [i, documents[documentKey(draft.id, i)]?.chapters]),
        );
        const issues = openIssues(campaign, library, draft, sections, chapters);
        return {
          draft,
          sections,
          issues,
          progress: progressOf(sections),
          ready: !issues.some((issue) => issue.blocking),
        };
      }),
    [campaign, library, documents],
  );

  const closeDocuments = useCallback(() => {
    Object.values(openDocuments.current).forEach((d) => d.pdf.close());
    setDocuments({});
  }, []);

  const updateCoversheet = useCallback(
    (id: string, change: (draft: CoversheetDraft) => CoversheetDraft) =>
      setCampaign((current) => ({
        ...current,
        coversheets: current.coversheets.map((c) => (c.id === id ? change(c) : c)),
      })),
    [],
  );

  /** Ouvre un PDF joint à une coversheet et en relève les chapitres. */
  const loadDocument = useCallback(
    async (coversheetId: string, index: number, file: File | ArrayBuffer, name: string) => {
      const pdf = await openPdf(file, name);
      const key = documentKey(coversheetId, index);
      openDocuments.current[key]?.pdf.close();
      const loaded: LoadedDocument = {
        name,
        pdf,
        chapters: extractChapters(pdf.text.pages),
        scanned: looksScanned(pdf.text),
      };
      setDocuments((current) => ({ ...current, [key]: loaded }));
      return loaded;
    },
    [],
  );

  /** Ferme les PDF d'une coversheet, ou un seul d'entre eux. */
  const dropDocuments = useCallback((coversheetId: string, index?: number) => {
    setDocuments((current) => {
      const kept: typeof current = {};
      for (const [key, value] of Object.entries(current)) {
        const target = index === undefined ? key.startsWith(`${coversheetId}/`) : key === documentKey(coversheetId, index);
        if (target) value.pdf.close();
        else kept[key] = value;
      }
      return kept;
    });
  }, []);

  const startDemo = useCallback(() => {
    const demoLib = demoLibrary();
    closeDocuments();
    setLibrary(demoLib);
    setCampaign(demoCampaign(demoLib));
    setWorkbookIssues([]);
    setDemo(true);
    setMessage(undefined);
  }, [closeDocuments]);

  const eraseAll = useCallback(() => {
    closeDocuments();
    setCampaign(EMPTY_CAMPAIGN);
    setLibrary(EMPTY_LIBRARY);
    setWorkbookIssues([]);
    setDemo(false);
    setMessage(undefined);
  }, [closeDocuments]);

  /** Ouvre un classeur Excel ou un fichier de travail, selon l'extension. */
  const openFile = useCallback(
    async (file: File) => {
      try {
        if (/\.json$/i.test(file.name)) {
          const work = parseWork(await file.text());
          if (!work) throw new Error("format non reconnu");
          if (work.campaign) {
            closeDocuments();
            setCampaign(work.campaign);
          }
          if (work.library) setLibrary(work.library);
          setWorkbookIssues([]);
          setDemo(false);
          setMessage({ tone: "ok", text: `${file.name} ouvert.` });
          return;
        }
        const { readLibraryWorkbook } = await import("@/lib/workbook-browser");
        const { library: read, issues } = await readLibraryWorkbook(file);
        setWorkbookIssues(issues);
        if (!read.templates.length) {
          setMessage({ tone: "error", text: `Aucun bloc lu dans ${file.name}. Le détail est dans Bibliothèque.` });
          return;
        }
        setLibrary(read);
        if (demo) {
          closeDocuments();
          setCampaign(EMPTY_CAMPAIGN);
          setDemo(false);
        }
        const rejected = issues.filter((issue) => issue.rejected).length;
        setMessage({
          tone: rejected ? "warn" : "ok",
          text: `${read.templates.length} blocs lus dans ${file.name}${rejected ? `, ${rejected} lignes écartées (détail dans Bibliothèque)` : ""}.`,
        });
      } catch (cause) {
        setMessage({ tone: "error", text: `${file.name} : ${describeLoadError(cause)}` });
      }
    },
    [closeDocuments, demo],
  );

  return {
    ready,
    saved,
    demo,
    campaign,
    setCampaign,
    library,
    setLibrary,
    prepared,
    documents,
    documentOf: (id: string, index: number): LoadedDocument | undefined => documents[documentKey(id, index)],
    loadDocument,
    dropDocuments,
    updateCoversheet,
    startDemo,
    eraseAll,
    openFile,
    message,
    setMessage,
    workbookIssues,
  };
}

export type Work = ReturnType<typeof useWork>;
