import { NextResponse, type NextRequest } from "next/server";
import { adminDb } from "@/lib/sync/admin";
import { languesDeLaSemaine, launchRecording } from "@/lib/pubs/recording";

export const maxDuration = 60;

/**
 * Appelé par Vercel Cron une fois par semaine (voir vercel.json), protégé par CRON_SECRET.
 * Lance les enregistrements d'Artura sur un Mac de GitHub (gratuit : le dépôt est public).
 * Les vidéos arrivent dans les assets, puis sont découpées en passages par le serveur de montage.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }
  const db = adminDb();
  // Pas deux fois la même semaine (relance du cron, ou lancement à la main il y a moins de 5 jours).
  const { data: recent } = await db.from("ads_jobs").select("id").eq("kind", "enregistrement").neq("statut", "erreur").gt("created_at", new Date(Date.now() - 5 * 86400_000).toISOString()).limit(1);
  if (recent?.length) return NextResponse.json({ skipped: true, reason: "Déjà filmé cette semaine." });
  const semaine = Math.floor(Date.now() / (7 * 86400_000));
  return NextResponse.json(await launchRecording(db, { langues: languesDeLaSemaine(semaine), who: "auto", graine: semaine }));
}
