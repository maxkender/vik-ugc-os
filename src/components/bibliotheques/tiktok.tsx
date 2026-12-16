"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Bookmark, ExternalLink, Repeat, Search } from "lucide-react";
import { toast } from "sonner";
import { btn, btnMain, field } from "@/components/dev/ui";
import { adsVeilleStore } from "@/lib/data";
import { int } from "@/lib/format";
import { useRows } from "@/lib/store";
import { cn } from "@/lib/utils";

type TikAd = {
  id: string; annonceur: string; titre: string; video: string | null; cover: string | null; duree: number | null;
  ctr: number | null; cvr: number | null; likes: number | null; commentaires: number | null; partages: number | null; impressions: number | null;
  secteur: string | null; objectif: string | null; pays: string; lien: string | null;
};
type Campagne = { advertiser: string; id: string; nom: string; depense: number; impressions: number; clics: number; conversions: number };

const PAYS: Record<string, string> = { US: "États-Unis", GB: "Royaume-Uni", FR: "France", DE: "Allemagne", ES: "Espagne", IT: "Italie", NL: "Pays-Bas", SE: "Suède", PL: "Pologne", CA: "Canada", AU: "Australie", BR: "Brésil", MX: "Mexique", JP: "Japon", KR: "Corée" };
const TRI = { for_you: "Pour toi", impression: "Impressions", ctr: "CTR", cvr: "Conversion", like: "Likes", play_6s_rate: "Vues 6 s" } as const;
const PERIODES = { "7": "7 jours", "30": "30 jours", "180": "6 mois" } as const;
const chip = (on: boolean) => cn("h-7 shrink-0 rounded-md border px-2 text-[12px] font-medium transition-colors duration-100", on ? "border-foreground bg-foreground text-background" : "border-line text-muted-foreground hover:text-foreground");
const post = (body: object) => fetch("/api/bibliotheques", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => ({ error: "réseau" }));
const pct = (v: number | null) => (v == null ? null : `${(v > 1 ? v : v * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`);

