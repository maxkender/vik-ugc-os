import { NextResponse, type NextRequest } from "next/server";
import { keepTiktok, searchTiktok, tiktokAdsReady, tiktokCampagnes, type TikAd } from "@/lib/pubs/tiktok";
import { adminDb } from "@/lib/sync/admin";
import { requireMember } from "@/lib/sync/guard";
import { supabaseServer } from "@/lib/supabase/server";

export const maxDuration = 300;

/** Bibliothèque TikTok et comptes TikTok Ads : lecture seule chez TikTok. Seule la veille de l'OS est écrite. */
export async function GET() {
  const denied = await requireMember();
  if (denied) return denied;
  return NextResponse.json({ apify: Boolean(process.env.APIFY_TOKEN?.trim()), tiktok_ads: tiktokAdsReady() });
}

export async function POST(request: NextRequest) {
  const denied = await requireMember();
  if (denied) return denied;
  const b = (await request.json().catch(() => ({}))) as { action?: string; terms?: string; pays?: string; periode?: string; tri?: string; ad?: TikAd; statut?: string; app?: string | null };
  try {
    if (b.action === "tiktok") return NextResponse.json(await searchTiktok(b));
    if (b.action === "campagnes") return NextResponse.json({ campagnes: await tiktokCampagnes() });
    if (b.action === "garder" && b.ad?.id && ["a_recreer", "inspiration"].includes(b.statut ?? "")) {
      const { data } = await (await supabaseServer()).auth.getUser();
      const { data: me } = await adminDb().from("profiles").select("short").eq("id", data.user!.id).maybeSingle();
      return NextResponse.json({ ok: true, row: await keepTiktok(adminDb(), b.ad, { statut: b.statut!, app_slug: b.app ?? null, who: me?.short ?? "?" }) });
    }
    return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
