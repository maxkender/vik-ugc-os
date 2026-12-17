"use client";

import "./globals.css";
import { ErreurPage } from "@/components/app/erreur-page";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="fr">
      <body className="flex min-h-dvh flex-col bg-background text-foreground">
        <ErreurPage error={error} retry={retry} />
      </body>
    </html>
  );
}
