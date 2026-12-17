"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ChevronDown, Link2, Loader2, Mic, Music, Plus, X } from "lucide-react";
import { btnMain, field } from "@/components/dev/ui";
import { ChoixMusique } from "@/components/pubs/choix-serie";
import { useMe } from "@/components/session-provider";
import { adsAssetsStore } from "@/lib/data";
import { newId, useRows } from "@/lib/store";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type Reco = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };

/** Dicter au micro (reconnaissance vocale du navigateur, en français) : le texte s'ajoute au champ. */
export function Dicter({ onTexte, className }: { onTexte: (t: string) => void; className?: string }) {
  const [on, setOn] = useState(false);
  const reco = useRef<Reco | null>(null);
  const cb = useRef(onTexte);
  useEffect(() => { cb.current = onTexte; }, [onTexte]);
  useEffect(() => () => reco.current?.stop(), []);
  function basculer() {
    if (on) return reco.current?.stop();
    const w = window as unknown as { SpeechRecognition?: new () => Reco; webkitSpeechRecognition?: new () => Reco };
    const R = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!R) return void toast.error("Dictée non disponible dans ce navigateur (essaie Chrome).");
    const r = new R();
    r.lang = "fr-FR";
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) cb.current(e.results[i][0].transcript.trim());
    };
    r.onend = () => setOn(false);
    r.onerror = (e) => { if (e.error !== "no-speech" && e.error !== "aborted") toast.error(e.error === "not-allowed" ? "Autorise le micro pour dicter." : "Dictée interrompue."); };
    reco.current = r;
    r.start();
    setOn(true);
  }
  return (
    <button type="button" onClick={basculer} aria-pressed={on} aria-label={on ? "Arrêter la dictée" : "Dicter"} title={on ? "Arrêter la dictée" : "Dicter"}
      className={cn("grid size-8 shrink-0 place-items-center rounded-lg transition-colors duration-100", on ? "bg-bad text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground", className)}>
      <Mic className={cn("size-4", on && "motion-safe:animate-pulse")} aria-hidden />
    </button>
  );
}

/** Ajoute une phrase dictée à la suite d'un texte. */
export const ajouterDicte = (avant: string, t: string, ligne = false) => (avant.trim() ? `${avant.replace(/\s+$/, "")}${ligne ? "\n" : " "}${t}` : t);

