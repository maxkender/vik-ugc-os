"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ExternalLink, Loader2, Plus, RotateCw, Search, Sparkles, X } from "lucide-react";
import { ViewHeader } from "@/components/app/shell";
import { btn, btnMain, field } from "@/components/dev/ui";
import { useSigned } from "@/components/pubs/signed";
import { adsEclaireurStore, adsFormatsStore, appsStore } from "@/lib/data";
import { useRows } from "@/lib/store";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { AdsEclaireur } from "@/lib/types";
import { cn } from "@/lib/utils";

type Onglet = "nouveau" | "connu" | "ajoute" | "attente" | "ecarte";
const ONGLETS: [Onglet, string][] = [["nouveau", "Nouveaux formats"], ["connu", "Déjà chez nous"], ["ajoute", "Ajoutés"], ["attente", "En analyse"], ["ecarte", "Écartés"]];
const dans = (o: Onglet, s: AdsEclaireur["statut"]) => (o === "attente" ? ["a_analyser", "en_analyse", "erreur"].includes(s) : s === o);
type Job = { id: string; statut: string; resultat: { nouvelles?: number; trouvees?: number; erreurs?: string[] } | null; erreur: string | null; updated_at: string; actif?: boolean };

const fmt = (n: unknown) => (typeof n === "number" ? (n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e3 ? `${Math.round(n / 1e3)} k` : String(Math.round(n))) : null);
async function post(body: Record<string, unknown>, url = "/api/eclaireur") {
  const r = (await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => ({ error: "Réseau" }))) as Record<string, unknown> & { error?: string };
  if (r.error) throw new Error(r.error);
  return r;
}

/** Éclaireur de formats : à la demande, des pubs qui marchent chez les autres, lues par Gemini. Rien n'est publié. */
export function EclaireurView() {
  const rows = useRows(adsEclaireurStore);
  const formats = useRows(adsFormatsStore);
  const apps = useRows(appsStore).filter((a) => a.active).sort((a, b) => a.sort_order - b.sort_order);
  const [onglet, setOnglet] = useState<Onglet>("nouveau");
  const [terms, setTerms] = useState("");
  const [sources, setSources] = useState<string[]>(["facebook", "tiktok"]);
  const [job, setJob] = useState<Job | null>(null);
  const enCours = Boolean(job?.actif);

  // La dernière recherche : suivie tant qu'elle tourne.
  useEffect(() => {
    let alive = true;
    const lire = async () => {
      const { data } = await supabaseBrowser().from("ads_jobs").select("id, statut, resultat, erreur, updated_at").eq("kind", "eclaireur").order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (!alive || !data) return;
      setJob((avant) => {
        const j = { ...(data as Job) };
        j.actif = ["file", "en_cours"].includes(j.statut) && Date.now() - new Date(j.updated_at).getTime() < 6 * 60_000;
        if (avant?.id === j.id && avant.actif && !j.actif) {
          if (j.statut === "erreur") toast.error(j.erreur ?? "Recherche échouée.");
          else toast.success(j.resultat?.nouvelles ? `${j.resultat.nouvelles} pubs à analyser` : (j.erreur ?? "Rien de nouveau cette fois."));
        }
        return j;
      });
    };
    void lire();
    const t = setInterval(lire, enCours ? 4000 : 30000);
    return () => { alive = false; clearInterval(t); };
  }, [enCours]);

  const liste = useMemo(() => rows.filter((r) => dans(onglet, r.statut)).sort((a, b) => (b.fiche?.note ?? 0) - (a.fiche?.note ?? 0) || b.score - a.score), [rows, onglet]);
  const attente = rows.filter((r) => r.statut === "a_analyser" || r.statut === "en_analyse").length;
  const signed = useSigned(liste.map((r) => r.fichier));

  async function lancer() {
    try {
      const r = await post({ action: "chercher", sources, terms: terms.trim() || undefined });
      setJob({ id: String(r.job), statut: "file", resultat: null, erreur: null, updated_at: new Date().toISOString(), actif: true });
      toast("Recherche lancée", { description: "Les pubs arrivent ici une à une, analysées." });
    } catch (e) { toast.error((e as Error).message); }
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <ViewHeader title="Éclaireur">
        <div className="flex flex-wrap items-center gap-1.5">
          <input value={terms} onChange={(e) => setTerms(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !enCours) void lancer(); }}
            placeholder="Mots-clés (sinon nos niches)" className={cn(field, "h-9 w-56")} />
          {(["facebook", "tiktok"] as const).map((s) => (
            <button key={s} type="button" aria-pressed={sources.includes(s)} onClick={() => setSources((x) => (x.includes(s) ? (x.length > 1 ? x.filter((y) => y !== s) : x) : [...x, s]))}
              className={cn("h-9 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors duration-100", sources.includes(s) ? "border-foreground bg-foreground text-background" : "border-line text-muted-foreground hover:text-foreground")}>
              {s === "facebook" ? "Facebook" : "TikTok"}
            </button>
          ))}
          <button type="button" onClick={() => void lancer()} disabled={enCours} className={cn(btnMain, "bg-now text-white")}>
            {enCours ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Search className="size-3.5" aria-hidden />} {enCours ? "Recherche…" : "Chercher"}
          </button>
        </div>
      </ViewHeader>

      <div className="flex flex-col gap-4 px-4 pb-24 md:px-6">
        <div className="flex flex-wrap items-center gap-1">
          {ONGLETS.map(([k, l]) => {
            const n = rows.filter((r) => dans(k, r.statut)).length;
            if (!n && k !== "nouveau" && k !== onglet) return null;
            return (
              <button key={k} type="button" aria-pressed={onglet === k} onClick={() => setOnglet(k)} className={cn("h-7 rounded-md border px-2 text-[12px] font-medium transition-colors duration-100", onglet === k ? "border-foreground bg-foreground text-background" : "border-line text-muted-foreground hover:text-foreground")}>
                {l} <span className="font-mono opacity-70">{n}</span>
              </button>
            );
          })}
          {attente > 0 && <span className="ml-2 inline-flex items-center gap-1.5 text-[12px] text-muted-foreground"><Loader2 className="size-3 animate-spin" aria-hidden /> <span className="num">{attente}</span> en analyse</span>}
        </div>

        {!liste.length && (
          <p className="rounded-xl border border-dashed border-line py-10 text-center text-[13px] text-muted-foreground">
            {rows.length ? "Rien ici." : "Lance une recherche : Facebook et TikTok, les pubs qui tiennent, analysées une à une."}
          </p>
        )}
        <div className="grid items-start gap-3 lg:grid-cols-2 2xl:grid-cols-3">
          {liste.map((r) => <Carte key={r.id} r={r} src={r.fichier ? signed[r.fichier] : undefined} apps={apps.map((a) => ({ slug: a.slug, nom: a.name }))} formatNom={(id) => formats.find((f) => f.id === id)?.nom ?? id} />)}
        </div>
      </div>
    </div>
  );
}

