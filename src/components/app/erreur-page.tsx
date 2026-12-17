"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";

const texte = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e));

/** Une page qui plante : l'erreur exacte est affichée et gardée dans la base (ads_reglages « erreur_page ») pour la corriger. */
export function ErreurPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    // Nouvelle version mise en ligne pendant que la page était ouverte : les anciens morceaux de code n'existent plus.
    // On recharge une fois, tout seul, au lieu d'afficher une erreur.
    if (/ChunkLoadError|Loading chunk|dynamically imported module|Importing a module script|Failed to load chunk|Server Action/i.test(texte(error)) && !sessionStorage.getItem("recharge-auto")) {
      sessionStorage.setItem("recharge-auto", "1");
      return void location.reload();
    }
    sessionStorage.removeItem("recharge-auto");
    const pile = error instanceof Error ? (error.stack ?? "").slice(0, 2500) : "";
    void supabaseBrowser().from("ads_reglages").upsert({ cle: "erreur_page", valeur: { erreur: texte(error), pile, page: location.pathname + location.search, le: new Date().toISOString() }, updated_at: new Date().toISOString() });
  }, [error]);
  return (
    <div className="grid flex-1 place-items-center p-6">
      <div className="glass flex max-w-md flex-col gap-3 rounded-xl p-5 text-[13px]">
        <p className="flex items-center gap-2 font-semibold"><TriangleAlert className="size-4 text-bad" aria-hidden /> La page a planté</p>
        <p className="break-words font-mono text-[11.5px] text-muted-foreground">{texte(error)}</p>
        <button type="button" onClick={retry} className="h-8 self-start rounded-md border border-line px-3 transition-colors duration-100 hover:bg-accent">Réessayer</button>
      </div>
    </div>
  );
}
