"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Plus, Trash2, Wand2 } from "lucide-react";
import { ViewHeader } from "@/components/app/shell";
import { AppPicker, useApp } from "@/components/creer/app-picker";
import { ajouterDicte, Dicter, Extras } from "@/components/creer/extras";
import { btnMain, field } from "@/components/dev/ui";
import { FormatSelect, useFormats } from "@/components/pubs/library";
import { useMe } from "@/components/session-provider";
import { adsIdeesStore } from "@/lib/data";
import { confirmer } from "@/lib/dialogue";
import { newId, useRows } from "@/lib/store";
import type { AdsIdee } from "@/lib/types";
import { cn } from "@/lib/utils";

const COLONNES: [AdsIdee["statut"], string][] = [["idee", "Idées"], ["brief", "Briefs prêts"], ["lancee", "Lancées"], ["abandonnee", "Abandonnées"]];

/** Idées de pubs et briefs, par app. Un brief prêt part dans « Nouvelle » d'un clic. */
export function IdeesView() {
  const app = useApp();
  const me = useMe();
  const formats = useFormats();
  const idees = useRows(adsIdeesStore).filter((i) => i.app_slug === app.slug).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const [texte, setTexte] = useState("");
  const [exemple, setExemple] = useState("");
  const [musique, setMusique] = useState("");
  const [plans, setPlans] = useState("");
  const [voir, setVoir] = useState<AdsIdee["statut"] | "toutes">("toutes");

  function ajouter(e: FormEvent) {
    e.preventDefault();
    const t = texte.trim() || (exemple.trim() ? "D'après une pub" : "");
    if (!t || !app.slug) return;
    const [titre, ...reste] = t.split("\n");
    const now = new Date().toISOString();
    void adsIdeesStore.insert({ id: newId(), app_slug: app.slug, titre: titre.slice(0, 140), texte: reste.join("\n").trim(), type: null, exemple: exemple.trim() || null, musique: musique || null, plans: plans.trim() || null, statut: "idee", sort_order: 0, created_by: me.short ?? null, created_at: now, updated_at: now });
    setTexte("");
    setExemple("");
    setMusique("");
    setPlans("");
  }
  const maj = (id: string, patch: Partial<AdsIdee>) => void adsIdeesStore.update(id, { ...patch, updated_at: new Date().toISOString() });

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <ViewHeader title="Idées"><AppPicker app={app} /></ViewHeader>
      <div className="flex flex-col gap-4 px-4 pb-24 md:px-6">
        <form onSubmit={ajouter} className="glass flex flex-col gap-2 rounded-2xl p-3">
          <div className="flex items-start gap-1">
            <textarea value={texte} onChange={(e) => setTexte(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) ajouter(e); }} rows={2}
              placeholder={`Une idée pour ${app.nom}… (1re ligne = titre, le reste = détails)`} className={cn(field, "min-h-16 flex-1 resize-none py-2 text-[13.5px] field-sizing-content")} />
            <Dicter onTexte={(t) => setTexte((x) => ajouterDicte(x, t))} />
          </div>
          <Extras exemple={exemple} onExemple={setExemple} musique={musique} onMusique={setMusique} plans={plans} onPlans={setPlans} />
          <button type="submit" disabled={!texte.trim() && !exemple.trim()} className={cn(btnMain, "h-9 self-end px-4")}><Plus className="size-3.5" aria-hidden /> Ajouter</button>
        </form>

        <div className="flex flex-wrap gap-1">
          {([["toutes", "Toutes"], ...COLONNES] as [AdsIdee["statut"] | "toutes", string][]).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={voir === k} onClick={() => setVoir(k)} className={cn("h-7 rounded-md border px-2 text-[12px] font-medium transition-colors duration-100", voir === k ? "border-foreground bg-foreground text-background" : "border-line text-muted-foreground hover:text-foreground")}>
              {l} <span className="font-mono opacity-70">{k === "toutes" ? idees.length : idees.filter((i) => i.statut === k).length}</span>
            </button>
          ))}
        </div>

        {!idees.length && <p className="rounded-xl border border-dashed border-line py-10 text-center text-[13px] text-muted-foreground">Aucune idée pour {app.nom}.</p>}
        <div className="grid items-start gap-2.5 md:grid-cols-2 xl:grid-cols-3">
          {idees.filter((i) => voir === "toutes" || i.statut === voir).map((i) => (
            <article key={i.id} className={cn("flex flex-col gap-2 rounded-xl border border-line bg-card p-3", i.statut === "abandonnee" && "opacity-60")}>
              <input defaultValue={i.titre} onBlur={(e) => e.target.value !== i.titre && maj(i.id, { titre: e.target.value })} aria-label="Titre" className="bg-transparent text-[14px] font-semibold outline-none" />
              <textarea defaultValue={i.texte} onBlur={(e) => e.target.value !== i.texte && maj(i.id, { texte: e.target.value })} placeholder="Le brief : accroche, déroulé, musique, langues…" rows={3} aria-label="Brief"
                className="resize-none rounded-md bg-muted/40 px-2 py-1.5 text-[13px] outline-none field-sizing-content focus:bg-muted/70" />
              <ExtrasIdee i={i} onSave={(patch) => maj(i.id, patch)} />
              <FormatSelect value={i.type} onChange={(v) => maj(i.id, { type: v })} formats={formats} className="h-8 text-[12px]" />
              <div className="flex flex-wrap items-center gap-1">
                {COLONNES.map(([k, l]) => (
                  <button key={k} type="button" onClick={() => maj(i.id, { statut: k })} className={cn("h-6 rounded-md px-1.5 text-[11px] font-medium transition-colors duration-100", i.statut === k ? "bg-foreground text-background" : "text-muted-foreground hover:bg-accent hover:text-foreground")}>{l.replace(/s$/, "").replace("Briefs prêt", "Brief prêt")}</button>
                ))}
                <button type="button" aria-label="Supprimer" onClick={() => void confirmer("Supprimer cette idée ?").then((ok) => ok && adsIdeesStore.remove(i.id))} className="ml-auto grid size-6 place-items-center rounded-md text-faint hover:text-bad"><Trash2 className="size-3.5" /></button>
              </div>
              <Link href={`/creer/nouvelle?app=${app.slug}&idee=${i.id}`} className={cn(btnMain, "h-8 justify-center text-[12.5px]")}><Wand2 className="size-3.5" aria-hidden /> Générer depuis ce brief</Link>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Exemple, musique et plans d'une idée : modifiables sur la carte, enregistrés au bout d'un court instant. */
function ExtrasIdee({ i, onSave }: { i: AdsIdee; onSave: (patch: Partial<AdsIdee>) => void }) {
  const [exemple, setExemple] = useState(i.exemple ?? "");
  const [musique, setMusique] = useState(i.musique ?? "");
  const [plans, setPlans] = useState(i.plans ?? "");
  const save = useRef(onSave);
  useEffect(() => { save.current = onSave; }, [onSave]);
  useEffect(() => {
    const patch: Partial<AdsIdee> = {};
    if (exemple.trim() !== (i.exemple ?? "")) patch.exemple = exemple.trim() || null;
    if (musique !== (i.musique ?? "")) patch.musique = musique || null;
    if (plans.trim() !== (i.plans ?? "")) patch.plans = plans.trim() || null;
    if (!Object.keys(patch).length) return;
    const t = setTimeout(() => save.current(patch), 700);
    return () => clearTimeout(t);
  }, [exemple, musique, plans, i.exemple, i.musique, i.plans]);
  return <Extras exemple={exemple} onExemple={setExemple} musique={musique} onMusique={setMusique} plans={plans} onPlans={setPlans} />;
}
