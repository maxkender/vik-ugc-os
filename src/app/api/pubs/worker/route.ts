import { after, NextResponse, type NextRequest } from "next/server";
import { executerGeneration, prochaineGeneration } from "@/lib/gen/generation";
import { veoEnFile } from "@/lib/pubs/veo-file";
import { pubLienEnFile } from "@/lib/pubs/pub-lien";
import { analyser, analyserSuivante, executerRecherche, rechercheEnFile } from "@/lib/pubs/eclaireur";
import { adminDb } from "@/lib/sync/admin";
import { checkWorker, takeRenderJob } from "@/lib/pubs/recording";

export const maxDuration = 300;

/** Appelée par le serveur de montage (Railway) toutes les quelques secondes : y a-t-il un rendu à faire ? */
export async function POST(request: NextRequest) {
  if (!checkWorker(request.headers.get("x-worker-secret"))) return NextResponse.json({ error: "Refusé." }, { status: 401 });
  const db = adminDb();
  await veoEnFile(db);
  // Une génération mise en file (depuis la base, sans session) : lancée ici, en fond.
  const gen = await prochaineGeneration(db).catch(() => null);
  if (gen) after(() => executerGeneration(db, gen.demande, gen.who, gen.id));
  // Éclaireur de formats : les pubs ramenées par une recherche sont analysées une à une, en fond.
  const lien = await pubLienEnFile(db).catch(() => null);
  if (lien) after(lien);
  const rech = await rechercheEnFile(db).catch(() => null);
  if (rech) after(() => executerRecherche(db, rech));
  const ecl = await analyserSuivante(db).catch(() => null);
  if (ecl) after(() => analyser(db, ecl));
  const job = await takeRenderJob(db);
  return NextResponse.json(job ?? { rien: true });
}
