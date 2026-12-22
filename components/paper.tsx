"use client";

/**
 * Feuille de la coversheet, telle qu'elle sortira, avec ses repères à remplir
 * directement dans la phrase.
 */
import { useState, type ReactNode } from "react";
import { Button } from "./ui";
import type { Section } from "@/lib/campaign";
import { splitRich } from "@/lib/placeholders";

export interface GapRef {
  section: string;
  slot: number;
}

export const gapId = (gap: GapRef) => `gap-${gap.section}-${gap.slot}`.replace(/[^\w-]/g, "_");
export const sameGap = (a?: GapRef, b?: GapRef) => a?.section === b?.section && a?.slot === b?.slot;

interface Handlers {
  values: Record<string, string>;
  automatic: string[];
  unknown: (gap: GapRef) => boolean;
  active?: GapRef;
  onFocusGap: (gap: GapRef) => void;
  onFill: (gap: GapRef, value: string) => void;
  onNext: (gap: GapRef, step: 1 | -1) => void;
  onVariable: (name: string, value: string) => void;
  onMissingField: () => void;
}

/** Une ligne de texte avec ses repères ; les puces gardent leur retrait. */
function RichText({ section, on }: { section: Section; on: Handlers }) {
  const lines: ReactNode[][] = [[]];
  splitRich(section.source).forEach((part, position) => {
    if (part.kind === "text") {
      part.text.split("\n").forEach((piece, i) => {
        if (i > 0) lines.push([]);
        if (piece) lines[lines.length - 1].push(piece);
      });
      return;
    }
    const target = lines[lines.length - 1];
    if (part.kind === "slot") {
      const gap = { section: section.key, slot: part.index };
      target.push(
        <GapInput key={position} gap={gap} hint={part.hint} marker={part.marker} value={section.fills[part.index] ?? ""} on={on} />,
      );
      return;
    }
    const value = on.values[part.name];
    if (value) target.push(<span key={position} className="variable">{value}</span>);
    else if (on.automatic.includes(part.name)) {
      target.push(
        <button key={position} type="button" className="variable-missing" onClick={on.onMissingField}>
          {part.name} à saisir
        </button>,
      );
    } else target.push(<VariableInput key={position} name={part.name} onCommit={on.onVariable} />);
  });

  return (
    <>
      {lines.map((line, i) => {
        const first = typeof line[0] === "string" ? line[0] : "";
        const bullet = /^\s*(?:[•●▪*○]|[-–−])\s+/.exec(first);
        if (bullet) line[0] = first.slice(bullet[0].length);
        return line.length ? (
          <p key={i} className={bullet ? "bullet" : undefined}>{line}</p>
        ) : null;
      })}
    </>
  );
}

/** Repère de chapitre, rempli dans la phrase. */
function GapInput({ gap, hint, marker, value, on }: { gap: GapRef; hint?: string; marker: string; value: string; on: Handlers }) {
  const placeholder = hint ? `était ${hint}` : "à pointer";
  const state = !value.trim() ? "open" : on.unknown(gap) ? "unknown" : "done";
  return (
    <span className="gap" data-state={state} data-active={sameGap(on.active, gap) || undefined}>
      {marker.startsWith("§") && !/^\s*(?:§|app|annex)/i.test(value) && <span aria-hidden>§</span>}
      <input
        id={gapId(gap)}
        value={value}
        placeholder={placeholder}
        aria-label={`Chapitre à pointer${hint ? `, ${hint} à l'édition précédente` : ""}`}
        autoComplete="off"
        // Sur téléphone, le panneau du document porte son propre champ : le
        // clavier ne doit pas recouvrir les propositions.
        inputMode={typeof window !== "undefined" && window.matchMedia("(max-width: 900px)").matches ? "none" : "text"}
        style={{ width: `${Math.max(value ? value.length : placeholder.length * 0.88, 2.5) + 0.6}ch` }}
        onFocus={() => on.onFocusGap(gap)}
        onChange={(event) => on.onFill(gap, event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          on.onNext(gap, event.shiftKey ? -1 : 1);
        }}
      />
    </span>
  );
}

function VariableInput({ name, onCommit }: { name: string; onCommit: (name: string, value: string) => void }) {
  const [value, setValue] = useState("");
  const commit = () => value.trim() && onCommit(name, value.trim());
  return (
    <span className="gap" data-state="open">
      <input
        value={value}
        placeholder={name}
        aria-label={`Valeur commune ${name}`}
        style={{ width: `${Math.max(value.length, name.length) + 1}ch` }}
        onChange={(event) => setValue(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => event.key === "Enter" && commit()}
      />
    </span>
  );
}

export function PaperSection({
  section,
  documentMoc,
  on,
  onEdit,
  onSplit,
  onRemove,
}: {
  section: Section;
  documentMoc: string;
  on: Handlers;
  onEdit: (text: string) => void;
  onSplit?: () => void;
  onRemove?: () => void;
}) {
  const [draft, setDraft] = useState<string>();
  const isBlock = section.kind === "block";
  if (!isBlock && !section.source && draft === undefined) {
    return (
      <div className="paper-section paper-empty">
        <Button kind="quiet" onClick={() => setDraft("")}>Ajouter une phrase de clôture</Button>
      </div>
    );
  }
  const moc = section.mocIds.join(", ");

  return (
    <div className="paper-section" id={`section-${gapId({ section: section.key, slot: 0 })}`}>
      {isBlock && <h3>{section.heading}</h3>}
      {isBlock && moc && moc !== documentMoc && <p>MoC {moc}</p>}

      {draft === undefined ? (
        section.source ? (
          <RichText section={section} on={on} />
        ) : (
          <button type="button" className="write-here" onClick={() => setDraft("")}>
            Aucun texte dans le classeur pour cette exigence. Rédiger la justification
          </button>
        )
      ) : (
        <div className="editor">
          <textarea
            autoFocus
            value={draft}
            aria-label={`Texte de ${section.heading || section.kind}`}
            rows={Math.min(16, 3 + draft.split("\n").length + Math.ceil(draft.length / 80))}
            onChange={(event) => setDraft(event.target.value)}
          />
          <p>Écrivez §x.x là où un chapitre reste à pointer.</p>
          <div className="actions">
            <Button
              kind="primary"
              onClick={() => {
                onEdit(draft);
                setDraft(undefined);
              }}
            >
              Valider le texte
            </Button>
            <Button onClick={() => setDraft(undefined)}>Annuler</Button>
          </div>
        </div>
      )}

      {draft === undefined && (
        <div className="section-tools">
          {section.source && <Button kind="quiet" onClick={() => setDraft(section.source)}>Modifier le texte</Button>}
          {onSplit && section.splittable && <Button kind="quiet" onClick={onSplit}>Séparer les exigences</Button>}
          {onRemove && <Button kind="quiet" onClick={onRemove}>Retirer</Button>}
          {section.edited && <span>Texte modifié</span>}
        </div>
      )}
    </div>
  );
}
