"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Clapperboard, Loader2, PenLine, Shuffle, Wand2, ZoomIn } from "lucide-react";
import { toast } from "sonner";
import { lancerEnFond } from "@/components/app/en-fond";
import { btn, btnMain, field } from "@/components/dev/ui";
import { adsVeilleStore, appsStore, genCreasStore } from "@/lib/data";
import { LANGUES } from "@/lib/pubs/lang";
import { useRows } from "@/lib/store";
import type { AdsVeille } from "@/lib/types";
import { cn } from "@/lib/utils";
import { prixImages, prixProposer, prixVideo } from "@/lib/gen/style-prix";

type Etape = "coupes" | "analyse" | "images" | "tournage";
type Etat = { enCours: Etape | null; erreur: string | null; declic: string | null; plans: number; secondes: [number, number]; images: { id: string; url: string; idee: string }[]; scenes: { id: string; clips: string[] }[] };
type Mode = "variantes" | "retouche" | "angle";
const ETAPES: Record<Etape, string> = { coupes: "Coupes de la pub", analyse: "Ce qui accroche, et les textes", images: "Images", tournage: "Tournage" };
/** Deux images (une par plan) : au-delà, un même personnage ne se suit plus. */
const MAX_CHOIX = 2;

const post = (body: object) => fetch("/api/pubs/gen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => ({ error: "Réseau" })) as Promise<Etat & { error?: string; job?: string }>;

/**
 * Refaire une pub dans le même style : on choisit une image pour le début (quelques centimes), l'IA l'anime,
 * puis les autres images, notre démo, les textes et la musique suivent. Rien de la pub d'origine n'est repris.
 */
export function MemeStyle({ ad, slug, onDone }: { ad: AdsVeille; slug: string; onDone: () => void }) {
  const apps = useRows(appsStore).filter((a) => a.active).sort((a, b) => a.sort_order - b.sort_order);
  const [app, setApp] = useState(slug || apps[0]?.slug || "");
  const [langue, setLangue] = useState("fr");
  const [consigne, setConsigne] = useState("");
  const [etat, setEtat] = useState<Etat | null>(null);
  const [choix, setChoix] = useState<string[]>([]);
  const [scene, setScene] = useState<string | null>(null);
  const [busy, setBusy] = useState<Mode | "images" | "scene" | "pub" | null>(null);
  const [tour, setTour] = useState(0);
  const cible = `${ad.id}|${app}|${langue}`;
  const vue = useRef("");

  // Où en est le début : tout de suite, puis toutes les 5 s tant qu'il se prépare (jamais deux demandes à la fois).
  useEffect(() => {
    if (!app) return;
    let stop = false;
    const t = setTimeout(async () => {
      const r = await post({ action: "style_etat", veille: ad.id, app, langue });
      if (stop) return;
      if (r.error) { if (vue.current !== cible) toast.error(r.error); } else { vue.current = cible; setEtat(r); }
      if (r.error ? vue.current === cible : r.enCours) setTour((n) => n + 1);
    }, tour ? 5000 : 0);
    return () => { stop = true; clearTimeout(t); };
  }, [ad.id, app, langue, tour, cible]);

  const changer = (f: () => void) => { f(); setEtat(null); setScene(null); setChoix([]); setTour(0); };
  const images = etat?.images ?? [], scenes = etat?.scenes ?? [];
  const pris = choix.filter((id) => images.some((i) => i.id === id));
  const choisie = scenes.find((s) => s.id === scene) ?? scenes[0];
  const deux = (etat?.plans ?? 0) > 1;
  const cocher = (id: string) => setChoix(pris.includes(id) ? pris.filter((x) => x !== id) : pris.length < MAX_CHOIX ? [...pris, id] : [pris[0], id]);

  async function demander(quoi: Mode | "images" | "scene") {
    if (busy || !app) return;
    setBusy(quoi);
    const r = await post(quoi === "scene" ? { action: "style_scene", veille: ad.id, app, langue, images: pris } : { action: "style_images", veille: ad.id, app, langue, images: pris, texte: consigne, ...(quoi === "images" ? {} : { mode: quoi }) });
    setBusy(null);
    if (r.error) return void toast.error(r.error);
    if (quoi !== "scene") setConsigne("");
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

  const etapes: Etape[] = etat?.enCours === "tournage" ? ["tournage"] : etat?.enCours && images.length ? [etat.enCours] : ["coupes", "analyse", "images"];
  const rang = etapes.findIndex((k) => k === etat?.enCours);
  const icone = (k: typeof busy, Icone: typeof Check) => busy === k ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden /> : <Icone className="size-3.5" aria-hidden />;
  const petit = cn(btn, "h-8 px-2 text-[12px]");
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

      {!etat && <div className="h-16 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />}

      {etat && choisie && (
        <>
          <Clips key={choisie.id} clips={choisie.clips} />
          {scenes.length > 1 && (
            <div className="flex gap-1 overflow-x-auto">
              {scenes.map((s, i) => (
                <button key={s.id} type="button" onClick={() => setScene(s.id)} aria-label={`Vidéo ${scenes.length - i}`} aria-pressed={s.id === choisie.id} className={cn("h-12 w-16 shrink-0 overflow-hidden rounded-md border-2 transition-colors duration-100", s.id === choisie.id ? "border-now" : "border-transparent hover:border-line")}>
                  <video src={`${s.clips[0]}#t=0.5`} muted playsInline preload="metadata" className="size-full object-cover" />
                </button>
              ))}
            </div>
          )}
          <button type="button" disabled={Boolean(busy)} onClick={() => void monter()} className={cn(btnMain, "h-8 px-2 text-[12.5px]")}>{icone("pub", Check)} Garder et faire la pub</button>
        </>
      )}

      {etat?.declic && !choisie && <p title={etat.declic} className="line-clamp-3 text-[12px] text-muted-foreground">{etat.declic}</p>}

      {etat && images.length > 0 && (
        <div className="grid grid-cols-2 gap-1.5">
          {images.map((im) => {
            const n = pris.indexOf(im.id);
            return (
              <button key={im.id} type="button" title={im.idee} aria-label={im.idee || "Image"} aria-pressed={n >= 0} onClick={() => cocher(im.id)} className={cn("relative overflow-hidden rounded-md border-2 transition-colors duration-100", n >= 0 ? "border-now" : "border-transparent hover:border-line")}>
                {/* eslint-disable-next-line @next/next/no-img-element -- lien signé du stockage */}
                <img src={im.url} alt="" loading="lazy" className="block max-h-40 w-full object-cover" />
                {n >= 0 && <span className="num absolute left-1 top-1 grid size-5 place-items-center rounded-full bg-now text-[11px] text-white">{n + 1}</span>}
              </button>
            );
          })}
        </div>
      )}

      {etat?.enCours ? (
        <ol className="flex flex-col gap-1 py-1 text-[12.5px]" aria-live="polite">
          {etapes.map((k, i) => (
            <li key={k} className={cn("flex items-center gap-2", i > rang && "text-faint")}>
              {i < rang ? <Check className="size-3.5 text-good" aria-hidden /> : i === rang ? <Loader2 className="size-3.5 animate-spin text-now motion-reduce:animate-none" aria-hidden /> : <span className="size-3.5" />}
              {ETAPES[k]}{i === rang && k === "tournage" && <span className="num text-[11px] text-muted-foreground">1 à 3 min</span>}
            </li>
          ))}
        </ol>
      ) : etat && (
        <>
          {etat.erreur && <p className="rounded-md bg-muted px-2 py-1.5 text-[12px]">{etat.erreur}</p>}
          <textarea value={consigne} onChange={(e) => setConsigne(e.target.value)} rows={2} placeholder={pris.length ? "Ce qui doit changer : plus de fumée, les lunettes de l'image 2…" : "Une idée pour le début (facultatif) : délire, psychédélique, une statue qui se réveille…"} aria-label="Demande pour les images" className={cn(field, "h-auto py-1 text-[12px]")} />
          {!images.length ? (
            <button type="button" disabled={Boolean(busy) || !app} onClick={() => void demander("images")} className={cn(btnMain, "h-8 px-2 text-[12.5px]")}>{icone("images", Wand2)} Proposer 3 images <span className="num opacity-70">{prixProposer}</span></button>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" disabled={Boolean(busy)} onClick={() => void demander("variantes")} className={petit}>{icone("variantes", Shuffle)} {pris.length ? "4 variantes" : "4 autres"} <span className="num opacity-70">{prixImages(4)}</span></button>
                {pris.length > 0 && <button type="button" disabled={Boolean(busy) || !consigne.trim()} onClick={() => void demander("retouche")} className={petit}>{icone("retouche", PenLine)} Retoucher <span className="num opacity-70">{prixImages(1)}</span></button>}
                {deux && pris.length === 1 && <button type="button" disabled={Boolean(busy)} onClick={() => void demander("angle")} className={petit}>{icone("angle", ZoomIn)} 2e plan <span className="num opacity-70">{prixImages(1)}</span></button>}
              </div>
              {pris.length > 0 && <button type="button" disabled={Boolean(busy)} onClick={() => void demander("scene")} className={cn(choisie ? btn : btnMain, "h-8 px-2 text-[12.5px]")}>{icone("scene", Clapperboard)} {pris.length > 1 && deux ? "Animer les 2 plans" : "Animer l'image"} <span className="num opacity-70">{prixVideo(etat.secondes[deux ? pris.length - 1 : 0])}</span></button>}
            </>
          )}
        </>
      )}
    </div>
  );
}

/** Les vidéos du début, à la suite, comme dans la pub. */
function Clips({ clips }: { clips: string[] }) {
  const [i, setI] = useState(0);
  return <video key={i} src={clips[i % clips.length]} controls autoPlay muted loop={clips.length === 1} playsInline onEnded={() => setI((n) => n + 1)} aria-label="Début de la pub" className="max-h-[38vh] w-full rounded-md bg-black object-contain" />;
}
