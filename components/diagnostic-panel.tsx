"use client";

/** Diagnostic : dit quelle étape échoue sur l'appareil, sans avoir à deviner. */
import { useState } from "react";
import { Button, Panel } from "./ui";
import { DEMO_FILES } from "@/lib/demo";
import { formatReport, probeFeatures, runPdfPipeline } from "@/lib/diagnostic";

export default function DiagnosticPanel() {
  const [report, setReport] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function run() {
    setBusy(true);
    setCopied(false);
    setReport(formatReport(probeFeatures(), await runPdfPipeline(DEMO_FILES.acp)));
    setBusy(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(report ?? "");
      setCopied(true);
    } catch {
      // Presse-papiers refusé : le rapport reste sélectionnable à la main.
    }
  }

  return (
    <Panel
      title="Un PDF ne s'ouvre pas ?"
      note="Le test rejoue la lecture d'un PDF fictif étape par étape. Transmettez le rapport à la personne qui maintient l'outil."
      actions={
        <>
          <Button disabled={busy} onClick={() => void run()}>{busy ? "Test en cours…" : "Lancer le test"}</Button>
          {report && <Button kind="quiet" onClick={() => void copy()}>{copied ? "Copié" : "Copier le rapport"}</Button>}
        </>
      }
    >
      {report && <pre className="report">{report}</pre>}
    </Panel>
  );
}
