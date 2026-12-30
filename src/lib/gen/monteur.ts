import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { modifier, PRIORITE, type Changes } from "@/lib/gen/edit";
import { renderProps } from "@/lib/gen/plan";
import type { Recipe } from "@/lib/gen/recipe";

/**
 * Le monteur IA : Claude Code, lancé sur le serveur de montage (Railway) avec l'abonnement de Max.
 * Il écrit le montage de chaque nouvelle créa avant son premier rendu, regarde le rendu, corrige, au plus 4 tours.
 * Sans monteur branché (pas de jeton sur Railway), les créas sont montées comme avant, sans attendre.
 *
 * props.monteur : prepa (posé à la création, la génération tourne encore) → a_monter (avant le 1er rendu) → en_cours (Claude travaille) → en_rendu → a_revoir → … → fait.
 */
export type Monteur = {
  etat: "prepa" | "a_monter" | "en_cours" | "en_rendu" | "a_revoir" | "fait";
  tours: number;
  demande?: string | null;
  /** Quand l'état a changé : une créa « a_monter » oubliée depuis 20 min est rendue telle quelle. */
  le: string;
  avant?: "a_monter" | "a_revoir";
  journal: { le: string; tour: number; note: string }[];
  verdict?: string;
  /** Le monteur a conclu en lançant un dernier rendu : il ne repasse pas après. */
  fin?: boolean;
};

export const TOURS_MAX = 4;
const PERIME = 20 * 60_000;
/** Une créa restée « prepa » au-delà de la limite d'une requête Vercel (300 s) : la génération a été coupée, le monteur la prend. */
const COUPEE = 6 * 60_000;

/** Posé dès l'insertion de la créa : si la génération est coupée après, le monteur la reprend quand même. */
export async function marqueMonteur(db: SupabaseClient, demande?: string | null): Promise<Monteur | undefined> {
  if (!(await monteurActif(db))) return undefined;
  return { etat: "prepa", tours: 0, demande: demande?.slice(0, 800) ?? null, le: new Date().toISOString(), journal: [] };
}

/** Le monteur a donné signe de vie depuis moins de 5 min. */
export async function monteurActif(db: SupabaseClient) {
  const { data } = await db.from("ads_reglages").select("updated_at").eq("cle", "monteur").maybeSingle();
  return Boolean(data && Date.now() - Date.parse(data.updated_at as string) < 5 * 60_000);
}

export async function signeDeVie(db: SupabaseClient) {
  await db.from("ads_reglages").upsert({ cle: "monteur", valeur: { vu: new Date().toISOString() }, updated_at: new Date().toISOString() });
}

/** Les nouvelles créas attendent le monteur avant leur premier rendu (seulement s'il est branché). */
export async function confierAuMonteur(db: SupabaseClient, ids: string[], demande?: string | null) {
  if (!ids.length || !(await monteurActif(db))) return false;
  const { data } = await db.from("gen_creas").select("id, props").in("id", ids);
  const le = new Date().toISOString();
  for (const c of data ?? []) {
    const avant = (c.props as { monteur?: Monteur } | null)?.monteur;
    if (avant && avant.etat !== "prepa") continue;
    const m: Monteur = { etat: "a_monter", tours: 0, demande: avant?.demande ?? demande?.slice(0, 800) ?? null, le, journal: [] };
    await db.from("gen_creas").update({ props: { ...((c.props as object) ?? {}), monteur: m } }).eq("id", c.id);
  }
  return true;
}

/** Une créa encore à monter (et pas oubliée) ne part pas au rendu : le monteur l'écrit d'abord. */
export function attendLeMonteur(props: unknown) {
  const m = (props as { monteur?: Monteur } | null)?.monteur;
  return Boolean(m && (m.etat === "prepa" || m.etat === "a_monter" || m.etat === "en_cours") && m.tours === 0 && Date.now() - Date.parse(m.le) < PERIME);
}

const maj = async (db: SupabaseClient, id: string, f: (m: Monteur) => Monteur) => {
  const { data: c } = await db.from("gen_creas").select("props").eq("id", id).single();
  const props = (c?.props ?? {}) as { monteur?: Monteur };
  if (!props.monteur) return null;
  const m = f(props.monteur);
  await db.from("gen_creas").update({ props: { ...props, monteur: m } }).eq("id", id);
  return m;
};

