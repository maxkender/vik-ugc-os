"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Pause, Play } from "lucide-react";
import { useSigned } from "@/components/pubs/signed";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { AdsAsset } from "@/lib/types";
import { cn } from "@/lib/utils";

const chip = (on: boolean) => cn("h-7 shrink-0 rounded-md border px-2 text-[12px] font-medium transition-colors duration-100", on ? "border-foreground bg-foreground text-background" : "border-line text-muted-foreground hover:text-foreground");
const lab = "flex flex-col gap-1 text-[11px] font-medium text-muted-foreground";

export const EMOTIONS: [string, string][] = [["amazed", "Émerveillement"], ["shocked", "Choc"], ["excited", "Excitation"], ["sad-wtf", "Triste / WTF"], ["happy", "Joie"], ["crying", "Larmes"]];
const PERSONNES: [string, string][] = [["femme", "Femme"], ["homme", "Homme"]];

export type ChoixReactionVal = { emotion: string; personne: string; clip: string };

/** Réactions UGC : l'émotion, la personne, et au besoin un clip précis (survol = lecture). */
export function ChoixReaction({ assets, slug, tag, value, onChange }: { assets: AdsAsset[]; slug: string; tag: string; value: ChoixReactionVal; onChange: (v: ChoixReactionVal) => void }) {
  const clips = useMemo(() => assets.filter((a) => (a.type === "video" || a.type === "image") && a.tags.includes(tag) && (!a.app_slug || a.app_slug === slug) && (a.meta as { statut?: string } | null)?.statut !== "proposee"), [assets, slug, tag]);
  const avec = (e: string, p: string) => clips.filter((a) => (!e || a.tags.includes(e)) && (!p || a.tags.includes(p)));
  const liste = avec(value.emotion, value.personne);
  const [nb, setNb] = useState(18);
  const urls = useSigned(liste.slice(0, nb).map((a) => a.fichier));
  if (!clips.length) return null;
  const emotions = EMOTIONS.filter(([t]) => clips.some((a) => a.tags.includes(t)));
  const set = (patch: Partial<ChoixReactionVal>) => onChange({ ...value, clip: "", ...patch });
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <div className={lab}>Réaction
          <div className="flex flex-wrap gap-1">
            <button type="button" className={chip(!value.emotion)} onClick={() => set({ emotion: "" })}>Toutes <span className="num opacity-60">{avec("", value.personne).length}</span></button>
            {emotions.map(([t, nom]) => <button key={t} type="button" className={chip(value.emotion === t)} onClick={() => set({ emotion: t })}>{nom} <span className="num opacity-60">{avec(t, value.personne).length}</span></button>)}
          </div>
        </div>
        <div className={lab}>Personne
          <div className="flex gap-1">
            <button type="button" className={chip(!value.personne)} onClick={() => set({ personne: "" })}>Toutes</button>
            {PERSONNES.map(([t, nom]) => <button key={t} type="button" className={chip(value.personne === t)} onClick={() => set({ personne: t })}>{nom} <span className="num opacity-60">{avec(value.emotion, t).length}</span></button>)}
          </div>
        </div>
      </div>
      <div className={lab}>
        <span>Clip <span className="font-normal text-faint">{value.clip ? "épinglé · un clic pour le retirer" : "au hasard parmi ceux-ci · un clic pour en épingler un"}</span></span>
        {liste.length ? (
          <div className="grid max-h-[260px] grid-cols-6 content-start gap-1.5 overflow-y-auto sm:grid-cols-9 xl:grid-cols-12">
            {liste.slice(0, nb).map((a) => {
              const u = urls[a.fichier];
              return (
                <button key={a.id} type="button" title={a.nom} aria-pressed={value.clip === a.id} onClick={() => onChange({ ...value, clip: value.clip === a.id ? "" : a.id })}
                  className={cn("overflow-hidden rounded-md border bg-muted transition-colors duration-100", value.clip === a.id ? "border-foreground ring-2 ring-foreground" : "border-line hover:border-foreground/40")}>
                  {u && a.type === "video" ? (
                    <video src={`${u}#t=0.5`} muted loop playsInline preload="metadata" onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => e.currentTarget.pause()} className="aspect-[9/16] w-full object-cover" />
                  ) : u ? (
                    // eslint-disable-next-line @next/next/no-img-element -- visuel privé, URL signée
                    <img src={u} alt="" loading="lazy" className="aspect-[9/16] w-full object-cover" />
                  ) : <span className="block aspect-[9/16] w-full" />}
                </button>
              );
            })}
            {liste.length > nb && <button type="button" onClick={() => setNb((x) => x + 18)} className="col-span-full h-7 rounded-md border border-line text-[12px] text-muted-foreground hover:text-foreground">Voir plus ({liste.length - nb})</button>}
          </div>
        ) : <p className="text-[12px] font-normal">Aucun clip avec ces critères.</p>}
      </div>
    </div>
  );
}

const EXCLUS = ["extrait-remplace", "muet", "japonais", "rejete", "a-valider"];