function Carte({ r, src, apps, formatNom }: { r: AdsEclaireur; src?: string; apps: { slug: string; nom: string }[]; formatNom: (id: string) => string }) {
  const f = r.fiche;
  const s = r.signaux;
  const [app, setApp] = useState(f?.apps?.[0] ?? apps[0]?.slug ?? "");
  const [occupe, setOccupe] = useState<string | null>(null);
  const chiffres = r.source === "facebook"
    ? [s.jours != null && `${s.jours} j en ligne`, Number(s.variantes) > 1 && `${s.variantes} variantes`]
    : [s.ctr != null && `CTR ${Number(s.ctr).toFixed(1)} %`, fmt(s.impressions) && `${fmt(s.impressions)} vues`, fmt(s.likes) && `${fmt(s.likes)} likes`, s.pays as string];
  const media = src ?? (r.media === "video" ? undefined : r.cover_url ?? undefined);

  async function faire(quoi: string, fn: () => Promise<void>) {
    setOccupe(quoi);
    try { await fn(); } catch (e) { toast.error((e as Error).message); } finally { setOccupe(null); }
  }
  const ajouter = () => faire("ajouter", async () => {
    const out = await post({ action: "ajouter", id: r.id });
    toast.success("Ajouté à tes formats", { description: formatNom(String(out.format)) });
  });
  const essayer = () => faire("essayer", async () => {
    const { veille } = await post({ action: "veille", id: r.id });
    await post({ action: "recreer", veille, app, langue: "fr", fond: true }, "/api/pubs/gen");
    toast.success(`Créa en route pour ${apps.find((a) => a.slug === app)?.nom ?? app}`, { description: "D'après cette pub, dans Pubs quand elle est prête." });
  });

  return (
    <article className={cn("glass flex gap-3 rounded-2xl p-3", r.statut === "ecarte" && "opacity-60")}>
      <div className="relative w-32 shrink-0 overflow-hidden rounded-xl bg-black/80 sm:w-40">
        <div className="aspect-[9/16]">
          {media && (r.media === "video" && src
            ? <video src={media} poster={r.cover_url ?? undefined} controls muted loop playsInline preload="metadata" className="size-full object-cover" />
            // eslint-disable-next-line @next/next/no-img-element
            : <img src={media} alt="" className="size-full object-cover" />)}
          {!media && <div className="grid size-full place-items-center text-[11px] text-white/60">{r.statut === "erreur" ? "Indisponible" : <Loader2 className="size-4 animate-spin" aria-hidden />}</div>}
        </div>
        <span className="absolute top-1.5 left-1.5 rounded bg-black/60 px-1.5 py-0.5 font-mono text-[10.5px] text-white">{r.source === "facebook" ? "FB" : "TT"}</span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[12px] text-muted-foreground">{r.annonceur}</p>
            <h3 className="text-[15px] leading-snug font-semibold">{f?.nom ?? (r.statut === "erreur" ? "Analyse impossible" : "Analyse en cours…")}</h3>
          </div>
          {f && <span className={cn("num shrink-0 rounded-md border px-1.5 py-0.5 text-[12px]", f.note >= 8 ? "border-foreground font-semibold" : "border-line text-muted-foreground")}>{f.note}/10</span>}
        </div>
        <p className="num flex flex-wrap gap-x-2 text-[11.5px] text-muted-foreground">{chiffres.filter(Boolean).map((c) => <span key={String(c)}>{c}</span>)}</p>

        {r.statut === "erreur" && <p className="text-[12.5px] text-muted-foreground">{r.erreur}</p>}
        {f && (
          <>
            <p className="text-[13px] leading-snug">{f.description}</p>
            {f.structure.length > 0 && (
              <ol className="flex flex-col gap-0.5 border-l border-line pl-2.5 text-[12px] text-muted-foreground">
                {f.structure.map((x, i) => <li key={i}>{x}</li>)}
              </ol>
            )}
            {f.pourquoi && <p className="text-[12.5px] leading-snug"><span className="font-semibold">Pourquoi ça marche · </span>{f.pourquoi}</p>}
            {f.accroche && <p className="rounded-lg bg-muted/60 px-2.5 py-1.5 text-[12.5px] italic">« {f.accroche} »</p>}
            {!f.nouveau && f.proche && <p className="text-[12px] text-muted-foreground">Proche de <Link href="/types" className="underline underline-offset-2">{formatNom(f.proche)}</Link></p>}
            {f.accroches.length > 0 && (
              <details className="text-[12.5px]">
                <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Accroches dans ce style</summary>
                <ul className="mt-1 flex flex-col gap-1 pl-1">{f.accroches.map((a, i) => <li key={i}>{a}</li>)}</ul>
              </details>
            )}
          </>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
          {f && r.statut !== "ajoute" && (
            <button type="button" onClick={() => void ajouter()} disabled={!!occupe} className={cn(btnMain, "h-8 px-2.5 text-[12.5px]")}>
              {occupe === "ajouter" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Plus className="size-3.5" aria-hidden />} Ajouter à mes formats
            </button>
          )}
          {r.statut === "ajoute" && r.format_id && <span className="text-[12px] text-muted-foreground">Dans tes formats : {formatNom(r.format_id)}</span>}
          {f && apps.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <select value={app} onChange={(e) => setApp(e.target.value)} className={cn(field, "h-8 px-2 text-[12.5px]")} aria-label="App">
                {apps.map((a) => <option key={a.slug} value={a.slug}>{a.nom}</option>)}
              </select>
              <button type="button" onClick={() => void essayer()} disabled={!!occupe || !app} className={cn(btn, "h-8 px-2.5 text-[12.5px]")}>
                {occupe === "essayer" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Sparkles className="size-3.5" aria-hidden />} Essayer
              </button>
            </span>
          )}
          {r.statut === "erreur" && (
            <button type="button" onClick={() => void faire("re", async () => { await post({ action: "reanalyser", id: r.id }); })} className={cn(btn, "h-8 px-2.5 text-[12.5px]")}><RotateCw className="size-3.5" aria-hidden /> Réessayer</button>
          )}
          {r.statut !== "ecarte" && r.statut !== "ajoute" && (
            <button type="button" onClick={() => void faire("ecarter", async () => { await post({ action: "ecarter", id: r.id }); })} className={cn(btn, "h-8 border-transparent px-2 text-[12.5px] text-muted-foreground")}><X className="size-3.5" aria-hidden /> Pas pour nous</button>
          )}
          {r.lien && <a href={r.lien} target="_blank" rel="noreferrer" className="ml-auto inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-100 hover:text-foreground" aria-label="Voir la pub d'origine"><ExternalLink className="size-3.5" aria-hidden /></a>}
        </div>
      </div>
    </article>
  );
}
