import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cheminCoupes, lireCoupes, type Coupes } from "@/lib/gen/coupes";

/** Un fichier JSON du stockage « creas », ou rien. */
export async function lireJson(db: SupabaseClient, chemin: string): Promise<unknown> {
  const { data } = await db.storage.from("creas").download(chemin);
  if (!data) return null;
  try { return JSON.parse(await data.text()) as unknown; } catch { return null; }
}

/** Les coupes d'une pub : déjà mesurées, ou demandées au serveur de montage (Vercel n'a pas ffmpeg). */
export async function coupesDe(db: SupabaseClient, veille: string, video: string, who: string): Promise<Coupes> {
  const deja = lireCoupes(await lireJson(db, cheminCoupes(veille)));
  if (deja) return deja;
  const { data: job, error } = await db.from("ads_jobs").insert({ kind: "coupes", statut: "file", langues: [], token_hash: "-", created_by: who, resultat: { veille, video } }).select("id").single();
  if (error || !job) throw new Error(error?.message ?? "Mesure des coupes impossible.");
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 4000));
    const { data: j } = await db.from("ads_jobs").select("statut, erreur").eq("id", job.id).single();
    if (j?.statut === "erreur") throw new Error(`Mesure des coupes : ${j.erreur ?? "échec"}`);
    if (j?.statut === "fini") {
      const c = lireCoupes(await lireJson(db, cheminCoupes(veille)));
      if (c) return c;
      throw new Error("Mesure des coupes illisible, relance.");
    }
  }
  await db.from("ads_jobs").update({ statut: "annule", updated_at: new Date().toISOString() }).eq("id", job.id).in("statut", ["file", "en_cours"]);
  throw new Error("Le serveur de montage n'a pas répondu à temps, relance dans une minute.");
}

/** Pour le serveur de montage : la prochaine pub à mesurer, avec un lien pour la lire et un lien pour déposer le résultat. */
export async function coupesEnFile(db: SupabaseClient): Promise<{ id: string; source: string; envoi: string } | null> {
  const { data: j } = await db.from("ads_jobs").select("id, resultat").eq("kind", "coupes").eq("statut", "file").order("created_at").limit(1).maybeSingle();
  if (!j) return null;
  const { data: pris } = await db.from("ads_jobs").update({ statut: "en_cours", updated_at: new Date().toISOString() }).eq("id", j.id).eq("statut", "file").select("id");
  if (!pris?.length) return null;
  const { veille, video } = (j.resultat ?? {}) as { veille?: string; video?: string };
  const [src, up] = veille && video?.startsWith("veille/")
    ? await Promise.all([db.storage.from("creas").createSignedUrl(video, 900), db.storage.from("creas").createSignedUploadUrl(cheminCoupes(veille), { upsert: true })])
    : [];
  if (src?.data?.signedUrl && up?.data?.signedUrl) return { id: j.id as string, source: src.data.signedUrl, envoi: up.data.signedUrl };
  await coupesRecues(db, j.id as string, (src?.error ?? up?.error)?.message ?? "vidéo introuvable");
  return null;
}

/** Le serveur de montage a fini (ou échoué). */
export async function coupesRecues(db: SupabaseClient, id: string, erreur?: string) {
  await db.from("ads_jobs").update({ statut: erreur ? "erreur" : "fini", erreur: erreur?.slice(0, 300) ?? null, updated_at: new Date().toISOString() }).eq("id", id).eq("kind", "coupes").eq("statut", "en_cours");
}
