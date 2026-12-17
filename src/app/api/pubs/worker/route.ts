import { after, NextResponse, type NextRequest } from "next/server";
import { executerGeneration, prochaineGeneration } from "@/lib/gen/generation";
import { veoEnFile } from "@/lib/pubs/veo-file";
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
  const job = await takeRenderJob(db);
  return NextResponse.json(job ?? { rien: true });
}
