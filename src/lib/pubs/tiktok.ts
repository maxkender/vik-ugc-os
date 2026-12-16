import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { guessLang } from "@/lib/pubs/lang";

/**
 * Bibliothèque TikTok : les « Top Ads » du Creative Center, lus par Apify (APIFY_TOKEN), en lecture seule.
 * Et les comptes TikTok Ads de Vik Studios, en lecture seule (TIKTOK_ACCESS_TOKEN). Rien n'est jamais créé chez TikTok.
 */
const ACTOR = "azzouzana~tiktok-creative-center-top-ads-scraper";
const apify = () => (process.env.APIFY_TOKEN ?? "").trim();
export const PAYS_TT = ["US", "GB", "FR", "DE", "ES", "IT", "NL", "SE", "PL", "CA", "AU", "BR", "MX", "JP", "KR"] as const;
export const TRI_TT = { for_you: "Pour toi", impression: "Impressions", ctr: "CTR", cvr: "Conversion", like: "Likes", play_6s_rate: "Vues 6 s" } as const;

export type TikAd = {
  id: string; annonceur: string; titre: string; video: string | null; cover: string | null; duree: number | null;
  ctr: number | null; cvr: number | null; likes: number | null; commentaires: number | null; partages: number | null; impressions: number | null;
  secteur: string | null; objectif: string | null; pays: string; lien: string | null;
};

type Obj = Record<string, unknown>;
const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);
const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const OBJ: Record<string, string> = { campaign_objective_app_install: "Installations", campaign_objective_conversion: "Conversions", campaign_objective_traffic: "Trafic", campaign_objective_reach: "Portée", campaign_objective_video_view: "Vues", campaign_objective_engagement: "Engagement", campaign_objective_lead_generation: "Prospects", campaign_objective_product_sales: "Ventes" };
const url = (v: unknown) => (typeof v === "string" && v.startsWith("https://") ? v : null);