/** Rendu terminé : le monteur repasse regarder (sauf au dernier tour). */
export async function apresRendu(db: SupabaseClient, id: string) {
  await maj(db, id, (m) => (m.etat !== "en_rendu" ? m : m.fin || m.tours >= TOURS_MAX ? { ...m, etat: "fait", le: new Date().toISOString(), verdict: m.verdict ?? `Arrêté après ${TOURS_MAX} tours.` } : { ...m, etat: "a_revoir", le: new Date().toISOString() }));
}

/** Quelqu'un modifie la créa à la main : le monteur ne repasse plus dessus. */
export async function reprisALaMain(db: SupabaseClient, id: string) {
  await maj(db, id, (m) => (m.etat === "fait" ? m : { ...m, etat: "fait", le: new Date().toISOString(), verdict: "Reprise à la main." }));
}

/** La prochaine créa pour le monteur : d'abord celles à monter, puis celles à revoir. Réservée tout de suite. */
export async function prochaine(db: SupabaseClient) {
  const { data, error } = await db.from("gen_creas").select("id, props, statut, updated_at").in("statut", ["en_attente", "rendu", "gardee"]).not("props->monteur", "is", null).in("props->monteur->>etat", ["prepa", "a_monter", "a_revoir", "en_cours"]).gt("updated_at", new Date(Date.now() - 7 * 86_400_000).toISOString()).order("updated_at").limit(100);
  if (error) throw new Error(error.message);
  const rows = (data ?? []).map((r) => ({ id: r.id as string, statut: r.statut as string, m: (r.props as { monteur: Monteur }).monteur }));
  const libres = rows.filter((r) => (r.m.etat === "a_monter" && r.statut === "en_attente") || (r.m.etat === "prepa" && r.statut === "en_attente" && Date.now() - Date.parse(r.m.le) > COUPEE) || (r.m.etat === "a_revoir" && (r.statut === "rendu" || r.statut === "gardee")) || (r.m.etat === "en_cours" && Date.now() - Date.parse(r.m.le) > PERIME));
  libres.sort((a, b) => Number(b.m.etat !== "a_revoir") - Number(a.m.etat !== "a_revoir"));
  for (const r of libres) {
    const le = new Date().toISOString();
    const avant = r.m.etat === "en_cours" ? r.m.avant ?? "a_revoir" : r.m.etat === "prepa" ? "a_monter" : (r.m.etat as "a_monter" | "a_revoir");
    const m = await maj(db, r.id, (x) => (x.etat === r.m.etat && x.le === r.m.le ? { ...x, etat: "en_cours", avant, le } : x));
    if (m?.etat === "en_cours" && m.le === le) return { id: r.id, etape: avant };
  }
  return null;
}

const signer = async (db: SupabaseClient, path: string | null | undefined) => (path ? (await db.storage.from("creas").createSignedUrl(path, 3600)).data?.signedUrl ?? null : null);

