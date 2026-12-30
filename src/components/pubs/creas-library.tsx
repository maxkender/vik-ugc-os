"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ImageOff, Languages, LayoutGrid, Rows3, Search } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { CartesCreas, Traduire } from "@/components/pubs/generator";
import { field, since } from "@/components/dev/ui";
import { useSigned } from "@/components/pubs/signed";
import { adsAccountsStore, adsAdsStore, adsDailyStore, genCreasStore, syncRunsStore } from "@/lib/data";
import { eur, int } from "@/lib/format";
import { useRows } from "@/lib/store";
import type { AdsAd, GenCrea } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * La bibliothèque des créas d'une app : chaque pub Meta avec tous ses chiffres sur la période, plus les créas gardées
 * du générateur pas encore lancées. Les chiffres viennent de la synchro Meta (lecture seule), relancée toute seule
 * à l'ouverture si elle date de plus de 30 min, et arrivent en direct (realtime) sans recharger.
 */
type Sum = { spend: number; impressions: number; clicks: number; installs: number; essais: number; achats: number; revenus: number };
const zero = (): Sum => ({ spend: 0, impressions: 0, clicks: 0, installs: 0, essais: 0, achats: 0, revenus: 0 });
type Item = {
  key: string; nom: string; ad: AdsAd | null; gen: GenCrea | null; s: Sum; jours: number[];
  statut: string; campagne: string | null; format: string | null; langue: string | null; verdict: string;
};
type Metric = { k: string; label: string; v: (i: Item) => number | null; fmt: (n: number | null) => string };

