"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, RotateCcw, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { lancerEnFond } from "@/components/app/en-fond";
import { btn, btnMain, field } from "@/components/dev/ui";
import { adsVeilleStore, appsStore, genCreasStore } from "@/lib/data";
import { LANGUES } from "@/lib/pubs/lang";
import { useRows } from "@/lib/store";
import type { AdsVeille } from "@/lib/types";
import { cn } from "@/lib/utils";
import { dollars } from "@/lib/gen/style-prix";

type Etat = { enCours: "coupes" | "analyse" | "tournage" | null; erreur: string | null; idee: string | null; ambiance: string | null; secondes: number | null; plans: { role: string; duree: number }[]; scenes: { id: string; url: string }[] };
const ETAPES: [NonNullable<Etat["enCours"]>, string][] = [["coupes", "Coupes de la pub"], ["analyse", "Style et textes"], ["tournage", "Tournage de la scène"]];

const post = (body: object) => fetch("/api/pubs/gen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => ({ error: "Réseau" })) as Promise<Etat & { error?: string; job?: string }>;

/**
 * Refaire une pub dans le même style : l'IA tourne une scène neuve pour le début (payant), on la regarde,
 * puis les images, notre démo, les textes et la musique suivent. Rien de la pub d'origine n'est repris.
 */
export function MemeStyle({ ad, slug, onDone }: { ad: AdsVeille; slug: string; onDone: () => void }) {
  const apps = useRows(appsStore).filter((a) => a.active).sort((a, b) => a.sort_order - b.sort_order);
  const [app, setApp] = useState(slug || apps[0]?.slug || "");
  const [langue, setLangue] = useState("fr");
  const [consigne, setConsigne] = useState("");
  const [etat, setEtat] = useState<Etat | null>(null);
  const [scene, setScene] = useState<string | null>(null);
  const [busy, setBusy] = useState<"scene" | "pub" | null>(null);
  const [tour, setTour] = useState(0);
  const cible = `${ad.id}|${app}|${langue}`;
  const vue = useRef("");

  // Où en est la scène : tout de suite, puis toutes les 6 s tant qu'elle se prépare (jamais deux demandes à la fois).
  useEffect(() => {
    if (!app) return;
    let stop = false;
    const t = setTimeout(async () => {
      const r = await post({ action: "style_etat", veille: ad.id, app, langue });
      if (stop) return;
      if (r.error) { if (vue.current !== cible) toast.error(r.error); } else { vue.current = cible; setEtat(r); }
      if (r.error ? vue.current === cible : r.enCours) setTour((n) => n + 1);
    }, tour ? 6000 : 0);
    return () => { stop = true; clearTimeout(t); };
  }, [ad.id, app, langue, tour, cible]);

  const changer = (f: () => void) => { f(); setEtat(null); setScene(null); setTour(0); };
  const scenes = etat?.scenes ?? [];
  const choisie = scenes.find((s) => s.id === scene) ?? scenes[0];
  const prix = dollars(etat?.secondes ?? 8);

  async function tourner() {
    if (busy || !app) return;
    setBusy("scene");
    const r = await post({ action: "style_scene", veille: ad.id, app, langue, texte: consigne });
    setBusy(null);
    if (r.error) return void toast.error(r.error);
    setConsigne("");
    setScene(null);
    setEtat(r);
    setTour((n) => n + 1);
  }
  async function monter() {
    if (busy || !choisie) return;
    setBusy("pub");
    const r = await post({ action: "recreer_style", veille: ad.id, app, langue, scene: choisie.id, fond: true });
    setBusy(null);
    if (r.error) return void toast.error(r.error);
    lancerEnFond();
    toast("Lancé en fond · tu peux changer de page, suivi en bas à droite");
    void genCreasStore.load(); void adsVeilleStore.load();
    onDone();
  }

  const rang = ETAPES.findIndex(([k]) => k === etat?.enCours);
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line bg-background/60 p-2">
      <div className="grid grid-cols-2 gap-1.5">
        <select value={app} onChange={(e) => changer(() => setApp(e.target.value))} aria-label="App" disabled={Boolean(busy)} className={cn(field, "h-7 text-[12px]")}>
          {apps.map((a) => <option key={a.slug} value={a.slug}>Pour {a.name}</option>)}
        </select>
        <select value={langue} onChange={(e) => changer(() => setLangue(e.target.value))} aria-label="Langue" disabled={Boolean(busy)} className={cn(field, "h-7 text-[12px]")}>
          {["fr", "en", "es", "de", "it", "pt", "nl"].map((l) => <option key={l} value={l}>En {(LANGUES[l] ?? l).toLowerCase()}</option>)}
        </select>
      </div>

      {!etat ? <div className="h-16 animate-pulse rounded-md bg-muted motion-reduce:animate-none" /> : etat.enCours ? (
        <ol className="flex flex-col gap-1 py-1 text-[12.5px]" aria-live="polite">
          {ETAPES.map(([k, nom], i) => (
            <li key={k} className={cn("flex items-center gap-2", i > rang && "text-faint")}>
              {i < rang ? <Check className="size-3.5 text-good" aria-hidden /> : i === rang ? <Loader2 className="size-3.5 animate-spin text-now motion-reduce:animate-none" aria-hidden /> : <span className="size-3.5" />}
              {nom}{i === rang && k === "tournage" && <span className="num text-[11px] text-muted-foreground">1 à 3 min</span>}
            </li>
          ))}
        </ol>
      ) : (
        <>
          {etat.erreur && <p className="rounded-md bg-muted px-2 py-1.5 text-[12px]">{etat.erreur}</p>}
          {choisie && (
            <>
              <video key={choisie.id} src={choisie.url} controls autoPlay muted loop playsInline aria-label="Scène du début" className="max-h-[38vh] w-full rounded-md bg-black object-contain" />
              {scenes.length > 1 && (
                <div className="flex gap-1 overflow-x-auto">
                  {scenes.map((s, i) => (
                    <button key={s.id} type="button" onClick={() => setScene(s.id)} aria-label={`Scène ${scenes.length - i}`} aria-pressed={s.id === choisie.id} className={cn("h-12 w-16 shrink-0 overflow-hidden rounded-md border-2 transition-colors duration-100", s.id === choisie.id ? "border-now" : "border-transparent hover:border-line")}>
                      <video src={`${s.url}#t=0.5`} muted playsInline preload="metadata" className="size-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
              {etat.idee && choisie.id === scenes[0].id && <p className="text-[12px] text-muted-foreground">{etat.idee}</p>}
              <button type="button" disabled={Boolean(busy)} onClick={() => void monter()} className={cn(btnMain, "h-8 px-2 text-[12.5px]")}>{busy === "pub" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />} Garder et faire la pub</button>
            </>
          )}
          <textarea value={consigne} onChange={(e) => setConsigne(e.target.value)} rows={2} placeholder={choisie ? "Ce qui doit changer dans la scène" : "Idée pour la scène du début (facultatif) : un sphinx dans l'espace, une statue qui se réveille…"} aria-label="Scène du début" className={cn(field, "h-auto py-1 text-[12px]")} />
          <button type="button" disabled={Boolean(busy) || !app} onClick={() => void tourner()} className={cn(choisie ? btn : btnMain, "h-8 px-2 text-[12.5px]")}>
            {busy === "scene" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : choisie ? <RotateCcw className="size-3.5" aria-hidden /> : <Wand2 className="size-3.5" aria-hidden />}
            {choisie ? "Refaire la scène" : "Tourner la scène du début"} <span className="num opacity-70">{etat.secondes ? prix : `${prix} max`}</span>
          </button>
        </>
      )}
    </div>
  );
}
