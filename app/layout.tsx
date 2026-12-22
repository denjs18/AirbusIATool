import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Coversheets de certification",
  description: "Aide à la rédaction des coversheets de certification. Traitement dans le navigateur.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#10233c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