const per = (a: number, b: number) => (b > 0 ? a / b : null);
const pctTxt = (n: number | null) => (n == null ? "–" : `${(n * 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`);
const roasTxt = (n: number | null) => (n == null ? "–" : `×${n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const eur2 = (n: number | null) => (n == null ? "–" : eur(n, 2));
const eur0 = (n: number | null) => (n == null ? "–" : eur(n));

const METRICS: Metric[] = [
  { k: "spend", label: "Dépensé", v: (i) => i.s.spend, fmt: eur0 },
  { k: "impressions", label: "Impressions", v: (i) => i.s.impressions, fmt: int },
  { k: "clicks", label: "Clics", v: (i) => i.s.clicks, fmt: int },
  { k: "ctr", label: "CTR", v: (i) => per(i.s.clicks, i.s.impressions), fmt: pctTxt },
  { k: "cpm", label: "CPM", v: (i) => (i.s.impressions ? (i.s.spend / i.s.impressions) * 1000 : null), fmt: eur2 },
  { k: "installs", label: "Installs", v: (i) => i.s.installs, fmt: int },
  { k: "cpi", label: "Coût / install", v: (i) => per(i.s.spend, i.s.installs), fmt: eur2 },
  { k: "essais", label: "Essais", v: (i) => i.s.essais, fmt: int },
  { k: "cpe", label: "Coût / essai", v: (i) => per(i.s.spend, i.s.essais), fmt: eur2 },
  { k: "achats", label: "Achats", v: (i) => i.s.achats, fmt: int },
  { k: "revenus", label: "Revenus", v: (i) => i.s.revenus, fmt: eur0 },
  { k: "roas", label: "ROAS", v: (i) => per(i.s.revenus, i.s.spend), fmt: roasTxt },
];
const M = Object.fromEntries(METRICS.map((m) => [m.k, m])) as Record<string, Metric>;

const STATUTS: Record<string, [string, string]> = {
  ACTIVE: ["Active", "bg-good-soft text-good"],
  PAUSED: ["En pause", "bg-muted text-muted-foreground"], CAMPAIGN_PAUSED: ["En pause", "bg-muted text-muted-foreground"], ADSET_PAUSED: ["En pause", "bg-muted text-muted-foreground"],
  DISAPPROVED: ["Refusée", "bg-bad-soft text-bad"], WITH_ISSUES: ["Problème", "bg-warn-soft text-warn"], PENDING_REVIEW: ["En vérification", "bg-info-soft text-info"],
  ARCHIVED: ["Archivée", "bg-muted text-faint"], DELETED: ["Supprimée", "bg-muted text-faint"], PAS_LANCEE: ["Pas lancée", "bg-now-soft text-now"],
  A_VALIDER: ["À valider", "bg-info-soft text-info"], EN_RENDU: ["En rendu", "bg-muted text-muted-foreground"], JETEE: ["Jetée", "bg-muted text-faint"], ERREUR_RENDU: ["Rendu raté", "bg-bad-soft text-bad"],
};
/** Où en est une créa : non validée, validée, en test (dans une campagne), non performante, arrêtée ou jetée. */
function etape(i: { ad: AdsAd | null; gen: GenCrea | null; statut: string; verdict: string }): string {
  if (!i.ad) return i.gen?.statut === "gardee" ? "validee" : i.gen?.statut === "jetee" ? "jetee" : "non_validee";
  if (i.verdict === "Couper" || i.statut === "DISAPPROVED") return "non_perf";
  return /^(ACTIVE|PENDING_REVIEW|IN_PROCESS|WITH_ISSUES|PREAPPROVED)$/.test(i.statut) ? "en_test" : "arretee";
}
const ETAPES = [["non_validee", "À valider"], ["validee", "Gardées"], ["en_test", "En test"], ["non_perf", "Non performantes"], ["arretee", "Arrêtées"], ["jetee", "Jetées"], ["", "Toutes"]] as const;
export const ORIGINE_NOM: Record<string, string> = { nouveau: "Nouvelle", idee: "Depuis une idée", format: "Depuis un type", exemple: "Recréée", fidele: "Copie fidèle", iterer: "Itération", traduire: "Traduction" };
/** Statut d'une créa du générateur qui n'est pas (encore) chez Meta. */
const GEN_STATUT: Record<string, string> = { gardee: "PAS_LANCEE", rendu: "A_VALIDER", en_attente: "EN_RENDU", jetee: "JETEE", erreur: "ERREUR_RENDU" };
const VERDICTS: Record<string, string> = { Doubler: "bg-good-soft text-good", Garder: "bg-info-soft text-info", "À surveiller": "bg-warn-soft text-warn", Couper: "bg-bad-soft text-bad", "Trop tôt": "bg-muted text-muted-foreground", "–": "bg-muted text-faint" };

function verdict(s: Sum, cible: number, lancee: boolean): string {
  if (!lancee) return "–";
  if (s.spend < 20) return "Trop tôt";
  const r = s.revenus / s.spend;
  return r >= cible * 1.3 ? "Doubler" : r >= cible ? "Garder" : r >= cible * 0.6 ? "À surveiller" : "Couper";
}
/** Le nom suit la convention du générateur : APP_format_hook_langue_version (ex. ARTURA_homescreen_h5_fr_v1). */
const fromName = (nom: string) => {
  const p = nom.split("_");
  const langue = p.find((x, i) => i >= 2 && /^[a-z]{2}$/.test(x)) ?? null;
  return { format: p.length >= 3 ? p[1].toLowerCase() : null, langue };
};
/** Début du suivi Meta (même date que HISTORY_START côté serveur). */
const DEBUT_SUIVI = "2026-09-01";
const chip = (on: boolean) => cn("h-7 shrink-0 rounded-md border px-2 text-[12px] font-medium transition-colors duration-100", on ? "border-foreground bg-foreground text-background" : "border-line text-muted-foreground hover:text-foreground");

/** Une image qui laisse place à un cadre vide si le lien a expiré (miniatures Meta). */
function Vignette({ src, className }: { src: string | undefined; className: string }) {
  const [ko, setKo] = useState(false);
  // eslint-disable-next-line @next/next/no-img-element -- miniature Meta ou aperçu signé
  if (src && !ko) return <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setKo(true)} className={className} />;
  return <div className={cn(className, "grid place-items-center text-faint")}><ImageOff className="size-4" aria-hidden /></div>;
}

function Spark({ data }: { data: number[] }) {
  const max = Math.max(...data, 0);
  if (!max) return <div className="h-6" />;
  const w = 100 / data.length;
  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="h-6 w-full" aria-hidden>
      {data.map((v, i) => <rect key={i} x={i * w + w * 0.15} width={w * 0.7} y={24 - (v / max) * 22} height={(v / max) * 22} rx={0.6} className="fill-foreground/25" />)}
    </svg>
  );
}

/** `origines` : seulement les créas nées de ces façons de créer (pages Créer). */
export function CreasLibrary({ slug, days, importees, origines }: { slug: string; days: number; importees?: ReactNode; origines?: string[] }) {
  const ads = useRows(adsAdsStore);
  const daily = useRows(adsDailyStore);
  const gens = useRows(genCreasStore);
  const cible = Number(useRows(adsAccountsStore).find((a) => a.app_slug === slug)?.roas_cible ?? 1.3);
  const runs = useRows(syncRunsStore).filter((r) => r.source === "meta").sort((a, b) => b.started_at.localeCompare(a.started_at));
  const last = runs[0];

  const [vue, setVue] = useState<"grille" | "lignes">(() => (typeof window !== "undefined" && localStorage.getItem("os-creas-vue") === "lignes" ? "lignes" : "grille"));
  const [now] = useState(() => Date.now());
  const choisir = (v: "grille" | "lignes") => { setVue(v); localStorage.setItem("os-creas-vue", v); };
  const [mode, setMode] = useState<"toutes" | "importees">("toutes");
  const [q, setQ] = useState("");
  // L'étape choisie (lien « Voir dans Créas » : ?etape=…) ; sans choix, on ouvre sur À valider s'il y en a.
  const params = useSearchParams();
  const [grpChoisi, setGrp] = useState<string | null>(() => params.get("etape"));
  const etapeUrl = params.get("etape");
  const [etapeVue, setEtapeVue] = useState(etapeUrl);
  if (etapeUrl !== etapeVue) { setEtapeVue(etapeUrl); if (etapeUrl !== null) setGrp(etapeUrl); }
  const [verd, setVerd] = useState("");
  const [orig, setOrig] = useState("");
  const [traduire, setTraduire] = useState<GenCrea | null>(null);
  const [camp, setCamp] = useState("");
  const [fmt, setFmt] = useState("");
  // La langue choisie est retenue par app (on revient souvent sur la même).
  const [lang, setLangBrut] = useState(() => (typeof window !== "undefined" ? localStorage.getItem(`os-creas-langue-${slug}`) ?? "" : ""));
  const setLang = (l: string) => { setLangBrut(l); try { localStorage.setItem(`os-creas-langue-${slug}`, l); } catch {} };
  const [depense, setDepense] = useState(false);
  const [tri, setTri] = useState<{ k: string; desc: boolean }>({ k: "spend", desc: true });
  const [nb, setNb] = useState(60);
  const fin = useRef<HTMLDivElement>(null);

  // « En direct » : une synchro Meta (lecture seule) à l'ouverture si la dernière a plus de 30 min,
  // et dès qu'on demande une période plus ancienne que les chiffres déjà là (on va les chercher chez Meta).
  const [syncing, setSyncing] = useState(false);
  const demandes = useRef(new Set<string>());
  const chercher = useRef((since?: string) => {
    const k = since ?? "recent";
    if (demandes.current.has(k)) return;
    demandes.current.add(k);
    void Promise.resolve().then(() => { setSyncing(true); return fetch(`/api/sync?source=meta${since ? `&since=${since}` : ""}`, { method: "POST" }); }).then((r) => r.json()).catch(() => null)
      .then(() => Promise.all([adsDailyStore.load(), adsAdsStore.load(), syncRunsStore.load()])).finally(() => setSyncing(false));
  });
  const debut = new Date(now - (days - 1) * 864e5).toISOString().slice(0, 10);
  const plusAncien = useMemo(() => daily.reduce((m, r) => (r.app_slug === slug && r.date < m ? r.date : m), "9999"), [daily, slug]);
  useEffect(() => {
    if (!runs.length) return;
    if (daily.length && debut < plusAncien && plusAncien > DEBUT_SUIVI) { chercher.current(debut < DEBUT_SUIVI ? DEBUT_SUIVI : debut); return; }
    const age = Date.now() - new Date(last.finished_at ?? last.started_at).getTime();
    if (age >= 30 * 6e4) chercher.current();
  }, [runs.length, last, debut, plusAncien, daily.length]);

  const items = useMemo(() => {
    const start = new Date(now - (days - 1) * 864e5).toISOString().slice(0, 10);
    const dates = Array.from({ length: days }, (_, i) => new Date(now - (days - 1 - i) * 864e5).toISOString().slice(0, 10));
    const idx = new Map(dates.map((d, i) => [d, i]));
    const sums = new Map<string, { s: Sum; jours: number[] }>();
    for (const r of daily) {
      if (r.app_slug !== slug || r.date < start) continue;
      const x = sums.get(r.ad_id) ?? { s: zero(), jours: Array(days).fill(0) };
      x.s.spend += Number(r.spend); x.s.impressions += r.impressions; x.s.clicks += r.clicks; x.s.installs += r.installs; x.s.essais += r.essais; x.s.achats += r.achats; x.s.revenus += Number(r.revenus);
      const j = idx.get(r.date); if (j != null) x.jours[j] += Number(r.spend);
      sums.set(r.ad_id, x);
    }
    const mesGens = gens.filter((g) => g.app_slug === slug);
    const genParNom = new Map(mesGens.map((g) => [g.nom, g]));
    const out: Item[] = [];
    const lancees = new Set<string>();
    for (const ad of ads) {
      if (ad.app_slug !== slug) continue;
      const gen = genParNom.get(ad.nom) ?? null;
      if (gen) lancees.add(gen.nom);
      const x = sums.get(ad.id) ?? { s: zero(), jours: Array(days).fill(0) };
      const n = fromName(ad.nom);
      const statut = ad.statut ?? "PAUSED";
      out.push({ key: ad.id, nom: ad.nom, ad, gen, s: x.s, jours: x.jours, statut, campagne: ad.campagne, format: gen?.format_id ?? n.format, langue: gen?.langue ?? n.langue, verdict: verdict(x.s, cible, true) });
    }
    for (const g of mesGens) {
      if (lancees.has(g.nom)) continue;
      out.push({ key: `gen:${g.id}`, nom: g.nom, ad: null, gen: g, s: zero(), jours: Array(days).fill(0), statut: GEN_STATUT[g.statut] ?? "A_VALIDER", campagne: null, format: g.format_id, langue: g.langue, verdict: "–" });
    }
    return out;
  }, [ads, daily, gens, slug, days, cible, now]);

  const options = useMemo(() => ({
    campagnes: [...new Set(items.map((i) => i.campagne).filter((x): x is string => Boolean(x)))].sort(),
    formats: [...new Set(items.map((i) => i.format).filter((x): x is string => Boolean(x)))].sort(),
    langues: [...new Set(items.map((i) => i.langue).filter((x): x is string => Boolean(x)))].sort(),
  }), [items]);

  const base = useMemo(() => (origines ? items.filter((i) => origines.includes(i.gen?.origine ?? "format")) : items), [items, origines]);
  const grp = grpChoisi ?? (base.some((i) => etape(i) === "non_validee") ? "non_validee" : "");
  const shown = useMemo(() => {
    const mots = q.trim().toLowerCase();
    const list = items.filter((i) => (!grp || etape(i) === grp) && (!orig || (i.gen?.origine ?? (i.gen ? "format" : "")) === orig) && (!origines || origines.includes(i.gen?.origine ?? "format")) && (!verd || i.verdict === verd) && (!camp || i.campagne === camp) && (!fmt || i.format === fmt) && (!lang || i.langue === lang) && (!depense || i.s.spend > 0)
      && (!mots || `${i.nom} ${i.campagne ?? ""} ${i.ad?.titre ?? ""} ${i.ad?.texte ?? ""} ${i.gen?.hook_texte ?? ""}`.toLowerCase().includes(mots)));
    const m = M[tri.k];
    return [...list].sort((a, b) => {
      const va = m.v(a), vb = m.v(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return tri.desc ? vb - va : va - vb;
    });
  }, [items, q, grp, verd, orig, origines, camp, fmt, lang, depense, tri]);

  const filtres = [grp, verd, orig, camp, fmt, lang, q.trim(), depense ? "d" : ""].filter(Boolean).length;
  // Un filtre ou une recherche qui ne trouve rien : on va chercher chez Meta tout depuis le début du suivi.
  const vide = shown.length === 0 && filtres > 0;
  useEffect(() => { if (vide) chercher.current(DEBUT_SUIVI); }, [vide]);
  // Les suivantes se chargent toutes seules en arrivant en bas.
  useEffect(() => {
    const el = fin.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) setNb((n) => n + 60); }, { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  }, [nb, shown.length, vue]);
  const tot = useMemo(() => shown.reduce((t, i) => { for (const k of Object.keys(t) as (keyof Sum)[]) t[k] += i.s[k]; return t; }, zero()), [shown]);
  const visible = shown.slice(0, nb);
  const urls = useSigned(visible.map((i) => i.gen?.apercu ?? null).concat(visible.map((i) => i.gen?.fichier ?? null)));
  // Notre copie d'abord (elle n'expire pas), la miniature Meta sinon.
  const posterOf = (i: Item) => (i.gen?.apercu ? urls[i.gen.apercu] : undefined) ?? i.ad?.miniature ?? undefined;
  const trier = (k: string) => setTri((t) => (t.k === k ? { k, desc: !t.desc } : { k, desc: true }));

  if (mode === "importees") {
    return (
      <>
        <div className="flex gap-1"><button type="button" className={chip(false)} onClick={() => setMode("toutes")}>← Toutes les créas</button></div>
        {importees}
      </>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, campagne, accroche" aria-label="Recherche" className={cn(field, "h-9 w-full pl-8")} />
        </label>
        <select value={tri.k} onChange={(e) => setTri({ k: e.target.value, desc: true })} aria-label="Trier par" className={cn(field, "h-9")}>
          {METRICS.map((m) => <option key={m.k} value={m.k}>Tri : {m.label}</option>)}
        </select>
        <button type="button" onClick={() => setTri((t) => ({ ...t, desc: !t.desc }))} className={cn(field, "inline-flex h-9 items-center px-2.5")} aria-label={tri.desc ? "Décroissant" : "Croissant"}>
          {tri.desc ? <ArrowDown className="size-3.5" /> : <ArrowUp className="size-3.5" />}
        </button>
        <div className="flex gap-0.5 rounded-lg border border-line p-0.5" role="group" aria-label="Affichage">
          <button type="button" aria-pressed={vue === "grille"} onClick={() => choisir("grille")} className={cn("grid h-7 w-8 place-items-center rounded-md transition-colors duration-100", vue === "grille" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")} aria-label="Vue en grille"><LayoutGrid className="size-3.5" /></button>
          <button type="button" aria-pressed={vue === "lignes"} onClick={() => choisir("lignes")} className={cn("grid h-7 w-8 place-items-center rounded-md transition-colors duration-100", vue === "lignes" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")} aria-label="Vue en lignes"><Rows3 className="size-3.5" /></button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {ETAPES.map(([k, label]) => { const n = base.filter((i) => (!k || etape(i) === k) && (!lang || i.langue === lang)).length; return !k || n > 0 || grp === k ? <button key={k || "tous"} type="button" className={chip(grp === k)} onClick={() => setGrp(k)}>{label} <span className="font-mono opacity-70">{n}</span></button> : null; })}
        <span className="mx-1 h-4 w-px bg-line" aria-hidden />
        {!origines && (
          <select value={orig} onChange={(e) => setOrig(e.target.value)} aria-label="Façon de créer" className={cn(field, "h-7 text-[12px]")}>
            <option value="">Toutes façons</option>
            {Object.entries(ORIGINE_NOM).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        )}
        {(items.some((i) => i.ad) || verd) && (
          <select value={verd} onChange={(e) => setVerd(e.target.value)} aria-label="Verdict" className={cn(field, "h-7 text-[12px]")}>
            <option value="">Tous verdicts</option>
            {["Doubler", "Garder", "À surveiller", "Couper", "Trop tôt"].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        )}
        {options.campagnes.length > 0 && (
          <select value={camp} onChange={(e) => setCamp(e.target.value)} aria-label="Campagne" className={cn(field, "h-7 max-w-[220px] text-[12px]")}>
            <option value="">Toutes campagnes</option>
            {options.campagnes.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        {options.formats.length > 0 && (
          <select value={fmt} onChange={(e) => setFmt(e.target.value)} aria-label="Format" className={cn(field, "h-7 text-[12px]")}>
            <option value="">Tous formats</option>
            {options.formats.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        )}
        {(items.some((i) => i.s.spend > 0) || depense) && <button type="button" className={chip(depense)} onClick={() => setDepense((v) => !v)}>Avec dépense</button>}
        {filtres > 0 && <button type="button" className="text-[12px] text-muted-foreground underline-offset-2 hover:underline" onClick={() => { setGrp(""); setVerd(""); setOrig(""); setCamp(""); setFmt(""); setLang(""); setQ(""); setDepense(false); }}>Effacer</button>}
        {importees && <button type="button" className="ml-auto text-[12px] text-muted-foreground underline-offset-2 hover:underline" onClick={() => setMode("importees")}>Créas importées</button>}
      </div>

      {(options.langues.length > 1 || lang) && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Langue">
          <button type="button" className={chip(!lang)} onClick={() => setLang("")}>Toutes langues</button>
          {options.langues.map((l) => <button key={l} type="button" className={chip(lang === l)} onClick={() => setLang(lang === l ? "" : l)}><span className="font-mono font-semibold">{l.toUpperCase()}</span> <span className="font-mono opacity-70">{base.filter((i) => i.langue === l && (!grp || etape(i) === grp)).length}</span></button>)}
        </div>
      )}

      <p className="text-[12px] text-muted-foreground">
        <span className="num">{shown.length}</span> créas · <span className="num">{eur(tot.spend)}</span> dépensés · CTR <span className="num">{pctTxt(per(tot.clicks, tot.impressions))}</span> · <span className="num">{int(tot.installs)}</span> installs · ROAS <span className="num">{roasTxt(per(tot.revenus, tot.spend))}</span>
        <span className="text-faint"> · {syncing ? "Je cherche chez Meta…" : last ? `Meta ${since(last.finished_at ?? last.started_at)}` : "Meta jamais synchronisé"}</span>
      </p>

      {!shown.length && <p className="text-[13px] text-muted-foreground">Aucune créa.</p>}

      {grp === "non_validee" ? (
        <CartesCreas creas={shown.map((i) => i.gen).filter((g): g is GenCrea => Boolean(g)).sort((a, b) => b.created_at.localeCompare(a.created_at))} />
      ) : vue === "grille" ? (
        <div className="grid grid-cols-2 items-start gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {visible.map((i) => {
            const st = STATUTS[i.statut] ?? [i.statut, "bg-muted text-muted-foreground"];
            const video = i.gen?.fichier ? urls[i.gen.fichier] : undefined;
            const poster = posterOf(i);
            return (
              <article key={i.key} className="flex flex-col overflow-hidden rounded-xl border border-line bg-card">
                <div className="relative">
                  {video ? <video src={video} poster={poster} controls preload="none" className="aspect-[4/5] w-full bg-muted object-contain" />
                    : <Vignette src={poster} className="aspect-[4/5] w-full bg-muted object-cover" />}
                  <span className={cn("absolute top-1.5 left-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold", st[1])}>{st[0]}</span>
                  {i.langue && <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/60 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-white">{i.langue.toUpperCase()}</span>}
                  {i.verdict !== "–" && <span className={cn("absolute top-1.5 right-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold", VERDICTS[i.verdict])}>{i.verdict}</span>}
                </div>
                <div className="flex flex-1 flex-col gap-1.5 p-2.5">
                  <p className="truncate font-mono text-[11.5px] font-semibold" title={i.nom}>{i.nom}</p>
                  {i.campagne && <p className="truncate text-[11px] text-faint" title={i.campagne}>{i.campagne}</p>}
                  {i.ad ? (
                    <>
                      <dl className="grid grid-cols-3 gap-x-2 gap-y-1">
                        {[M.spend, M.ctr, M.roas, M.installs, M.cpi, M.revenus].map((m) => (
                          <div key={m.k} className="min-w-0"><dt className="text-[10.5px] text-faint">{m.label}</dt><dd className="num truncate text-[12px] font-semibold">{m.fmt(m.v(i))}</dd></div>
                        ))}
                      </dl>
                      <Spark data={i.jours} />
                    </>
                  ) : <p className="text-[11.5px] text-muted-foreground">{i.statut === "PAS_LANCEE" ? "Validée, pas encore chez Meta." : "Dans le générateur, pas chez Meta."}</p>}
                  {i.gen && i.gen.fichier && i.gen.statut !== "jetee" && (traduire?.id === i.gen.id
                    ? <Traduire crea={i.gen} onClose={() => setTraduire(null)} />
                    : <button type="button" onClick={() => setTraduire(i.gen)} className="inline-flex h-7 items-center gap-1 self-start rounded-md border border-line px-2 text-[11.5px] font-medium text-muted-foreground hover:text-foreground"><Languages className="size-3" aria-hidden /> Traduire</button>)}
                  {i.gen?.origine && <p className="text-[10.5px] text-faint">{(i.gen.props as { meme_style?: object } | null)?.meme_style ? "Même style" : ORIGINE_NOM[i.gen.origine]}</p>}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="glass overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[1280px] text-[12.5px]">
            <thead>
              <tr className="text-left text-[11.5px] text-muted-foreground">
                <th className="py-2 pl-3 font-medium">Créa</th>
                <th className="font-medium">Statut</th>
                <th className="font-medium">Verdict</th>
                {METRICS.map((m) => (
                  <th key={m.k} className="px-2 text-right font-medium">
                    <button type="button" onClick={() => trier(m.k)} className={cn("inline-flex items-center gap-0.5 hover:text-foreground", tri.k === m.k && "text-foreground")}>
                      {m.label}{tri.k === m.k && (tri.desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
                    </button>
                  </th>
                ))}
                <th className="w-28 pr-3 font-medium whitespace-nowrap">{days} jours</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((i) => {
                const st = STATUTS[i.statut] ?? [i.statut, "bg-muted text-muted-foreground"];
                const thumb = posterOf(i);
                return (
                  <tr key={i.key} className="border-t border-line hover:bg-accent/40">
                    <td className="py-1.5 pl-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <Vignette src={thumb} className="size-9 shrink-0 rounded-md bg-muted object-cover" />
                        <div className="min-w-0"><p className="max-w-[260px] truncate font-mono text-[11.5px] font-semibold" title={i.nom}>{i.nom}</p>{i.campagne && <p className="max-w-[260px] truncate text-[11px] text-faint">{i.campagne}</p>}</div>
                      </div>
                    </td>
                    <td><span className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap", st[1])}>{st[0]}</span></td>
                    <td>{i.verdict !== "–" && <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap", VERDICTS[i.verdict])}>{i.verdict}</span>}</td>
                    {METRICS.map((m) => <td key={m.k} className="num px-2 text-right whitespace-nowrap">{i.ad ? m.fmt(m.v(i)) : "–"}</td>)}
                    <td className="w-28 pr-3"><Spark data={i.jours} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {shown.length > nb && <div ref={fin} className="h-10" aria-hidden />}
    </>
  );
}
