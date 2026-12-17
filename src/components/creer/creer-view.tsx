"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ViewHeader } from "@/components/app/shell";
import { AppPicker, useApp } from "@/components/creer/app-picker";
import { field } from "@/components/dev/ui";
import { CreasLibrary } from "@/components/pubs/creas-library";
import { Generator, type Mode } from "@/components/pubs/generator";
import { adsIdeesStore } from "@/lib/data";
import { useRows } from "@/lib/store";
import { cn } from "@/lib/utils";

export const MODES_PAGE: Record<Mode, { titre: string; origines: string[] }> = {
  nouveau: { titre: "Nouvelle pub", origines: ["nouveau", "idee"] },
  format: { titre: "Depuis un type", origines: ["format"] },
  exemple: { titre: "D'après une pub", origines: ["exemple"] },
  fidele: { titre: "Copie fidèle", origines: ["fidele"] },
  iterer: { titre: "Itérer", origines: ["iterer", "traduire"] },
};
const PERIODES = [7, 30, 90, 365] as const;

/** Une façon de créer : le formulaire, ce qui attend d'être validé (avec l'éditeur de montage), puis toutes ses créas par étape. */
export function CreerView({ mode }: { mode: Mode }) {
  const app = useApp();
  const params = useSearchParams();
  const ideeId = params.get("idee");
  const idee = useRows(adsIdeesStore).find((i) => i.id === ideeId);
  const [days, setDays] = useState<number>(30);
  const page = MODES_PAGE[mode];
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <ViewHeader title={page.titre}><AppPicker app={app} /></ViewHeader>
      <div className="flex min-w-0 flex-col gap-6 px-4 pb-24 md:px-6">
        {idee && mode === "nouveau" && <p className="text-[12.5px] text-muted-foreground">Depuis l&apos;idée « {idee.titre} »</p>}
        {app.slug && <Generator key={`${app.slug}-${idee?.id ?? ""}`} slug={app.slug} fixe={mode} idee={idee && mode === "nouveau" ? { id: idee.id, texte: [idee.titre, idee.texte].filter(Boolean).join("\n"), exemple: idee.exemple, musique: idee.musique, plans: idee.plans } : undefined} />}
        {app.slug && (
          <section className="flex flex-col gap-3">
            <header className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-[16px] font-semibold tracking-tight">Toutes ces créas</h2>
              <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Période" className={cn(field, "ml-auto h-8 text-[12.5px]")}>
                {PERIODES.map((d) => <option key={d} value={d}>{d} derniers jours</option>)}
              </select>
            </header>
            <CreasLibrary slug={app.slug} days={days} origines={page.origines} />
          </section>
        )}
      </div>
    </div>
  );
}