/** Musique : la catégorie, puis les morceaux, chacun à écouter (▶) et à choisir. */
export function ChoixMusique({ assets, cat, onCat, son, onSon }: { assets: AdsAsset[]; cat: string; onCat: (c: string) => void; son: string; onSon: (id: string) => void }) {
  const sons = useMemo(() => assets.filter((a) => a.type === "son" && !a.tags.some((t) => EXCLUS.includes(t))), [assets]);
  const cats = useMemo(() => [...new Set(sons.flatMap((a) => a.tags).filter((t) => !["musique", "musopen", "favori", "importé"].includes(t)))].sort(), [sons]);
  const liste = useMemo(() => sons.filter((a) => !cat || a.tags.includes(cat)).sort((a, b) => Number(b.tags.includes("favori")) - Number(a.tags.includes("favori")) || a.nom.localeCompare(b.nom)), [sons, cat]);
  const [joue, setJoue] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => audio.current?.pause(), []);
  async function ecouter(a: AdsAsset) {
    if (joue === a.id) { audio.current?.pause(); return setJoue(null); }
    audio.current?.pause();
    const { data } = await supabaseBrowser().storage.from("creas").createSignedUrl(a.fichier, 3600);
    if (!data?.signedUrl) return;
    const el = new Audio(data.signedUrl);
    el.onended = () => setJoue((j) => (j === a.id ? null : j));
    audio.current = el;
    setJoue(a.id);
    void el.play().catch(() => setJoue(null));
  }
  const choisi = sons.find((a) => a.id === son);
  return (
    <div className={lab}>
      <span>Musique <span className="font-normal text-faint">{choisi ? `« ${choisi.nom} » pour toutes les vidéos` : "au hasard dans la catégorie (favoris d'abord) · un clic sur un morceau pour l'imposer"}</span></span>
      <div className="flex gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none]">
        <button type="button" className={chip(!cat)} onClick={() => onCat("")}>Toutes</button>
        {cats.map((t) => <button key={t} type="button" className={chip(cat === t)} onClick={() => onCat(t)}>{t}</button>)}
      </div>
      <ul className="grid max-h-[180px] grid-cols-1 gap-0.5 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
        {liste.slice(0, 120).map((a) => (
          <li key={a.id} className={cn("flex items-center gap-1.5 rounded-md border px-1 transition-colors duration-100", son === a.id ? "border-foreground" : "border-transparent hover:bg-muted")}>
            <button type="button" aria-label={joue === a.id ? "Pause" : "Écouter"} onClick={() => void ecouter(a)} className={cn("grid size-6 shrink-0 place-items-center rounded-full", joue === a.id ? "bg-foreground text-background" : "bg-muted text-foreground hover:bg-accent")}>
              {joue === a.id ? <Pause className="size-3" aria-hidden /> : <Play className="size-3" aria-hidden />}
            </button>
            <button type="button" onClick={() => onSon(son === a.id ? "" : a.id)} className="min-w-0 flex-1 truncate py-1 text-left text-[12px] font-normal text-foreground" title={a.nom}>{a.nom}</button>
          </li>
        ))}
        {!liste.length && <li className="text-[12px] font-normal">Aucun morceau.</li>}
      </ul>
    </div>
  );
}

/** Consignes permanentes pour le monteur Claude : appliquées à chaque montage (ads_reglages « consignes_monteur »). */
export function ConsignesMonteur() {
  const [ouvert, setOuvert] = useState(false);
  const [texte, setTexte] = useState<string | null>(null);
  const [garde, setGarde] = useState("");
  useEffect(() => {
    void supabaseBrowser().from("ads_reglages").select("valeur").eq("cle", "consignes_monteur").maybeSingle().then(({ data }) => {
      const t = ((data?.valeur as { texte?: string } | null)?.texte ?? "");
      setTexte(t); setGarde(t);
    });
  }, []);
  async function enregistrer() {
    const t = (texte ?? "").trim().slice(0, 3000);
    const { error } = await supabaseBrowser().from("ads_reglages").upsert({ cle: "consignes_monteur", valeur: { texte: t }, updated_at: new Date().toISOString() });
    if (error) return void (await import("sonner")).toast.error(error.message);
    setGarde(t);
    (await import("sonner")).toast.success("Consignes enregistrées · Claude les suit à chaque montage");
  }
  const n = garde.split("\n").filter((l) => l.trim()).length;
  return (
    <div className="flex flex-col gap-1.5">
      <button type="button" onClick={() => setOuvert((o) => !o)} className="inline-flex items-center gap-1 self-start text-[12px] text-muted-foreground transition-colors duration-100 hover:text-foreground">
        Consignes au monteur Claude{n ? ` · ${n} ligne${n > 1 ? "s" : ""}` : " · aucune"} <ChevronDown className={cn("size-3 transition-transform duration-100", ouvert && "rotate-180")} aria-hidden />
      </button>
      {ouvert && (
        <div className="flex flex-col gap-1.5">
          <textarea value={texte ?? ""} onChange={(e) => setTexte(e.target.value)} rows={4} placeholder={"Une consigne par ligne, suivie sur chaque créa. Ex. :\ntexte toujours en fond blanc, police Instagram classique\naccroche de 8 mots max, jamais de point final\ncoupes franches, pas de fondu"} className="min-h-24 w-full resize-y rounded-md border border-line bg-background px-2.5 py-2 text-[13px] field-sizing-content focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <button type="button" disabled={texte === null || (texte ?? "").trim() === garde} onClick={() => void enregistrer()} className="h-8 self-end rounded-md bg-foreground px-3 text-[12.5px] font-medium text-background transition-opacity duration-100 disabled:opacity-40">Enregistrer</button>
        </div>
      )}
    </div>
  );
}
