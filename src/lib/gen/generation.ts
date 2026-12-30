import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { prepare } from "@/lib/gen/plan";
import { launchRender } from "@/lib/pubs/recording";

/** Ce qu'on demande à une génération (Créer, Depuis un type, D'après une pub, Copie fidèle). */
export type DemandeGen = { action?: string; app?: string; format?: string; langue?: string; n?: number; fonds?: string; musique?: string; voix?: string; texte?: string; origine?: string; veille?: string; son?: string; reaction?: string; reaction_tags?: string[]; crea?: string; /** Même style : la scène du début choisie. */ scene?: string; exemple?: string; plans?: string; reglage?: Record<string, unknown>; explainer?: { perso?: string; style?: string } };

export const GENERATIONS = ["preparer", "brief", "recreer", "recreer_fidele", "recreer_style"];
export const titreGeneration = (b: DemandeGen) => {
  const quoi = b.action === "son_lien" ? "Son d'un lien" : b.action === "recreer_fidele" ? "Copie fidèle" : b.action === "recreer_style" ? "Même style" : b.action === "recreer" ? "D'après une pub" : b.action === "preparer" ? `Format ${b.format ?? ""}`.trim() : "Décrire";
  const t = b.texte?.trim().replace(/\s+/g, " ").slice(0, 60);
  return [quoi, t].filter(Boolean).join(" : ");
};
/** Une génération annulée : ses créas déjà écrites sont jetées (sans leçon pour le monteur). */
export async function jeterDuJob(db: SupabaseClient, job: string) {
  await db.from("gen_creas").update({ statut: "jetee", updated_at: new Date().toISOString() }).eq("props->>job", job).in("statut", ["en_attente", "erreur", "rendu"]);
}

/** La génération elle-même : créas écrites (marquées dès l'insertion), origine, monteur. */
export async function generer(db: SupabaseClient, body: DemandeGen, who: string, jobId?: string): Promise<{ creas?: { id: string }[]; reponse?: string } | null> {
  // Le rendu part tout seul sur GitHub ; s'il ne peut pas partir, les créas restent en attente.
  // Chaque créa retient sa façon d'être créée (pages Créer et filtres de la bibliothèque).
  const tag = async <T extends { creas?: unknown }>(out: T, origine: string): Promise<T> => {
    const ids = Array.isArray(out.creas) ? (out.creas as { id?: string }[]).map((c) => c.id).filter((x): x is string => Boolean(x)) : [];
    if (ids.length) await db.from("gen_creas").update({ origine }).in("id", ids);
    return out;
  };
  // Les nouvelles créas (pas les traductions, itérations ou variantes) sont montées par Claude Code s'il est branché.
  const confier = async <T extends { creas?: unknown }>(out: T, demande?: string): Promise<T> => {
    const ids = Array.isArray(out.creas) ? (out.creas as { id?: string }[]).map((c) => c.id).filter((x): x is string => Boolean(x)) : [];
    await (await import("@/lib/gen/monteur")).confierAuMonteur(db, ids, demande).catch((e) => console.error("monteur", e));
    return out;
  };
  // Marque posée dès l'insertion : si la requête est coupée (300 s), la créa garde son origine et le monteur la reprend.
  const marque = async (origine: string, demande?: string, monteur = true) => ({ origine, job: jobId, monteur: monteur ? await (await import("@/lib/gen/monteur")).marqueMonteur(db, demande).catch(() => undefined) : undefined });
    if (body.action === "preparer" && body.app && body.format && body.langue) return await confier(await tag(await prepare(db, { app: body.app, format: body.format, langue: body.langue, n: Number(body.n) || 5, who, fonds: body.fonds, musique: body.musique || undefined, voix: body.voix || undefined, son: body.son || undefined, reaction: body.reaction || undefined, reaction_tags: Array.isArray(body.reaction_tags) ? body.reaction_tags.map(String) : undefined, consigne: body.texte?.trim().slice(0, 800) || undefined, texte: body.reglage && typeof body.reglage === "object" ? (await import("@/lib/gen/edit")).nettoyerTexte(body.reglage) : undefined, marque: await marque("format", body.texte), ...(body.explainer && typeof body.explainer === "object" ? { explainer: { perso: typeof body.explainer.perso === "string" ? body.explainer.perso.slice(0, 400) : undefined, style: typeof body.explainer.style === "string" ? body.explainer.style.slice(0, 600) : undefined } } : {}) }), "format"), body.texte);
    // Une idée avec une pub d'exemple (lien) : la pub est importée puis reprise (« D'après une pub »), avec la musique et les plans demandés.
    const plans = body.plans?.trim() ? `\nPlans voulus, dans l'ordre :\n${body.plans.trim().slice(0, 1200)}` : "";
    if (body.action === "brief" && body.app && body.exemple?.trim()) {
      const veille = await (await import("@/lib/pubs/pub-lien")).pubDepuisLien(db, { lien: body.exemple.trim(), app: body.app, who });
      const consigne = `${body.texte?.trim() ?? ""}${plans}`.trim().slice(0, 1600) || undefined;
      const origine = body.origine === "idee" ? "idee" : "exemple";
      return await confier(await tag(await (await import("@/lib/gen/brief")).recreate(db, { veille, app: body.app, who, langue: body.langue, consigne, musique: body.musique || undefined, marque: await marque(origine, consigne) }), origine), ["D'après la pub d'exemple : reprendre son idée et sa mécanique, avec notre propre montage.", consigne].filter(Boolean).join(" "));
    }
    if (body.action === "brief" && body.app && (body.texte?.trim() || plans)) {
      const texte = `${body.texte?.trim() ?? ""}${plans}`.trim().slice(0, 2000);
      return await confier(await tag(await (await import("@/lib/gen/brief")).brief(db, { app: body.app, texte, who, langue: body.langue, force: body.musique ? { son: body.musique } : undefined, marque: await marque(body.origine === "idee" ? "idee" : "nouveau", texte) }), body.origine === "idee" ? "idee" : "nouveau"), texte);
    }
    if (body.action === "recreer_fidele" && body.veille && body.app) return await tag(await (await import("@/lib/gen/brief")).recreerFidele(db, { veille: body.veille, app: body.app, who, langue: body.langue, consigne: body.texte?.trim().slice(0, 400), marque: await marque("fidele", undefined, false) }), "fidele");
    // Même style : la scène du début est déjà tournée et choisie ; rien n'est confié au monteur, le montage suit le rythme de la pub.
    if (body.action === "recreer_style" && body.veille && body.app && body.scene) return await tag(await (await import("@/lib/gen/style")).recreerStyle(db, { veille: body.veille, scene: body.scene, app: body.app, who, langue: body.langue, marque: await marque("exemple", undefined, false) }), "exemple");
    if (body.action === "recreer" && body.veille && body.app) return await confier(await tag(await (await import("@/lib/gen/brief")).recreate(db, { veille: body.veille, app: body.app, who, langue: body.langue, consigne: body.texte?.trim().slice(0, 400), musique: body.musique || undefined, marque: await marque("exemple", ["D'après une pub concurrente : reprendre son idée et sa mécanique, avec notre propre montage.", body.texte].filter(Boolean).join(" ")) }), "exemple"), ["D'après une pub concurrente : reprendre son idée et sa mécanique, avec notre propre montage.", body.texte].filter(Boolean).join(" "));
    // Son pris d'un lien TikTok / Insta, posé sur une créa (qui repart au rendu avec lui).
    if (body.action === "son_lien" && body.texte?.trim()) {
      const { son } = await (await import("@/lib/gen/son-lien")).sonDepuisLien(db, { lien: body.texte.trim(), who });
      if (body.crea && /^[0-9a-f-]{36}$/.test(body.crea)) {
        await db.from("gen_creas").update({ musique: son.id, statut: "en_attente", erreur: null, rendu_job: null, rendu_claim: null, updated_at: new Date().toISOString() }).eq("id", body.crea).neq("statut", "jetee");
        return { creas: [{ id: body.crea }], reponse: `Son ajouté : ${son.nom}` };
      }
      return { creas: [], reponse: `Son ajouté : ${son.nom}` };
    }
    return null;
}