/** Pour une idée ou une nouvelle pub : une pub d'exemple (lien), la musique, les plans voulus (écrits ou dictés). */
export function Extras({ exemple, onExemple, musique, onMusique, plans, onPlans, ouvert: ouvertInit = false }: {
  exemple: string; onExemple: (v: string) => void; musique: string; onMusique: (v: string) => void; plans: string; onPlans: (v: string) => void; ouvert?: boolean;
}) {
  const me = useMe();
  const assets = useRows(adsAssetsStore);
  const [ouvert, setOuvert] = useState(ouvertInit);
  const [cat, setCat] = useState("");
  const [lien, setLien] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const choisi = assets.find((a) => a.id === musique);
  const fbOk = !exemple.trim() || /facebook\.com\/ads\/library\/?\?(?:.*&)?id=\d+|tiktok\.com\/|instagram\.com\/(reel|reels|p)\//.test(exemple);

  async function importer(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("audio/") && !file.type.startsWith("video/")) return void toast.error("Un fichier audio (mp3, m4a, wav) ou une vidéo.");
    setEnvoi(true);
    const id = newId();
    const path = `assets/commun/${id}-${file.name.replace(/[^\w.-]+/g, "_")}`;
    const { error } = await supabaseBrowser().storage.from("creas").upload(path, file, { contentType: file.type });
    if (error) { setEnvoi(false); return void toast.error(error.message); }
    await adsAssetsStore.insert({ id, app_slug: null, type: "son", nom: file.name.replace(/\.[^.]+$/, ""), fichier: path, taille: file.size, tags: ["musique", "importé"], formats: [], created_by: me.short, created_at: new Date().toISOString() });
    onMusique(id);
    setEnvoi(false);
  }
  async function duLien() {
    const l = (lien ?? "").trim();
    if (!l) return;
    setEnvoi(true);
    const r = (await fetch("/api/pubs/gen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "son_lien", texte: l }) }).then((x) => x.json()).catch(() => ({ error: "Réseau" }))) as { son?: { id: string; nom: string }; error?: string };
    setEnvoi(false);
    if (r.error || !r.son) return void toast.error(r.error ?? "Son introuvable");
    await adsAssetsStore.load();
    onMusique(r.son.id);
    setLien(null);
    toast.success(`${r.son.nom} ajouté aux musiques`);
  }

  const label = "flex flex-col gap-1 text-[11px] font-medium text-muted-foreground";
  const resume = [exemple.trim() && "exemple", choisi && `musique « ${choisi.nom} »`, plans.trim() && `${plans.trim().split("\n").filter(Boolean).length} plans`].filter(Boolean).join(" · ");
  return (
    <div className="flex flex-col gap-2.5">
      <button type="button" onClick={() => setOuvert((v) => !v)} aria-expanded={ouvert} className="flex items-center gap-1.5 self-start text-[12px] font-medium text-muted-foreground hover:text-foreground">
        <ChevronDown className={cn("size-3.5 transition-transform duration-100", ouvert && "rotate-180")} aria-hidden />
        Exemple, musique, plans {resume && <span className="font-normal text-faint">· {resume}</span>}
      </button>
      {ouvert && (
        <div className="flex flex-col gap-3 rounded-xl border border-line p-3">
          <label className={label}>Pub d&apos;exemple
            <span className="relative flex items-center">
              <Link2 className="pointer-events-none absolute left-2.5 size-3.5 text-faint" aria-hidden />
              <input value={exemple} onChange={(e) => onExemple(e.target.value)} placeholder="Lien Facebook (bibliothèque pub), TikTok ou Reel Instagram" className={cn(field, "h-9 w-full pl-8 text-foreground", !fbOk && "border-bad")} />
            </span>
            {!fbOk && <span className="font-normal text-bad">Lien Facebook de la bibliothèque (…/ads/library/?id=…), TikTok ou Instagram.</span>}
          </label>

          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1"><Music className="size-3.5" aria-hidden /> Musique</span>
              {choisi
                ? <span className="inline-flex items-center gap-1 text-[12px] font-normal text-foreground">« {choisi.nom} »<button type="button" onClick={() => onMusique("")} aria-label="Retirer la musique" className="grid size-5 place-items-center rounded text-muted-foreground hover:text-foreground"><X className="size-3" aria-hidden /></button></span>
                : <span className="font-normal text-faint">{exemple.trim() ? "celle de l'exemple" : "au choix de l'IA"}</span>}
              <label className="inline-flex cursor-pointer items-center gap-1 font-normal hover:text-foreground"><input type="file" accept="audio/*,video/*" disabled={envoi} onChange={(e) => { void importer(e.target.files?.[0]); e.target.value = ""; }} className="sr-only" /><Plus className="size-3" aria-hidden />{envoi && lien === null ? "Envoi…" : "Importer"}</label>
              {lien === null
                ? <button type="button" onClick={() => setLien("")} className="inline-flex items-center gap-1 font-normal hover:text-foreground"><Link2 className="size-3" aria-hidden />Lien TikTok / Insta / Facebook</button>
                : <span className="flex items-center gap-1">
                    <input autoFocus value={lien} onChange={(e) => setLien(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setLien(null); if (e.key === "Enter") { e.preventDefault(); void duLien(); } }} placeholder="Lien TikTok, Reel ou pub Facebook" aria-label="Lien du son" className={cn(field, "h-7 w-52 text-[12px] font-normal text-foreground")} />
                    <button type="button" onClick={() => void duLien()} disabled={envoi || !lien.trim()} className={cn(btnMain, "h-7 text-[12px]")}>{envoi ? <Loader2 className="size-3 animate-spin" aria-hidden /> : "Convertir"}</button>
                  </span>}
            </div>
            <ChoixMusique assets={assets} cat={cat} onCat={setCat} son={musique} onSon={onMusique} />
          </div>

          <div className={label}>
            <span>Plans <span className="font-normal text-faint">un par ligne, dans l&apos;ordre</span></span>
            <span className="flex items-start gap-1">
              <textarea value={plans} onChange={(e) => onPlans(e.target.value)} rows={3}
                placeholder={"1. visage choqué face caméra, accroche en gros\n2. l'app à l'écran, on fait défiler\n3. fin sur le logo"}
                className={cn(field, "min-h-20 flex-1 resize-none py-2 text-[13px] text-foreground field-sizing-content")} />
              <Dicter onTexte={(t) => onPlans(ajouterDicte(plans, t, true))} />
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