/** TikTok : les Top Ads du Creative Center (Apify) et, si branchés, les comptes TikTok Ads de Vik Studios. Lecture seule. */
export function TiktokLibrary({ slug }: { slug: string }) {
  const saved = useRows(adsVeilleStore).filter((s) => s.source === "tiktok");
  const savedIds = new Set(saved.map((s) => s.id));
  const [q, setQ] = useState("");
  const [pays, setPays] = useState("US");
  const [periode, setPeriode] = useState<keyof typeof PERIODES>("30");
  const [tri, setTri] = useState<keyof typeof TRI>("for_you");
  const [ads, setAds] = useState<TikAd[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [etat, setEtat] = useState<{ apify: boolean; tiktok_ads: boolean } | null>(null);
  const [vue, setVue] = useState<"top" | "comptes">("top");

  useEffect(() => {
    let alive = true;
    void fetch("/api/bibliotheques").then((r) => r.json()).then((s) => alive && setEtat(s)).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  async function run(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    const res = (await post({ action: "tiktok", terms: q, pays, periode, tri })) as { ads?: TikAd[]; error?: string };
    setBusy(false);
    if (res.error) return void toast.error(res.error);
    setAds(res.ads ?? []);
  }

  async function keep(a: TikAd, statut: "a_recreer" | "inspiration") {
    setSaving(a.id);
    const res = (await post({ action: "garder", ad: a, statut, app: slug || null })) as { error?: string };
    setSaving(null);
    if (res.error) return void toast.error(res.error);
    void adsVeilleStore.load();
    toast(statut === "a_recreer" ? "À recréer" : "Idée gardée");
  }

  return (
    <>
      <div className="flex gap-1">
        <button type="button" className={cn(chip(vue === "top"), "inline-flex items-center gap-1")} onClick={() => setVue("top")}><Search className="size-3" aria-hidden /> Top Ads</button>
        <button type="button" className={chip(vue === "comptes")} onClick={() => setVue("comptes")}>Nos comptes TikTok Ads</button>
        <span className="ml-auto self-center text-[12px] text-muted-foreground">Gardées dans la bibliothèque <span className="font-mono">{saved.length}</span></span>
      </div>

      {vue === "comptes" ? <Comptes pret={etat?.tiktok_ads ?? null} /> : (
        <>
          {etat && !etat.apify && <p className="rounded-xl border border-dashed border-line-strong px-4 py-2.5 text-[12.5px] text-muted-foreground">Il manque <code className="num">APIFY_TOKEN</code> dans Vercel.</p>}
          <form onSubmit={run} className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mot-clé (vide : tout le top)" aria-label="Mot-clé" className={cn(field, "h-9 w-full pl-8")} />
            </label>
            <select value={pays} onChange={(e) => setPays(e.target.value)} aria-label="Pays" className={cn(field, "h-9")}>
              {Object.entries(PAYS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select value={periode} onChange={(e) => setPeriode(e.target.value as keyof typeof PERIODES)} aria-label="Période" className={cn(field, "h-9")}>
              {Object.entries(PERIODES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select value={tri} onChange={(e) => setTri(e.target.value as keyof typeof TRI)} aria-label="Tri" className={cn(field, "h-9")}>
              {Object.entries(TRI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button type="submit" disabled={busy} className={btnMain}>{busy ? "Recherche…" : "Chercher"}</button>
          </form>
          {busy && <p className="text-[13px] text-muted-foreground">Lecture du Creative Center, une minute environ…</p>}
          {ads && !ads.length && !busy && <p className="text-[13px] text-muted-foreground">Aucune pub.</p>}
          <div className="grid grid-cols-2 items-start gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
            {(ads ?? []).map((a) => {
              const done = savedIds.has(`tt_${a.id.replace(/[^\w-]/g, "").slice(0, 60)}`);
              return (
                <article key={a.id} className="flex flex-col overflow-hidden rounded-xl border border-line bg-card">
                  {a.video ? <video src={a.video} poster={a.cover ?? undefined} controls preload="none" className="aspect-[9/16] w-full bg-muted object-contain" />
                    // eslint-disable-next-line @next/next/no-img-element -- visuel TikTok externe
                    : a.cover ? <img src={a.cover} alt="" loading="lazy" referrerPolicy="no-referrer" className="aspect-[9/16] w-full bg-muted object-contain" />
                    : <div className="aspect-[9/16] w-full bg-muted" />}
                  <div className="flex flex-1 flex-col gap-1 p-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {a.ctr != null && <span className="rounded-md bg-good-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold text-good">CTR {pct(a.ctr)}</span>}
                      {a.likes != null && <span className="font-mono text-[11px] text-muted-foreground">{int(a.likes)} likes</span>}
                      {a.duree != null && <span className="font-mono text-[11px] text-faint">{Math.round(a.duree)} s</span>}
                      {a.lien && <a href={a.lien} target="_blank" rel="noreferrer" className="ml-auto text-muted-foreground hover:text-foreground" aria-label="Voir sur TikTok"><ExternalLink className="size-3.5" /></a>}
                    </div>
                    <p className="truncate text-[12.5px] font-semibold">{a.annonceur}</p>
                    {a.titre && <p className="line-clamp-2 text-[12px] text-muted-foreground">{a.titre}</p>}
                    {(a.secteur || a.objectif) && <p className="truncate text-[11px] text-faint">{[a.secteur, a.objectif].filter(Boolean).join(" · ")}</p>}
                    <div className="mt-auto flex gap-1.5 pt-1.5">
                      {done ? <span className="text-[12px] text-muted-foreground">Gardée</span> : (
                        <>
                          <button type="button" disabled={saving === a.id} onClick={() => void keep(a, "a_recreer")} className={cn(btn, "h-7 flex-1 px-1.5 text-[11.5px]")}><Repeat className="size-3" aria-hidden /> À recréer</button>
                          <button type="button" disabled={saving === a.id} onClick={() => void keep(a, "inspiration")} className={cn(btn, "h-7 flex-1 px-1.5 text-[11.5px]")}><Bookmark className="size-3" aria-hidden /> Idée</button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

function Comptes({ pret }: { pret: boolean | null }) {
  const [rows, setRows] = useState<Campagne[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!pret) return;
    let alive = true;
    void post({ action: "campagnes" }).then((r: { campagnes?: Campagne[]; error?: string }) => { if (!alive) return; if (r.error) setErr(r.error); else setRows(r.campagnes ?? []); });
    return () => { alive = false; };
  }, [pret]);
  const tot = useMemo(() => (rows ?? []).reduce((s, r) => ({ depense: s.depense + r.depense, impressions: s.impressions + r.impressions, clics: s.clics + r.clics }), { depense: 0, impressions: 0, clics: 0 }), [rows]);
  if (pret === false) return (
    <div className="glass rounded-2xl p-5 text-[13px]">
      <p className="font-semibold">Brancher TikTok Ads (lecture seule)</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
        <li>business-api.tiktok.com → My Apps → l&apos;app de Vik Studios → autoriser le compte « Vik Studios_adv » en lecture (Reporting).</li>
        <li>Vercel → vik-ugc-os → Settings → Environment Variables → <code className="num">TIKTOK_ACCESS_TOKEN</code> = le jeton → redéploie.</li>
      </ol>
    </div>
  );
  if (err) return <p className="text-[13px] text-bad">{err}</p>;
  if (!rows) return <p className="text-[13px] text-muted-foreground">Chargement…</p>;
  return (
    <div className="glass overflow-x-auto rounded-2xl p-4">
      <p className="mb-3 text-[13px] text-muted-foreground">7 derniers jours · <span className="num">{tot.depense.toLocaleString("fr-FR", { maximumFractionDigits: 0 })}</span> dépensés · <span className="num">{int(tot.impressions)}</span> impressions · <span className="num">{int(tot.clics)}</span> clics</p>
      {!rows.length ? <p className="text-[13px] text-muted-foreground">Aucune campagne sur la période.</p> : (
        <table className="w-full text-[13px]">
          <thead><tr className="text-left text-[12px] text-muted-foreground"><th className="py-1.5 font-medium">Campagne</th><th className="text-right font-medium">Dépensé</th><th className="text-right font-medium">Impressions</th><th className="text-right font-medium">Clics</th><th className="text-right font-medium">Conversions</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className="border-t border-line"><td className="py-1.5">{r.nom}</td><td className="num text-right">{r.depense.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}</td><td className="num text-right">{int(r.impressions)}</td><td className="num text-right">{int(r.clics)}</td><td className="num text-right">{int(r.conversions)}</td></tr>
          ))}</tbody>
        </table>
      )}
    </div>
  );
}