export async function searchTiktok(q: { terms?: string; pays?: string; periode?: string; tri?: string }): Promise<{ ads: TikAd[] }> {
  if (!apify()) throw new Error("Bibliothèque TikTok non branchée (APIFY_TOKEN).");
  const pays = PAYS_TT.includes(q.pays as (typeof PAYS_TT)[number]) ? q.pays! : "US";
  const input: Obj = {
    countryCode: pays,
    period: ["7", "30", "180"].includes(q.periode ?? "") ? q.periode : "30",
    orderBy: q.tri && q.tri in TRI_TT ? q.tri : "for_you",
    maxItems: 60,
    extractDetails: true,
  };
  if (q.terms?.trim()) input.keyword = q.terms.trim().slice(0, 80);
  const res = await fetch(`https://api.apify.com/v2/acts/${ACTOR}/run-sync-get-dataset-items?timeout=240`, {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apify()}` },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(res.status === 401 ? "Apify : jeton refusé (APIFY_TOKEN)." : `Apify : réponse ${res.status} ${t.slice(0, 160)}`);
  }
  const items = (await res.json().catch(() => [])) as Obj[];
  const ads: TikAd[] = [];
  for (const it of Array.isArray(items) ? items : []) {
    const id = s(it.adId) ?? s(it.id) ?? (typeof it.adId === "number" ? String(it.adId) : null);
    if (!id) continue;
    ads.push({
      id, annonceur: s(it.brandName) ?? s(it.advertiserName) ?? "Annonceur masqué", titre: s(it.adTitle) ?? s(it.title) ?? "",
      video: url(it.videoUrl720p) ?? url(it.videoUrl540p) ?? url(it.videoUrl360p) ?? url(it.videoUrl), cover: url(it.coverUrl), duree: n(it.durationSec) ?? n(it.duration),
      ctr: n(it.ctr), cvr: n(it.cvr), likes: n(it.likes), commentaires: n(it.comments), partages: n(it.shares), impressions: n(it.impressions),
      secteur: s(it.industryName) ?? s(it.industry), objectif: OBJ[String(it.objectiveKey)] ?? s(it.objective), pays, lien: url(it.creativeCenterUrl) ?? url(it.detailUrl) ?? url(it.landingPageUrl),
    });
  }
  return { ads };
}

async function copie(db: SupabaseClient, src: string | null, path: string, attendu: string) {
  if (!src) return null;
  const r = await fetch(src, { cache: "no-store" }).catch(() => null);
  const type = r?.headers.get("content-type") ?? "";
  if (!r?.ok || !type.startsWith(attendu)) return null;
  const { error } = await db.storage.from("creas").upload(path, Buffer.from(await r.arrayBuffer()), { contentType: type, upsert: true });
  return error ? null : path;
}

/** Garde une pub TikTok dans la veille : les liens TikTok expirent, on copie la vidéo dans le stockage de l'OS. */
export async function keepTiktok(db: SupabaseClient, ad: TikAd, opts: { statut: string; app_slug: string | null; who: string }) {
  const id = `tt_${ad.id.replace(/[^\w-]/g, "").slice(0, 60)}`;
  const video = await copie(db, ad.video, `veille/${id}.mp4`, "video/");
  const cover = video ? null : await copie(db, ad.cover, `veille/${id}.jpg`, "image/");
  const today = new Date().toISOString().slice(0, 10);
  const row = {
    id, page_id: `tiktok:${ad.annonceur}`.slice(0, 120), page_name: ad.annonceur, texte: ad.titre, titre: null, debut: today, fin: null, jours: null, active: true,
    plateformes: ["tiktok"], langues: [], portee: ad.impressions, variantes: 1, fichier: video ?? cover, video_url: null, logo: null,
    media: video || ad.video ? "video" : "image", langue: guessLang(ad.titre, []) || null, source: "tiktok", statut: opts.statut, app_slug: opts.app_slug, created_by: opts.who,
    notes: [ad.secteur, ad.objectif, ad.ctr != null ? `CTR ${(ad.ctr > 1 ? ad.ctr : ad.ctr * 100).toFixed(1)} %` : null, ad.likes != null ? `${ad.likes} likes` : null, `Top Ads ${ad.pays}`].filter(Boolean).join(" · "),
  };
  const { error } = await db.from("ads_veille").upsert(row);
  if (error) throw new Error(error.message);
  return row;
}

// ------------------------------------------------------------------ comptes TikTok Ads (lecture seule)
const tiktokToken = () => (process.env.TIKTOK_ACCESS_TOKEN ?? "").trim();
const advertisers = () => (process.env.TIKTOK_ADVERTISER_IDS ?? "7675679952181493778").split(/[,\s]+/).filter((x) => /^\d+$/.test(x));
export const tiktokAdsReady = () => Boolean(tiktokToken());
export type TikCampagne = { advertiser: string; id: string; nom: string; depense: number; impressions: number; clics: number; conversions: number };

/** Les campagnes des 7 derniers jours, par compte. Lecture seule (rapport intégré de l'API Business). */
export async function tiktokCampagnes(): Promise<TikCampagne[]> {
  if (!tiktokToken()) throw new Error("Comptes TikTok Ads non branchés (TIKTOK_ACCESS_TOKEN).");
  const fin = new Date();
  const debut = new Date(Date.now() - 6 * 864e5);
  const d = (x: Date) => x.toISOString().slice(0, 10);
  const out: TikCampagne[] = [];
  for (const adv of advertisers()) {
    const p = new URLSearchParams({
      advertiser_id: adv, report_type: "BASIC", data_level: "AUCTION_CAMPAIGN", dimensions: JSON.stringify(["campaign_id"]),
      metrics: JSON.stringify(["campaign_name", "spend", "impressions", "clicks", "conversion"]), start_date: d(debut), end_date: d(fin), page_size: "200",
    });
    const res = await fetch(`https://business-api.tiktok.com/open_api/v1.3/report/integrated/get/?${p}`, { cache: "no-store", headers: { "Access-Token": tiktokToken() } });
    const body = (await res.json().catch(() => ({}))) as { code?: number; message?: string; data?: { list?: { dimensions: Obj; metrics: Obj }[] } };
    if (!res.ok || body.code) throw new Error(`TikTok : ${body.message ?? `réponse ${res.status}`}`.slice(0, 200));
    for (const r of body.data?.list ?? []) {
      out.push({
        advertiser: adv, id: String(r.dimensions.campaign_id ?? ""), nom: s(r.metrics.campaign_name) ?? "?",
        depense: n(r.metrics.spend) ?? 0, impressions: n(r.metrics.impressions) ?? 0, clics: n(r.metrics.clicks) ?? 0, conversions: n(r.metrics.conversion) ?? 0,
      });
    }
  }
  return out.sort((a, b) => b.depense - a.depense);
}
