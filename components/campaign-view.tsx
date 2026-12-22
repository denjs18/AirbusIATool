"use client";

import { useState } from "react";
import type { ViewName } from "./app";
import { Button, ConfirmButton, Field, FileButton, Panel, ProgressBar } from "./ui";
import type { Work } from "./use-work";
import { campaignVariables, newCoversheet, nextEditionLibrary } from "@/lib/campaign";
import { demoLibrary } from "@/lib/demo-library";
import { downloadBytes, safeFileName, XLSX_TYPE } from "@/lib/download";
import { documentTypesOf, knownRequirementsFor, profileFor } from "@/lib/templates";
import { libraryWorkbook, templateWorkbook } from "@/lib/workbook-export";

export function CampaignView({
  work,
  onOpen,
  onNavigate,
}: {
  work: Work;
  onOpen: (id: string) => void;
  onNavigate: (view: ViewName) => void;
}) {
  const { campaign, library, prepared } = work;
  const [choosing, setChoosing] = useState(false);

  if (!library.templates.length && !campaign.coversheets.length) return <Welcome work={work} onNavigate={onNavigate} />;

  const set = (change: Partial<typeof campaign>) => work.setCampaign((c) => ({ ...c, ...change }));
  const types = documentTypesOf(library);
  const variables = campaignVariables(campaign, library);
  const ready = prepared.filter((p) => p.ready).length;

  function add(type: string) {
    const id = `${type}-${Date.now().toString(36)}`;
    const profile = profileFor(library, type);
    work.setCampaign((c) => ({
      ...c,
      coversheets: [
        ...c.coversheets,
        { ...newCoversheet(type, id), enclosed: [{ ref: "", issue: "", title: profile?.name ?? "" }] },
      ],
    }));
    onOpen(id);
  }

  return (
    <>
      <div className="page-title">
        <div>
          <h1>{campaign.name || "Campagne sans nom"}</h1>
          <p>
            {prepared.length === 0
              ? "Aucune coversheet pour l'instant."
              : `${ready} coversheet${ready > 1 ? "s" : ""} prête${ready > 1 ? "s" : ""} sur ${prepared.length}.`}
          </p>
        </div>
        <Button kind="primary" onClick={() => setChoosing(!choosing)}>
          Nouvelle coversheet
        </Button>
      </div>

      {choosing && (
        <Panel title="Pour quel document de certification ?" note="Les documents proposés viennent du classeur.">
          <div className="choices">
            {types.map((type) => {
              const count = knownRequirementsFor(library, type).length;
              return (
                <button key={type} type="button" className="choice" onClick={() => add(type)}>
                  <strong>{type}</strong>
                  <span>{profileFor(library, type)?.name}</span>
                  <small>{count} exigence{count > 1 ? "s" : ""}</small>
                </button>
              );
            })}
          </div>
        </Panel>
      )}

      {prepared.length > 0 && (
        <ul className="cards">
          {prepared.map(({ draft, progress, issues, ready: done }) => {
            const open = issues.filter((i) => i.blocking).length;
            return (
              <li key={draft.id} className="card">
                <button type="button" className="card-main" onClick={() => onOpen(draft.id)}>
                  <span className="card-type">{draft.documentType}</span>
                  <strong>{draft.ref || "Référence à saisir"}</strong>
                  <span className="muted">
                    {profileFor(library, draft.documentType)?.name ?? draft.enclosed[0]?.title}
                    {draft.issue && `, issue ${draft.issue}`}
                  </span>
                  <ProgressBar ratio={progress.ratio} label={`Avancement de ${draft.ref || draft.documentType}`} />
                  <span className={done ? "state state-done" : "state"}>
                    {done
                      ? "Prête à exporter"
                      : draft.selected.length
                        ? `${open} point${open > 1 ? "s" : ""} à compléter`
                        : "Exigences à choisir"}
                  </span>
                </button>
                <ConfirmButton
                  onConfirm={() => {
                    work.dropDocuments(draft.id);
                    work.setCampaign((c) => ({ ...c, coversheets: c.coversheets.filter((s) => s.id !== draft.id) }));
                  }}
                >
                  Supprimer
                </ConfirmButton>
              </li>
            );
          })}
        </ul>
      )}

      <Panel title="Valeurs communes" note="Saisies une fois, reprises dans toutes les coversheets.">
        <div className="fields">
          <Field label="Nom de la campagne" value={campaign.name} onChange={(name) => set({ name })} />
          <Field label="Programme" value={campaign.programme} onChange={(programme) => set({ programme })} />
          <Field label="ATA" value={campaign.ata} onChange={(ata) => set({ ata })} />
          <Field label="Rédacteur" value={campaign.author} onChange={(author) => set({ author })} />
          {variables.map((name) => (
            <Field
              key={name}
              label={`{${name}}`}
              value={campaign.variables[name] ?? ""}
              onChange={(value) =>
                work.setCampaign((c) => ({ ...c, variables: { ...c.variables, [name]: value } }))
              }
            />
          ))}
        </div>
      </Panel>

      {prepared.length > 0 && (
        <Panel
          title="Préparer la prochaine campagne"
          note="Le classeur reprend vos textes corrigés. Chaque chapitre pointé devient l'indication de recherche de la prochaine édition."
          actions={
            <Button
              onClick={() =>
                downloadBytes(
                  safeFileName(`classeur-apres-${campaign.name || "campagne"}`, "xlsx"),
                  libraryWorkbook(nextEditionLibrary(campaign, library)),
                  XLSX_TYPE,
                )
              }
            >
              Télécharger le classeur enrichi
            </Button>
          }
        >
          {null}
        </Panel>
      )}
    </>
  );
}

function Welcome({ work, onNavigate }: { work: Work; onNavigate: (view: ViewName) => void }) {
  return (
    <section className="welcome">
      <div className="welcome-text">
        <h1>
          Vos textes sont déjà écrits. Il reste à pointer les <span className="gap-word">§</span>
        </h1>
        <p>
          Choisissez un document de certification, cochez les exigences : la coversheet se monte avec les textes de
          votre classeur. L&apos;outil ouvre le document joint à côté et vous aide à retrouver chaque chapitre.
        </p>
        <div className="actions">
          <Button kind="primary" onClick={work.startDemo}>
            Essayer avec des données fictives
          </Button>
          <FileButton accept=".xlsx,.json" onFiles={([file]) => void work.openFile(file)}>
            Ouvrir mon classeur
          </FileButton>
        </div>
        <p className="muted">
          Pas encore de classeur ?{" "}
          <button
            type="button"
            className="link"
            onClick={() => downloadBytes("modele-classeur.xlsx", templateWorkbook(demoLibrary()), XLSX_TYPE)}
          >
            Téléchargez le modèle
          </button>{" "}
          ou{" "}
          <button type="button" className="link" onClick={() => onNavigate("library")}>
            partez d&apos;anciennes coversheets
          </button>
          .
        </p>
        <p className="muted">Les documents sont lus dans ce navigateur. Rien n&apos;est envoyé.</p>
      </div>
      <div className="welcome-paper" aria-hidden>
        <h3>CS 25.671(c) Amdt 27</h3>
        <p>
          The list of single failures and the way each one is contained are in <mark>§x.x</mark>; the combinations that
          remain possible are in <b>§4.2</b>.
        </p>
      </div>
    </section>
  );
}
