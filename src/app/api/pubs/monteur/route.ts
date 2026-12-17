import { NextResponse, type NextRequest } from "next/server";
import { adminDb } from "@/lib/sync/admin";
import { checkWorker, launchRender } from "@/lib/pubs/recording";
import { conclure, contexte, liberer, monter, prochaine, signeDeVie } from "@/lib/gen/monteur";
import type { Changes } from "@/lib/gen/edit";

export const maxDuration = 300;

/**
 * Appelée par le monteur Claude Code (serveur de montage, Railway), avec le secret du serveur.
 * Il ne peut toucher qu'à la créa qu'il a réservée (état « en_cours »), par les mêmes changements que l'éditeur.
 */
export async function POST(request: NextRequest) {
  if (!checkWorker(request.headers.get("x-worker-secret"))) return NextResponse.json({ error: "Refusé." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { action?: string; id?: string; changes?: Changes; note?: string };
  const db = adminDb();
  const id = typeof body.id === "string" && /^[0-9a-f-]{36}$/.test(body.id) ? body.id : null;
  try {
    if (body.action === "suivante") {
      await signeDeVie(db);
      return NextResponse.json((await prochaine(db)) ?? { rien: true });
    }
    if (!id) return NextResponse.json({ error: "Créa manquante." }, { status: 400 });
    const { data: c } = await db.from("gen_creas").select("props").eq("id", id).maybeSingle();
    const etat = (c?.props as { monteur?: { etat?: string } } | null)?.monteur?.etat;
    if (body.action === "fin") return NextResponse.json({ monteur: await liberer(db, id, (body.note ?? "session terminée").slice(0, 200)) });
    if (etat !== "en_cours" && !(body.action === "conclure" && etat === "en_rendu")) return NextResponse.json({ error: "Cette créa n'est pas réservée par le monteur." }, { status: 409 });
    if (body.action === "contexte") return NextResponse.json(await contexte(db, id));
    if (body.action === "monter" && body.changes && typeof body.changes === "object") {
      const out = await monter(db, id, body.changes, String(body.note ?? ""));
      if (out.change) await launchRender(db, { who: "monteur" }).catch(() => null);
      return NextResponse.json(out);
    }
    if (body.action === "conclure") {
      const m = await conclure(db, id, String(body.note ?? "Montage validé."));
      await launchRender(db, { who: "monteur" }).catch(() => null);
      return NextResponse.json({ monteur: m });
    }
    return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
