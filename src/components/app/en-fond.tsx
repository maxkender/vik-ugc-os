"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { genCreasStore } from "@/lib/data";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** Les générations lancées en fond (Créer, D'après une pub, Copie fidèle), visibles sur toutes les pages. */
type Job = { id: string; statut: string; app_slug: string | null; resultat: { titre?: string; action?: string; reponse?: string | null; creas?: string[]; rendu?: string | null } | null; erreur: string | null; created_at: string; updated_at: string };

// Une requête Vercel dure 300 s au plus : au-delà, la génération a été coupée (le monteur reprend les créas déjà écrites).
const COUPEE = 6 * 60_000;
const RECENT = 20 * 60_000;

const PAGE: Record<string, string> = { brief: "nouvelle", preparer: "type", recreer: "recreer", recreer_fidele: "copie", recreer_style: "recreer" };

export const lancerEnFond = () => window.dispatchEvent(new Event("generations"));

const etat = (j: Job, now: number) => (j.statut === "en_cours" && now - Date.parse(j.created_at) > COUPEE ? "coupee" : j.statut);
const duree = (j: Job, now: number) => {
  const s = Math.max(0, Math.round(((j.statut === "en_cours" ? now : Date.parse(j.updated_at)) - Date.parse(j.created_at)) / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")}`;
};

export function EnFond() {
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [ouvert, setOuvert] = useState(true);
  const [now, setNow] = useState(0);
  const vus = useRef(new Map<string, string>());
  const [caches, setCaches] = useState<string[]>([]);

  const charger = useCallback(async () => {
    const { data } = await supabaseBrowser().from("ads_jobs").select("id, statut, app_slug, resultat, erreur, created_at, updated_at").eq("kind", "generation").gt("created_at", new Date(Date.now() - 3 * 3600_000).toISOString()).order("created_at", { ascending: false }).limit(20);
    const rows = (data ?? []) as Job[];
    let change = false;
    for (const j of rows) {
      const avant = vus.current.get(j.id);
      if (avant && avant !== j.statut) {
        change = true;
        if (j.statut === "fini") toast.success(`${j.resultat?.titre ?? "Génération"} · prête`, { description: j.resultat?.reponse ?? undefined });
        if (j.statut === "erreur") toast.error(`${j.resultat?.titre ?? "Génération"} · ${j.erreur ?? "échec"}`);
      }
      if (!avant && j.statut === "en_cours") setOuvert(true);
      vus.current.set(j.id, j.statut);
    }
    if (change) void genCreasStore.load();
    setJobs(rows);
    setNow(Date.now());
  }, []);

  const enCours = jobs.some((j) => etat(j, now) === "en_cours");
  useEffect(() => {
    const go = () => void charger();
    const t0 = setTimeout(go, 0);
    const t = setInterval(go, enCours ? 3000 : 20_000);
    window.addEventListener("generations", go);
    window.addEventListener("focus", go);
    return () => { clearTimeout(t0); clearInterval(t); window.removeEventListener("generations", go); window.removeEventListener("focus", go); };
  }, [charger, enCours]);

  async function annuler(j: Job) {
    setJobs((js) => js.map((x) => (x.id === j.id ? { ...x, statut: "annule" } : x)));
    const r = (await fetch("/api/pubs/gen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "annuler_gen", id: j.id }) }).then((x) => x.json()).catch(() => ({ error: "Réseau" }))) as { error?: string };
    if (r.error) toast.error(r.error);
    else toast("Génération annulée");
    void charger();
    void genCreasStore.load();
  }

  const visibles = jobs.filter((j) => !caches.includes(j.id)).filter((j) => etat(j, now) === "en_cours" || now - Date.parse(j.updated_at) < RECENT);
  if (!visibles.length) return null;
  const n = visibles.filter((j) => etat(j, now) === "en_cours").length;

  return (
    <div className="glass fixed right-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 w-[min(340px,calc(100vw-1.5rem))] rounded-xl text-[12.5px] shadow-lg">
      <button type="button" onClick={() => setOuvert((o) => !o)} className="flex w-full items-center gap-2 px-3 py-2 text-left font-medium">
        {n ? <Loader2 className="size-3.5 animate-spin text-now motion-reduce:animate-none" aria-hidden /> : <Check className="size-3.5 text-muted-foreground" aria-hidden />}
        <span className="flex-1">{n ? `${n} génération${n > 1 ? "s" : ""} en cours` : "Générations"}</span>
        <ChevronDown className={cn("size-3.5 text-muted-foreground transition-transform duration-100", !ouvert && "rotate-180")} aria-hidden />
      </button>
      {ouvert && (
        <ul className="flex max-h-[50vh] flex-col overflow-y-auto border-t border-line">
          {visibles.map((j) => {
            const e = etat(j, now);
            return (
              <li key={j.id} className="flex items-center gap-2 border-b border-line px-3 py-2 last:border-b-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate">{j.resultat?.titre ?? "Génération"}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {j.app_slug ? `${j.app_slug} · ` : ""}
                    {e === "en_cours" ? "en cours" : e === "fini" ? `prête · ${j.resultat?.creas?.length ?? 0} créa${(j.resultat?.creas?.length ?? 0) > 1 ? "s" : ""}` : e === "annule" ? "annulée" : e === "coupee" ? "coupée, reprise par le monteur" : j.erreur ?? "échec"}
                    {" · "}<span className="num">{duree(j, now)}</span>
                  </p>
                </div>
                {e === "en_cours" && <button type="button" onClick={() => void annuler(j)} className="h-7 rounded-md border border-line px-2 text-[12px] text-muted-foreground transition-colors duration-100 hover:bg-accent hover:text-foreground">Annuler</button>}
                {e === "fini" && j.app_slug && <button type="button" onClick={() => router.push(`/creer/${PAGE[j.resultat?.action ?? ""] ?? "nouvelle"}?app=${j.app_slug}`)} className="h-7 rounded-md border border-line px-2 text-[12px] transition-colors duration-100 hover:bg-accent">Voir</button>}
                {e !== "en_cours" && <button type="button" aria-label="Masquer" onClick={() => setCaches((c) => [...c, j.id])} className="grid size-6 place-items-center rounded-md text-muted-foreground transition-colors duration-100 hover:bg-accent hover:text-foreground"><X className="size-3" aria-hidden /></button>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
