"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Clapperboard, Copy, Plus, Scissors, Trash2, X } from "lucide-react";
import { TRANSITIONS, type Broll, type Plan, type PlanMontage, type SourceDemo } from "@/lib/gen/recipe";
import { field } from "@/components/dev/ui";
import { cn } from "@/lib/utils";

const NOM: Record<string, string> = { copie: "Plan copié", centered_text: "Accroche", lockscreen: "Écran verrouillé", image: "Image", homescreen: "Écran d'accueil", montage: "Montage", demo: "Démo", story: "Histoire", tweet: "Tweet", reaction: "Réaction", outro: "Fin" };
const chip = (on: boolean) => cn("h-6 shrink-0 rounded-md border px-1.5 text-[11px] font-medium transition-colors duration-100", on ? "border-foreground bg-foreground text-background" : "border-line text-muted-foreground hover:text-foreground");

/** Le montage par défaut : les plans de la recette, dans l'ordre, sans réglage. */
export const montageDeBase = (base: Plan[]): PlanMontage[] => base.map((_, i) => ({ base: i }));

/** Un plan de la pub d'origine (copie fidèle) : son texte d'origine et la zone où il est écrit. */
export type PlanOrigine = { type?: string; debut: number; duree: number; texte_original?: string; zone?: { x0: number; x1: number; y0: number; y1: number }; derriere?: string };

