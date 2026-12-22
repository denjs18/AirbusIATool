import type { Metadata } from "next";
import DiagnosticPanel from "@/components/diagnostic-panel";

export const metadata: Metadata = { title: "Diagnostic de compatibilité" };

/** Page à part : elle reste accessible même si l'application ne s'ouvre pas. */
export default function DiagnosticPage() {
  return (
    <main className="standalone">
      <a href="/">← Retour à l&apos;outil</a>
      <DiagnosticPanel />
    </main>
  );
}