type Modele = { video?: string; plans?: unknown[]; duree?: number };
/** Tout ce dont le monteur a besoin pour décider : la créa, son montage, l'original copié, les leçons des créas jetées. */
export async function contexte(db: SupabaseClient, id: string) {
  const { data: c } = await db.from("gen_creas").select("*").eq("id", id).single();
  if (!c) throw new Error("Créa introuvable.");
  const props = (c.props ?? {}) as Record<string, unknown> & { monteur?: Monteur; durees?: Record<string, number>; fidele?: Modele; meme_style?: Modele; qa?: unknown; voix?: { texte?: string }; oeuvres?: { titre: string; artiste: string; annee: string }[] };
  // La pub d'origine, pour comparer (copie fidèle, ou refaite dans le même style).
  const modele = props.fidele ?? props.meme_style;
  const [{ data: fmt }, { data: sons }, { data: app }, { data: jetees }, { data: gardees }] = await Promise.all([
    db.from("ads_formats").select("id, nom, description, recette").eq("id", c.format_id).maybeSingle(),
    db.from("ads_assets").select("id, nom, tags").eq("type", "son").contains("tags", ["musique"]).not("tags", "cs", "{muet}").not("tags", "cs", "{rejete}").order("created_at", { ascending: false }).limit(80),
    db.from("apps").select("name").eq("slug", c.app_slug).maybeSingle(),
    db.from("gen_creas").select("hook_texte, format_id, props").eq("app_slug", c.app_slug).eq("statut", "jetee").not("props->rejet", "is", null).order("updated_at", { ascending: false }).limit(15),
    db.from("gen_creas").select("hook_texte, format_id").eq("app_slug", c.app_slug).eq("statut", "gardee").order("updated_at", { ascending: false }).limit(10),
  ]);
  // Images utilisables comme fond d'un plan copié (« asset:<id> ») : les tableaux de l'app.
  const { data: images } = modele ? await db.from("ads_assets").select("id, nom, tags").eq("type", "image").contains("tags", ["tableau"]).or(`app_slug.eq.${c.app_slug},app_slug.is.null`).limit(80) : { data: [] };
  // B-roll communs (vidéos d'ambiance verticales, sans son), rangés par catégorie : « asset:<id> » en fond d'un plan.
  const { data: brs } = await db.from("ads_assets").select("id, meta").eq("type", "video").contains("tags", ["b-roll"]).limit(1000);
  const broll: Record<string, { id: string; s: number | null }[]> = {};
  for (const b of brs ?? []) { const m = (b.meta ?? {}) as { categorie?: string; secondes?: number }; (broll[m.categorie ?? "autre"] ??= []).push({ id: b.id as string, s: m.secondes ?? null }); }
  const { data: reg } = await db.from("ads_reglages").select("valeur").eq("cle", "consignes_monteur").maybeSingle();
  const consignes = ((reg?.valeur as { texte?: string } | null)?.texte ?? "").trim();
  const recipe = fmt?.recette as Recipe | undefined;
  const rp = await renderProps(db, id).catch((e: unknown) => ({ erreur: e instanceof Error ? e.message : String(e) }));
  const ok = "base" in rp ? rp : null;
  return {
    creation: {
      id: c.id, nom: c.nom, app: app?.name ?? c.app_slug, langue: c.langue, origine: c.origine, statut: c.statut,
      type_de_crea: fmt ? { id: fmt.id, nom: fmt.nom, description: (fmt as { description?: string }).description ?? null } : c.format_id,
      demande: props.monteur?.demande ?? null,
    },
    consignes_permanentes: consignes || null,
    textes: {
      accroche: c.hook_texte, histoire: props.histoire ?? null, pseudo: props.pseudo ?? null, points: props.points ?? null,
      outro: props.outro ?? "par défaut", voix_off: props.voix?.texte ?? null, reglage_texte: props.texte ?? null,
      oeuvres: (props.oeuvres ?? []).map((o, i) => ({ numero: i + 1, titre: o.titre, artiste: o.artiste, annee: o.annee })),
    },
    recette: recipe?.plans.map((p, i) => ({ index: i, style: p.style, fond: p.fond, duree: props.durees?.[i] ?? p.duree, textes: p.textes ?? {} })) ?? [],
    montage: ok ? {
      plans_de_base: ok.base.map((p, i) => ({ base: i, style: p.style, duree: p.duree, textes: p.textes })),
      montage_actuel: ok.montage ?? ok.base.map((_, i) => ({ base: i })),
      plans_finaux: ok.props.plans.map((p) => ({ style: p.style, duree: p.duree, textes: p.textes, transition: p.transition ?? "fondu" })),
      duree_totale: Math.round(ok.props.plans.reduce((s, p) => s + p.duree, 0) * 10) / 10,
      videos_demo: ok.sources.map((x) => ({ source: x.id, type: x.kind === "irl" ? "démo IRL filmée" : "screen recording", nom: x.nom, secondes: x.secondes })),
    } : { erreur: (rp as { erreur: string }).erreur },
    musique_actuelle: (sons ?? []).find((s) => s.id === c.musique)?.nom ?? c.musique,
    musiques: (sons ?? []).map((s) => ({ id: s.id, nom: s.nom })),
    images_dispo: (images ?? []).map((x) => ({ id: x.id, nom: x.nom })),
    broll_dispo: broll,
    original_copie: modele ? { plans: modele.plans, duree: modele.duree } : null,
    controle_gemini: props.qa ?? null,
    lecons: {
      jetees: (jetees ?? []).map((j) => ({ accroche: j.hook_texte, type: j.format_id, raison: (j.props as { rejet?: { raison?: string } }).rejet?.raison })),
      gardees: (gardees ?? []).map((g) => ({ accroche: g.hook_texte, type: g.format_id })),
    },
    monteur: { tours: props.monteur?.tours ?? 0, tours_max: TOURS_MAX, journal: props.monteur?.journal ?? [] },
    videos: { rendu: c.statut === "rendu" || c.statut === "gardee" ? await signer(db, c.fichier as string | null) : null, original: await signer(db, modele?.video) },
  };
}