/** Une génération en fond, du début à la fin : créas, annulation, rendu, et le job mis à jour. */
export async function executerGeneration(db: SupabaseClient, body: DemandeGen, who: string, id: string) {
  const titre = titreGeneration(body);
  const fin = (statut: string, resultat: object, erreur: string | null = null) => db.from("ads_jobs").update({ statut, resultat: { titre, action: body.action, ...resultat }, erreur, updated_at: new Date().toISOString() }).eq("id", id).eq("statut", "en_cours");
  try {
    const out = await generer(db, body, who, id);
    if (!out) return void (await fin("erreur", {}, "Demande incomplète."));
    const { data: j } = await db.from("ads_jobs").select("statut").eq("id", id).single();
    if (j?.statut === "annule") return void (await jeterDuJob(db, id));
    const rendu = await launchRender(db, { who }).then(() => null, (e: unknown) => (e instanceof Error ? e.message : String(e)));
    await fin("fini", { reponse: out.reponse ?? null, creas: (out.creas ?? []).map((c) => c.id), rendu });
  } catch (e) {
    await fin("erreur", {}, (e instanceof Error ? e.message : String(e)).slice(0, 500));
  }
}

/** Les générations mises en file (statut « file ») : lancées au passage du serveur de montage. */
export async function prochaineGeneration(db: SupabaseClient) {
  const { data } = await db.from("ads_jobs").select("id, resultat, created_by").eq("kind", "generation").eq("statut", "file").order("created_at").limit(1);
  const j = data?.[0];
  if (!j) return null;
  const { data: pris } = await db.from("ads_jobs").update({ statut: "en_cours", created_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", j.id).eq("statut", "file").select("id");
  if (!pris?.length) return null;
  const demande = ((j.resultat as { demande?: DemandeGen } | null)?.demande ?? {}) as DemandeGen;
  return { id: j.id as string, demande, who: (j.created_by as string | null) ?? "?" };
}
