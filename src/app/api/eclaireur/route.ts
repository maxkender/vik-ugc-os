import { NextResponse, type NextRequest } from "next/server";
import { ajouterFormat, versVeille } from "@/lib/pubs/eclaireur";
import { adminDb } from "@/lib/sync/admin";
import { requireMember } from "@/lib/sync/guard";
import { supabaseServer } from "@/lib/supabase/server";

export const maxDuration = 300;

/** Éclaireur de formats, à la demande. Lecture seule chez Meta et TikTok : rien n'y est publié. */
export async function POST(request: NextRequest) {
  const denied = await requireMember();
  if (denied) return denied;
  const b = (await request.json().catch(() => ({}))) as { action?: string; id?: string; sources?: string[]; terms?: string };
  const { data } = await (await supabaseServer()).auth.getUser();
  const db = adminDb();
  const { data: me } = await db.from("profiles").select("short").eq("id", data.user!.id).maybeSingle();
  const who = me?.short ?? "?";
  const now = () => new Date().toISOString();
  try {
    if (b.action === "chercher") {
      const { data: encours } = await db.from("ads_jobs").select("id").eq("kind", "eclaireur").in("statut", ["file", "en_cours"]).gt("updated_at", new Date(Date.now() - 6 * 60_000).toISOString()).limit(1);
      if (encours?.length) return NextResponse.json({ error: "Une recherche est déjà en cours." }, { status: 409 });
      const sources = (b.sources ?? ["facebook", "tiktok"]).filter((s) => ["facebook", "tiktok"].includes(s));
      const terms = b.terms?.trim().slice(0, 80) || undefined;
      // Mise en file : le serveur de montage la lance (/api/pubs/worker), elle tourne même page fermée.
      const { data: job, error } = await db.from("ads_jobs").insert({ kind: "eclaireur", statut: "file", token_hash: crypto.randomUUID(), created_by: who, resultat: { sources, terms: terms ?? null } }).select("id").single();
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true, job: job.id });
    }
    if (!b.id) return NextResponse.json({ error: "Pub manquante." }, { status: 400 });
    if (b.action === "ajouter") return NextResponse.json({ ok: true, format: await ajouterFormat(db, b.id, who) });
    if (b.action === "veille") return NextResponse.json({ ok: true, veille: await versVeille(db, b.id, who) });
    if (b.action === "ecarter" || b.action === "reanalyser") {
      await db.from("ads_eclaireur").update({ statut: b.action === "ecarter" ? "ecarte" : "a_analyser", erreur: null, updated_at: now() }).eq("id", b.id);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