/** Le monteur change la créa (mêmes changements que l'éditeur) : elle repart au rendu, en priorité. */
export async function monter(db: SupabaseClient, id: string, changes: Changes, note: string) {
  const out = await modifier(db, { id, changes });
  const le = new Date().toISOString();
  const m = await maj(db, id, (x) => ({ ...x, etat: out.change ? "en_rendu" : x.etat, tours: out.change ? x.tours + 1 : x.tours, le, journal: [...x.journal, { le, tour: out.change ? x.tours + 1 : x.tours, note: note.slice(0, 500) }].slice(-12) }));
  if (out.change) await db.from("gen_creas").update({ updated_at: PRIORITE() }).eq("id", id);
  return { ...out, monteur: m };
}

/** Le monteur a fini (montage bon, ou rien de plus à faire) : la créa reste « à valider » pour Max et Adrien. */
export async function conclure(db: SupabaseClient, id: string, verdict: string) {
  const le = new Date().toISOString();
  return maj(db, id, (x) => ({ ...x, etat: x.etat === "en_rendu" ? "en_rendu" : "fait", fin: true, le, verdict: verdict.slice(0, 500), journal: [...x.journal, { le, tour: x.tours, note: verdict.slice(0, 500) }].slice(-12) }));
}

/** Fin de session du monteur : une créa restée « en cours » (session coupée, rien décidé) est rendue telle quelle. */
export async function liberer(db: SupabaseClient, id: string, raison: string) {
  return maj(db, id, (x) => (x.etat !== "en_cours" ? x : x.avant === "a_monter" && x.tours === 0 ? { ...x, etat: "fait", le: new Date().toISOString(), verdict: `Montage de base gardé (${raison}).` } : { ...x, etat: "fait", le: new Date().toISOString(), verdict: x.verdict ?? raison }));
}

/** Max ou Adrien demande quelque chose au monteur sur une créa déjà rendue : elle repasse dans sa file, avec 4 nouveaux tours. */
export async function demander(db: SupabaseClient, id: string, texte: string, who: string) {
  if (!(await monteurActif(db))) throw new Error("Le monteur n'est pas branché (Railway).");
  const { data: c } = await db.from("gen_creas").select("statut, props").eq("id", id).single();
  if (!c) throw new Error("Créa introuvable.");
  if (!["rendu", "gardee", "en_attente"].includes(c.statut as string)) throw new Error("Cette créa ne se modifie plus.");
  const props = (c.props ?? {}) as { monteur?: Monteur };
  const avant = props.monteur;
  const le = new Date().toISOString();
  // Il travaille déjà dessus : la demande s'ajoute, il la verra à son prochain tour.
  if (avant && (avant.etat === "en_cours" || avant.etat === "en_rendu")) {
    const m2: Monteur = { ...avant, fin: false, tours: Math.min(avant.tours, 1), demande: `Demande de ${who} : ${texte.slice(0, 600)}\n${avant.demande ?? ""}`.slice(0, 1500), journal: [...(avant.journal ?? []), { le, tour: avant.tours, note: `${who} : ${texte.slice(0, 300)}` }].slice(-12) };
    await db.from("gen_creas").update({ props: { ...props, monteur: m2 } }).eq("id", id);
    return m2;
  }
  const m: Monteur = { etat: "a_revoir", tours: 0, demande: `Demande de ${who} : ${texte.slice(0, 600)}${avant?.demande ? `\nDemande d'origine : ${avant.demande}` : ""}`, le, journal: [...(avant?.journal ?? []), { le, tour: 0, note: `${who} : ${texte.slice(0, 300)}` }].slice(-12) };
  await db.from("gen_creas").update({ props: { ...props, monteur: m } }).eq("id", id);
  return m;
}
