"use client";

import { Component, useState, type ReactNode } from "react";
import { CampaignView } from "./campaign-view";
import { CoverageView } from "./coverage-view";
import { HelpView } from "./help-view";
import { LibraryView } from "./library-view";
import { Button, FileButton, Notice } from "./ui";
import { useWork } from "./use-work";
import { Workshop } from "./workshop";
import { downloadText, safeFileName } from "@/lib/download";
import { serializeWork } from "@/lib/storage";

const VIEWS = [
  ["campaign", "Campagne"],
  ["library", "Bibliothèque"],
  ["coverage", "Plan et couverture"],
  ["help", "Aide"],
] as const;

export type ViewName = (typeof VIEWS)[number][0];

/** Une erreur imprévue ne doit pas laisser une page blanche. */
class ErrorBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="standalone">
        <h1>L&apos;outil a rencontré une erreur</h1>
        <p>Votre travail est enregistré dans ce navigateur. Rechargez la page pour le retrouver.</p>
        <p className="muted">Détail à transmettre : {this.state.error.message}</p>
        <div className="actions">
          <Button kind="primary" onClick={() => window.location.reload()}>Recharger</Button>
        </div>
      </main>
    );
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <Main />
    </ErrorBoundary>
  );
}

function Main() {
  const work = useWork();
  const [view, setView] = useState<ViewName>("campaign");
  const [opened, setOpened] = useState<string>();

  if (!work.ready) {
    return (
      <div className="loading">
        <p>Ouverture…</p>
        {/* Affiché par la feuille de style au bout de quelques secondes : si un
            fichier de l'application est bloqué, aucun script ne peut prévenir. */}
        <p className="loading-late">
          L'application ne finit pas de s'ouvrir. Le réseau bloque peut-être un de ses fichiers.{" "}
          <a href="?">Recharger la page</a>
        </p>
      </div>
    );
  }

  const current = work.prepared.find(({ draft }) => draft.id === opened);
  if (current) {
    return <Workshop key={current.draft.id} work={work} prepared={current} onClose={() => setOpened(undefined)} />;
  }

  const empty = !work.library.templates.length && !work.campaign.coversheets.length;

  return (
    <div className="shell">
      <header className="chrome">
        <div className="brand">
          <span className="mark" aria-hidden>§</span>
          <strong>Coversheets</strong>
          {work.demo && <span className="badge">Démonstration fictive</span>}
        </div>
        <nav aria-label="Rubriques">
          {VIEWS.map(([name, label]) => (
            <button key={name} type="button" aria-current={view === name ? "page" : undefined} onClick={() => setView(name)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="actions">
          <FileButton accept=".xlsx,.json" onFiles={([file]) => void work.openFile(file)}>
            Ouvrir
          </FileButton>
          <Button
            disabled={empty}
            onClick={() =>
              downloadText(
                safeFileName(work.campaign.name || "campagne", "json"),
                serializeWork({ campaign: work.campaign, library: work.library }),
                "application/json",
              )
            }
          >
            Enregistrer
          </Button>
        </div>
      </header>

      <main>
        {!work.saved && (
          <Notice tone="warn">
            Ce navigateur refuse de garder votre travail. Enregistrez-le dans un fichier avant de fermer la page.
          </Notice>
        )}
        {work.message && (
          <Notice tone={work.message.tone} onClose={() => work.setMessage(undefined)}>
            {work.message.text}
          </Notice>
        )}
        {view === "campaign" && <CampaignView work={work} onOpen={setOpened} onNavigate={setView} />}
        {view === "library" && <LibraryView work={work} />}
        {view === "coverage" && <CoverageView work={work} onOpen={setOpened} />}
        {view === "help" && <HelpView work={work} />}
      </main>
    </div>
  );
}
