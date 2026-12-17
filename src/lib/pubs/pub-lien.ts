import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { actor } from "@/lib/gen/son-lien";
import { guessLang } from "@/lib/pubs/lang";

/**
 * Une pub d'exemple donnée par son lien (bibliothèque Facebook, vidéo TikTok, Reel Instagram), via Apify (lecture seule) :
 * copiée dans le stockage de l'OS et rangée dans la veille, d'où « D'après une pub » la reprend.
 */
type Obj = Record<string, unknown>;
const o = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const url = (...v: unknown[]) => (v.find((x) => typeof x === "string" && x.startsWith("https://")) as string | undefined) ?? null;
const s = (...v: unknown[]) => (v.find((x) => typeof x === "string" && x.trim()) as string | undefined)?.trim() ?? "";

export async function pubDepuisLien(db: SupabaseClient, q: { lien: string; app: string | null; who: string }): Promise<string> {
  const lien = q.lien.trim();
  let id = "", page = "", texte = "", video: string | null = null, image: string | null = null, source = "manuel", plateformes: string[] = [];
  let jours: number | null = null, variantes = 1, debut: string | null = null;

  const fb = /facebook\.com\/ads\/library\/?\?(?:.*&)?id=(\d+)/.exec(lien);
  if (fb) {
    id = fb[1];
    source = "recherche";
    const items = await actor("apify~facebook-ads-scraper", { startUrls: [{ url: `https://www.facebook.com/ads/library/?id=${id}` }], resultsLimit: 1, isDetailsPerAd: true, onlyTotal: false });
    const it = items.find((x) => String(x.adArchiveID ?? x.adArchiveId ?? x.ad_archive_id ?? "") === id) ?? items[0];
    if (!it) throw new Error("Pub Facebook introuvable (lien de la bibliothèque publicitaire ?).");
    const sn = o(it.snapshot);
    const card = o((sn.cards as unknown[])?.[0]), img = o((sn.images as unknown[])?.[0]), vid = o((sn.videos as unknown[])?.[0]);
    page = s(sn.pageName, it.pageName);
    texte = [s(sn.title, card.title), s(o(sn.body).text, card.body)].filter(Boolean).join("\n");
    video = url(vid.videoHdUrl, vid.video_hd_url, vid.videoSdUrl, vid.video_sd_url, card.videoHdUrl, card.videoSdUrl);
    image = url(img.originalImageUrl, img.resizedImageUrl, card.originalImageUrl, card.resizedImageUrl, vid.videoPreviewImageUrl, card.videoPreviewImageUrl);
    plateformes = (Array.isArray(it.publisherPlatform) ? it.publisherPlatform : []).map((x) => String(x).toLowerCase());
    const start = it.startDateFormatted ? new Date(String(it.startDateFormatted)).getTime() : NaN;
    if (Number.isFinite(start)) { debut = new Date(start).toISOString().slice(0, 10); jours = Math.max(0, Math.round((Date.now() - start) / 864e5)); }
    variantes = Number(it.collationCount) || 1;
  } else if (/^https:\/\/([a-z]+\.)?tiktok\.com\//.test(lien)) {
    source = "tiktok";
    plateformes = ["tiktok"];
    const items = await actor("clockworks~tiktok-scraper", { postURLs: [lien], resultsPerPage: 1, shouldDownloadVideos: true, shouldDownloadCovers: true });
    const it = items[0];
    if (!it) throw new Error("Vidéo TikTok introuvable (compte privé ?).");
    const vm = o(it.videoMeta);
    id = `tt_${s(it.id, String(it.id ?? "")).replace(/[^\w-]/g, "").slice(0, 60) || crypto.randomUUID().slice(0, 12)}`;
    page = s(o(it.authorMeta).nickName, o(it.authorMeta).name);
    texte = s(it.text);
    video = url(...(Array.isArray(it.mediaUrls) ? it.mediaUrls : []), vm.downloadAddr, vm.playAddr);
    image = url(vm.coverUrl, vm.originalCoverUrl, it.covers);
    // Post photo (carrousel) : toutes les images et le son, copiés à côté (veille/<id>-<n>.jpg, veille/<id>.mp3).
    const slides = (Array.isArray(it.slideshowImageLinks) ? it.slideshowImageLinks : []).map((x) => url(o(x).downloadLink, o(x).tiktokLink, x)).filter(Boolean) as string[];
    if (slides.length) {
      video = null;
      image = slides[0];
      for (const [i, src] of slides.slice(0, 20).entries()) {
        const r = await fetch(src, { cache: "no-store", signal: AbortSignal.timeout(60_000) }).catch(() => null);
        if (r?.ok) await db.storage.from("creas").upload(`veille/${id}-${i + 1}.jpg`, Buffer.from(await r.arrayBuffer()), { contentType: r.headers.get("content-type") ?? "image/jpeg", upsert: true });
      }
      const son = url(o(it.musicMeta).playUrl);
      const r = son ? await fetch(son, { cache: "no-store", signal: AbortSignal.timeout(60_000) }).catch(() => null) : null;
      if (r?.ok) await db.storage.from("creas").upload(`veille/${id}.mp3`, Buffer.from(await r.arrayBuffer()), { contentType: "audio/mpeg", upsert: true });
      texte = [texte, `(carrousel de ${slides.length} images : veille/${id}-1.jpg…)`].filter(Boolean).join("\n");
    }
  } else if (/^https:\/\/(www\.)?instagram\.com\/(reel|reels|p)\//.test(lien)) {
    plateformes = ["instagram"];
    const items = await actor("apify~instagram-scraper", { directUrls: [lien], resultsType: "posts", resultsLimit: 1, addParentData: false });
    const it = items[0];
    if (!it) throw new Error("Post Instagram introuvable (compte privé ?).");
    id = `ig_${s(it.shortCode, it.id).replace(/[^\w-]/g, "").slice(0, 60) || crypto.randomUUID().slice(0, 12)}`;
    page = s(it.ownerFullName, it.ownerUsername);
    texte = s(it.caption);
    video = url(it.videoUrl);
    image = url(it.displayUrl);
  } else {
    throw new Error("Colle un lien de la bibliothèque Facebook (…/ads/library/?id=…), une vidéo TikTok ou un Reel Instagram.");
  }

  // Les liens Meta, TikTok et Instagram expirent : copie dans le stockage (veille/<id>.mp4 est relu par « D'après une pub »).
  let fichier: string | null = null, media = "image";
  for (const src of [video, image].filter(Boolean) as string[]) {
    const r = await fetch(src, { cache: "no-store", signal: AbortSignal.timeout(90_000) }).catch(() => null);
    const type = (r?.headers.get("content-type") ?? "").split(";")[0];
    if (!r?.ok || !/^(video|image)\//.test(type)) continue;
    media = type.startsWith("video/") ? "video" : "image";
    const path = `veille/${id}.${media === "video" ? "mp4" : type.includes("png") ? "png" : "jpg"}`;
    const { error } = await db.storage.from("creas").upload(path, Buffer.from(await r.arrayBuffer()), { contentType: type, upsert: true });
    if (!error) { fichier = path; break; }
  }
  if (!fichier) throw new Error("La vidéo de cette pub n'a pas pu être récupérée.");
  const row = {
    id, page_id: source === "recherche" ? null : `${plateformes[0] ?? "lien"}:${page}`.slice(0, 120), page_name: page || null, texte: texte.slice(0, 1500), titre: null,
    debut: debut ?? new Date().toISOString().slice(0, 10), fin: null, jours, active: true, plateformes, langues: [], portee: null, variantes,
    fichier, video_url: null, logo: null, media, langue: guessLang(texte, []) || null, source, statut: "inspiration", app_slug: q.app, created_by: q.who,
    notes: `Exemple donné par lien : ${lien.slice(0, 300)}`,
  };
  const { error } = await db.from("ads_veille").upsert(row);
  if (error) throw new Error(error.message);
  return id;
}

/** Une pub donnée par lien, mise en file (ads_jobs kind « pub_lien ») : importée en fond par le serveur de montage. */
export async function pubLienEnFile(db: SupabaseClient) {
  const { data: j } = await db.from("ads_jobs").select("id, app_slug, resultat, created_by").eq("kind", "pub_lien").eq("statut", "file").order("created_at").limit(1).maybeSingle();
  if (!j) return null;
  const { data: pris } = await db.from("ads_jobs").update({ statut: "en_cours", updated_at: new Date().toISOString() }).eq("id", j.id).eq("statut", "file").select("id");
  if (!pris?.length) return null;
  return async () => {
    const lien = String((j.resultat as { lien?: string } | null)?.lien ?? "");
    try {
      const veille = await pubDepuisLien(db, { lien, app: (j.app_slug as string | null) ?? null, who: (j.created_by as string | null) ?? "?" });
      await db.from("ads_jobs").update({ statut: "fini", resultat: { lien, veille }, updated_at: new Date().toISOString() }).eq("id", j.id);
    } catch (e) {
      await db.from("ads_jobs").update({ statut: "erreur", erreur: (e as Error).message.slice(0, 300), updated_at: new Date().toISOString() }).eq("id", j.id);
    }
  };
}