const memeTexte = (a: string, b: string) => { const n = (t: string) => t.replace(/[’']/g, "'").replace(/\s+/g, " ").trim().toLowerCase(); return n(a) === n(b); };

/** Le plan d'origine sous un plan copié (celui qui contient son départ dans la vidéo d'origine). */
function origine(m: PlanMontage, plans?: PlanOrigine[]) {
  if (!m.copie || !plans?.length) return null;
  const t = (m.debut ?? 0) + 0.05;
  return plans.find((p) => t >= p.debut && t < p.debut + p.duree) ?? null;
}

/** Le plan tel qu'il sortira (durée, texte, source), pour l'afficher dans la timeline. */
function vu(base: Plan[], m: PlanMontage, sources: SourceDemo[], plans?: PlanOrigine[], broll?: Broll[]) {
  // Plan de B-roll : une vidéo commune en fond, notre texte par-dessus.
  const fv = m.copie && m.fond?.type === "video" && m.fond.url.startsWith("asset:") ? m.fond.url : null;
  const br = fv ? broll?.find((b) => `asset:${b.id}` === fv) : null;
  if (fv) return { style: "broll", nom: `B-roll${br ? ` · ${br.categorie}` : ""}`, duree: m.duree ?? 2, texte: m.texte ?? "", video: true, secondes: br?.secondes ?? null, debut: m.debut ?? 0 };
  if (m.copie) {
    // Plan copié : texte vide = le texte d'origine reste à l'écran tel quel.
    const o = origine(m, plans);
    return { style: "copie", nom: o?.type === "accroche" ? "Accroche" : "Plan copié", duree: m.duree ?? 2, texte: m.texte || o?.texte_original || "", video: true, secondes: null, debut: m.debut ?? 0 };
  }
  const b = m.base === -1 ? null : base[m.base];
  const style = b?.style ?? "demo";
  const src = m.source ? sources.find((s) => s.id === m.source) : null;
  const variante = src ? (src.kind === "irl" ? "filmee" : "ecran") : b?.variante;
  const nom = style === "demo" ? (variante === "filmee" ? "Démo IRL" : "Démo écran") : NOM[style] ?? style;
  const texte = m.texte ?? (style === "demo" ? (b?.points ?? []).join("\n") : Object.entries(b?.textes ?? {}).find(([k]) => k !== "pseudo" && k !== "sous")?.[1] ?? "");
  const video = style === "demo" || (style === "reaction" && b?.fond.type === "video");
  const secondes = src?.secondes ?? null;
  return { style, nom, duree: m.duree ?? b?.duree ?? 4, texte, video, secondes, debut: m.debut ?? (variante === "filmee" ? b?.filmee_debut : b?.debut) ?? 0 };
}

/** Timeline façon logiciel de montage : chaque plan se coupe, se raccourcit, s'accélère, se déplace ; on en ajoute. */
export function Timeline({ base, sources, montage, onChange, sel, onSel, plans, broll }: { base: Plan[]; sources: SourceDemo[]; montage: PlanMontage[]; onChange: (m: PlanMontage[]) => void; sel: number; onSel: (i: number) => void; plans?: PlanOrigine[]; broll?: Broll[] }) {
  const rows = montage.map((m) => vu(base, m, sources, plans, broll));
  const [choixBroll, setChoixBroll] = useState(false);
  const total = rows.reduce((s, r) => s + r.duree, 0);
  const barre = useRef<HTMLDivElement>(null);
  const set = (i: number, patch: Partial<PlanMontage>) => onChange(montage.map((m, k) => (k === i ? { ...m, ...patch } : m)));
  const demoBase = base.findIndex((p) => p.style === "demo");

  /** Nouveau texte d'un plan. Plan copié : le texte d'origine est caché dès qu'il change, et revient tel quel s'il est remis. */
  function ecrire(i: number, texte: string) {
    const m = montage[i];
    if (!m.copie || rows[i].style === "broll") return set(i, { texte });
    const o = origine(m, plans);
    if (o?.texte_original && memeTexte(texte, o.texte_original)) return set(i, { texte: "", copie: { ...m.copie, masques: [] } });
    const cadre = o?.zone ?? m.copie.cadre;
    const st = m.copie.style;
    const couleur = st === "boite_blanche" ? "#fff" : st === "boite_noire" ? "#000" : o?.derriere === "noir" ? "#000" : o?.derriere === "blanc" ? "#fff" : "flou";
    const masques = m.copie.masques.length || !cadre ? m.copie.masques : [{ ...cadre, couleur }];
    set(i, { texte, copie: { ...m.copie, masques } });
  }

  // Tirer le bord droit d'un plan pour le raccourcir ou l'allonger.
  function tirer(i: number, e: React.PointerEvent) {
    e.preventDefault(); e.stopPropagation();
    const w = barre.current?.getBoundingClientRect().width ?? 1;
    const x0 = e.clientX, d0 = rows[i].duree;
    const move = (ev: PointerEvent) => set(i, { duree: Math.max(0.3, Math.round((d0 + ((ev.clientX - x0) / w) * Math.max(total, 1)) * 10) / 10) });
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }
  function deplacer(i: number, d: number) { const j = i + d; if (j < 0 || j >= montage.length) return; const n = [...montage]; [n[i], n[j]] = [n[j], n[i]]; onChange(n); onSel(j); }
  function couper(i: number) {
    const r = rows[i], m = montage[i], moitie = Math.round((r.duree / 2) * 10) / 10;
    const suite: PlanMontage = { ...m, duree: Math.round((r.duree - moitie) * 10) / 10, ...(r.video ? { debut: Math.round((r.debut + moitie * (m.vitesse ?? 1)) * 10) / 10 } : {}) };
    const n = [...montage]; n.splice(i, 1, { ...m, duree: moitie }, suite); onChange(n);
  }
  /** Ajoute un plan de B-roll après le plan choisi (ou le remplace par un autre B-roll). */
  function poserBroll(b: Broll) {
    const duree = Math.max(0.5, Math.min(3, (b.secondes ?? 3) - 0.1));
    const plan: PlanMontage = { base: -1, copie: { masques: [], style: "blanc_contour" }, fond: { type: "video", url: `asset:${b.id}` }, debut: 0, duree, texte: "", transition: "coupe" };
    const n = [...montage];
    if (rows[sel]?.style === "broll") { n[sel] = { ...montage[sel], fond: plan.fond, debut: 0, duree: Math.min(montage[sel].duree ?? duree, Math.max(0.5, (b.secondes ?? 3) - 0.1)) }; onChange(n); return; }
    n.splice(sel + 1, 0, plan); onChange(n); onSel(sel + 1);
  }
  function ajouter(kind: "ecran" | "irl") {
    const src = sources.find((s) => s.kind === kind);
    if (!src) return;
    const n = [...montage]; n.splice(sel + 1, 0, { base: demoBase, source: src.id, duree: 3, debut: 0 }); onChange(n); onSel(sel + 1);
  }

  const r = rows[sel], m = montage[sel];
  const label = "text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between"><span className={label}>Montage</span><span className="font-mono text-[11px] text-muted-foreground">{total.toFixed(1)} s</span></div>
      <div ref={barre} className="flex h-12 w-full gap-0.5 overflow-hidden rounded-md select-none">
        {rows.map((x, i) => (
          <div key={i} role="button" tabIndex={0} onClick={() => onSel(i)} onKeyDown={(e) => e.key === "Enter" && onSel(i)} style={{ flexGrow: x.duree, flexBasis: 0 }}
            className={cn("relative flex min-w-[34px] cursor-pointer flex-col justify-center overflow-hidden rounded px-1.5 text-left transition-colors duration-100", i === sel ? "bg-foreground text-background" : x.style === "demo" ? "bg-orange-500/15 hover:bg-orange-500/25" : x.style === "broll" ? "bg-teal-500/15 hover:bg-teal-500/25" : "bg-muted hover:bg-muted/70")}>
            {i > 0 && montage[i].transition && montage[i].transition !== "fondu" && <span className="absolute top-0.5 left-0.5 rounded-sm bg-orange-500 px-0.5 text-[8px] font-bold leading-tight text-white" title={`Transition : ${montage[i].transition}`}>{TRANSITIONS.find(([k]) => k === montage[i].transition)?.[1]}</span>}
            <span className="truncate text-[10.5px] font-semibold">{x.nom}</span>
            <span className="font-mono text-[10px] opacity-70">{x.duree.toFixed(1)}s</span>
            <span onPointerDown={(e) => tirer(i, e)} className="absolute inset-y-0 right-0 w-2 cursor-ew-resize hover:bg-orange-500/60" aria-label="Raccourcir ou allonger" />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" className={chip(false)} onClick={() => deplacer(sel, -1)} disabled={sel === 0} aria-label="Avant"><ArrowLeft className="size-3" /></button>
        <button type="button" className={chip(false)} onClick={() => deplacer(sel, 1)} disabled={sel === montage.length - 1} aria-label="Après"><ArrowRight className="size-3" /></button>
        <button type="button" className={cn(chip(false), "inline-flex items-center gap-1")} onClick={() => couper(sel)}><Scissors className="size-3" />Couper</button>
        <button type="button" className={cn(chip(false), "inline-flex items-center gap-1")} onClick={() => { const n = [...montage]; n.splice(sel + 1, 0, { ...montage[sel] }); onChange(n); onSel(sel + 1); }}><Copy className="size-3" />Dupliquer</button>
        <button type="button" className={cn(chip(false), "inline-flex items-center gap-1 hover:text-bad")} disabled={montage.length <= 1} onClick={() => { onChange(montage.filter((_, k) => k !== sel)); onSel(Math.max(0, sel - 1)); }}><Trash2 className="size-3" />Supprimer</button>
        <span className="mx-1 h-4 w-px bg-line" />
        {sources.some((s) => s.kind === "ecran") && <button type="button" className={cn(chip(false), "inline-flex items-center gap-1")} onClick={() => ajouter("ecran")}><Plus className="size-3" />Démo écran</button>}
        {sources.some((s) => s.kind === "irl") && <button type="button" className={cn(chip(false), "inline-flex items-center gap-1")} onClick={() => ajouter("irl")}><Plus className="size-3" />Démo IRL</button>}
        {(broll?.length ?? 0) > 0 && <button type="button" className={cn(chip(choixBroll), "inline-flex items-center gap-1")} onClick={() => setChoixBroll(!choixBroll)}><Clapperboard className="size-3" />{rows[sel]?.style === "broll" ? "Changer le B-roll" : "B-roll"}</button>}
      </div>
      {choixBroll && broll && <ChoixBroll broll={broll} onChoix={poserBroll} onFermer={() => setChoixBroll(false)} />}
      {r && m && (
        <div className="flex flex-col gap-1.5 rounded-md border border-line p-2">
          <div className="flex items-center justify-between"><span className="text-[12px] font-semibold">{sel + 1}. {r.nom}</span></div>
          <label className="flex items-center gap-2 text-[11px] text-muted-foreground">Durée<input type="range" min={0.3} max={20} step={0.1} value={r.duree} onChange={(e) => set(sel, { duree: Number(e.target.value) })} className="flex-1 accent-foreground" /><span className="w-10 text-right font-mono">{r.duree.toFixed(1)} s</span></label>
          {r.video && <label className="flex items-center gap-2 text-[11px] text-muted-foreground">Départ<input type="range" min={0} max={Math.max(5, r.secondes ?? 60)} step={0.1} value={r.debut} onChange={(e) => set(sel, { debut: Number(e.target.value) })} className="flex-1 accent-foreground" /><span className="w-10 text-right font-mono">{r.debut.toFixed(1)} s</span></label>}
          {r.video && <div className="flex items-center gap-1 text-[11px] text-muted-foreground">Vitesse {[0.5, 0.75, 1, 1.25, 1.5, 2].map((v) => <button key={v} type="button" className={chip((m.vitesse ?? 1) === v)} onClick={() => set(sel, { vitesse: v })}>×{v}</button>)}</div>}
          {r.style === "demo" && !m.copie && sources.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">Vidéo
              <button type="button" className={chip(!m.source)} onClick={() => set(sel, { source: undefined, debut: undefined })}>Auto</button>
              {sources.map((s) => <button key={s.id} type="button" className={chip(m.source === s.id)} onClick={() => set(sel, { source: s.id, debut: 0 })}>{s.nom}</button>)}
            </div>
          )}
          {m.copie && m.fond && m.fond.type !== "video" && <div className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">Écran
            <button type="button" className={chip(!m.ecran)} onClick={() => set(sel, { ecran: undefined })}>Image + texte</button>
            <button type="button" className={chip(m.ecran === "lockscreen")} onClick={() => set(sel, { ecran: "lockscreen" })}>Écran verrouillé</button>
          </div>}
          {sel > 0 && <div className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">Transition {TRANSITIONS.map(([k, l]) => <button key={k} type="button" className={chip((m.transition ?? "fondu") === k)} onClick={() => set(sel, { transition: k === "fondu" ? undefined : k })}>{l}</button>)}</div>}
          {r.style !== "outro" && <textarea value={r.texte} onChange={(e) => ecrire(sel, e.target.value)} rows={r.style === "story" || r.style === "copie" ? 3 : 2} placeholder={r.style === "demo" ? "Une phrase par passage (une par ligne)" : "Texte de ce plan"} className={cn(field, "h-auto py-1 text-[12px]")} />}
          <label className="flex items-center gap-2 text-[11px] text-muted-foreground">Hauteur du texte<input type="range" min={0} max={1} step={0.01} value={m.y ?? 0} onChange={(e) => set(sel, { y: Number(e.target.value) })} className="flex-1 accent-foreground" /><button type="button" className={chip(m.y == null)} onClick={() => set(sel, { y: undefined })}>auto</button></label>
          <label className="flex items-center gap-2 text-[11px] text-muted-foreground">Taille du texte<input type="range" min={0.5} max={2} step={0.05} value={m.taille ?? 1} onChange={(e) => set(sel, { taille: Number(e.target.value) })} className="flex-1 accent-foreground" /><span className="w-10 text-right font-mono">×{(m.taille ?? 1).toFixed(2)}</span></label>
        </div>
      )}
    </div>
  );
}

/** Les plans de B-roll par catégorie : survol = lecture, clic = ajouté au montage. */
function ChoixBroll({ broll, onChoix, onFermer }: { broll: Broll[]; onChoix: (b: Broll) => void; onFermer: () => void }) {
  const cats = [...new Set(broll.map((b) => b.categorie))].map((c) => [c, broll.filter((b) => b.categorie === c).length] as const).sort((a, b) => b[1] - a[1]);
  const [cat, setCat] = useState(cats[0]?.[0] ?? "");
  const liste = broll.filter((b) => b.categorie === cat);
  return (
    <div className="flex flex-col gap-2 rounded-md border border-line p-2">
      <div className="flex items-center gap-1 overflow-x-auto">
        {cats.map(([c, n]) => <button key={c} type="button" className={chip(cat === c)} onClick={() => setCat(c)}>{c} <span className="font-mono opacity-70">{n}</span></button>)}
        <span className="flex-1" />
        <button type="button" className={chip(false)} onClick={onFermer} aria-label="Fermer"><X className="size-3" /></button>
      </div>
      <div className="grid max-h-72 grid-cols-5 gap-1 overflow-y-auto">
        {liste.map((b) => (
          <button key={b.id} type="button" onClick={() => onChoix(b)} className="group relative aspect-[9/16] overflow-hidden rounded bg-muted" title={b.nom}>
            <video src={`${b.url}#t=0.5`} muted playsInline preload="metadata" className="size-full object-cover" onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => { e.currentTarget.pause(); e.currentTarget.currentTime = 0.5; }} />
            {b.secondes != null && <span className="absolute right-0.5 bottom-0.5 rounded-sm bg-black/60 px-1 font-mono text-[9px] text-white">{b.secondes.toFixed(1)}s</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
