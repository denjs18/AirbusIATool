"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type ButtonProps = {
  children: ReactNode;
  onClick?: () => void;
  kind?: "primary" | "plain" | "quiet" | "danger";
  disabled?: boolean;
  label?: string;
};

export function Button({ children, onClick, kind = "plain", disabled, label }: ButtonProps) {
  return (
    <button type="button" className={`btn btn-${kind}`} onClick={onClick} disabled={disabled} aria-label={label}>
      {children}
    </button>
  );
}

/** Action irréversible : le premier appui demande confirmation sur place. */
export function ConfirmButton({ children, onConfirm }: { children: ReactNode; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [armed]);
  return (
    <Button
      kind={armed ? "danger" : "quiet"}
      onClick={() => {
        if (armed) onConfirm();
        setArmed(!armed);
      }}
    >
      {armed ? "Confirmer" : children}
    </Button>
  );
}

/** Bouton qui ouvre le sélecteur de fichiers. */
export function FileButton({
  children,
  accept,
  onFiles,
  kind = "plain",
  disabled,
  multiple,
}: Omit<ButtonProps, "onClick" | "label"> & {
  accept: string;
  onFiles: (files: File[]) => void;
  multiple?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button kind={kind} disabled={disabled} onClick={() => input.current?.click()}>
        {children}
      </Button>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // Vidé d'abord : on doit pouvoir recharger un fichier corrigé.
          event.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </>
  );
}

export function Field({
  label,
  value,
  onChange,
  placeholder,
  hint,
  list,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  list?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input value={value} placeholder={placeholder} list={list} onChange={(e) => onChange(e.target.value)} />
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function ProgressBar({ ratio, label }: { ratio: number; label: string }) {
  const percent = Math.round(ratio * 100);
  return (
    <div className="progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <span style={{ width: `${percent}%` }} data-full={ratio === 1 || undefined} />
    </div>
  );
}

export function Notice({ tone = "info", children, onClose }: { tone?: "info" | "warn" | "error" | "ok"; children: ReactNode; onClose?: () => void }) {
  return (
    <div className={`notice notice-${tone}`} role={tone === "error" ? "alert" : "status"}>
      <div>{children}</div>
      {onClose && (
        <Button kind="quiet" onClick={onClose} label="Fermer le message">
          ✕
        </Button>
      )}
    </div>
  );
}

export function Panel({ title, note, actions, children }: { title: string; note?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel">
      <header>
        <div>
          <h2>{title}</h2>
          {note && <p>{note}</p>}
        </div>
        {actions && <div className="actions">{actions}</div>}
      </header>
      {children}
    </section>
  );
}
