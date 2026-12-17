import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { callGemini } from "@/lib/assistant/gemini";
import { envoyer } from "@/lib/gen/moments";
import { searchVisuals } from "@/lib/pubs/apify";
import { BRIQUES, clean, slug } from "@/lib/pubs/detect";
import { guessLang } from "@/lib/pubs/lang";
import { searchTiktok } from "@/lib/pubs/tiktok";

/**
 * Éclaireur de formats : à la demande, Apify ramène des pubs qui marchent (Facebook : encore en ligne depuis longtemps,
 * beaucoup de variantes ; TikTok : Top Ads), Gemini les regarde une par une et dit si le format est nouveau pour nous.
 * Lecture seule chez Meta et TikTok.
 */
const FILES = "https://generativelanguage.googleapis.com";
const NICHES = [
  "vocabulary app", "learn new words", "reading app", "book app", "art history app", "museum art app", "language learning app",
  "brain training app", "learn something new every day", "culture app", "philosophy app", "classical music app", "nutrition app", "quiz app",
];
// Une pub d'app : lien vers un store, ou le texte parle d'app / de téléchargement. Les pubs catalogue ({{product.name}}) sont écartées.
const STORE = /apps\.apple\.com|itunes\.apple|play\.google\.com|onelink|app\.link|adj\.st/i;
const APP = /\b(app|apps|application|download|t[ée]l[ée]charge\w*|herunterladen|descarga\w*|scarica\w*|App Store|Google Play)\b/i;
export const estUneApp = (texte: string, lien: string | null) => !/\{\{\s*product\./.test(texte) && (STORE.test(lien ?? "") || APP.test(texte));
const SECTEURS_APP = /app|education|reading|book|game|news|learning|language|software|utilit|social|entertain|health|fitness|productiv/i;
const pick = <T,>(xs: T[], n: number) => [...xs].sort(() => Math.random() - 0.5).slice(0, n);

type Cand = { id: string; source: string; annonceur: string; texte: string; lien: string | null; media: string; media_url: string | null; cover_url: string | null; signaux: Record<string, unknown>; score: number; recherche: string };

async function facebook(terms: string): Promise<Cand[]> {
  const { ads, visuels } = await searchVisuals({ terms, actives: true, limit: 100, exact: true });
  return ads.flatMap((a): Cand[] => {
    const v = visuels[a.id];
    if (!v || (!v.video && !v.image)) return [];
    // Une pub qui tourne depuis longtemps, ou déclinée en plusieurs versions, rapporte.
    if (a.jours < 21 && a.variantes < 3) return [];
    if (!estUneApp(`${a.titre ?? ""} ${a.texte}`, a.lien)) return [];
    return [{
      id: `fb_${a.id}`, source: "facebook", annonceur: a.page_name || "?", texte: [a.titre, a.texte].filter(Boolean).join("\n").slice(0, 1200),
      lien: `https://www.facebook.com/ads/library/?id=${a.id}`, media: v.video ? "video" : "image", media_url: v.video ?? v.image, cover_url: v.image,
      signaux: { jours: a.jours, variantes: a.variantes, debut: a.debut, portee: a.portee, plateformes: a.plateformes, page_id: a.page_id, logo: a.logo ?? null },
      score: Math.min(a.jours, 180) + a.variantes * 8, recherche: terms,
    }];
  });
}

async function tiktok(terms: string | undefined, pays: string): Promise<Cand[]> {
  const { ads } = await searchTiktok({ terms: terms ?? "app", pays, periode: "30", tri: "impression" });
  return ads.flatMap((a): Cand[] => {
    if (!a.video) return [];
    if (a.objectif !== "Installations" && !SECTEURS_APP.test(a.secteur ?? "")) return [];
    const ctr = a.ctr == null ? null : a.ctr > 1 ? a.ctr : a.ctr * 100;
    return [{
      id: `tt_${a.id.replace(/[^\w-]/g, "").slice(0, 60)}`, source: "tiktok", annonceur: a.annonceur, texte: a.titre, lien: a.lien, media: "video", media_url: a.video, cover_url: a.cover,
      signaux: { ctr, impressions: a.impressions, likes: a.likes, partages: a.partages, secteur: a.secteur, objectif: a.objectif, pays: a.pays, duree: a.duree },
      score: (ctr ?? 0) * 20 + Math.log10((a.impressions ?? 0) + 1) * 10 + Math.log10((a.likes ?? 0) + 1) * 5, recherche: terms ?? `Top Ads ${pays}`,
    }];
  });
}

/** Une recherche : Facebook (3 niches, ou les mots donnés) et TikTok, les meilleures pubs pas encore vues sont mises à analyser. */
export async function chercher(db: SupabaseClient, q: { sources: string[]; terms?: string; who: string }) {
  const terms = q.terms?.trim().slice(0, 80) || undefined;
  const taches: Promise<Cand[]>[] = [];
  if (q.sources.includes("facebook")) for (const t of terms ? [terms] : pick(NICHES, 3)) taches.push(facebook(t));
  if (q.sources.includes("tiktok")) for (const pays of pick(["US", "GB", "FR", "DE"], 2)) taches.push(tiktok(terms, pays));
  const res = await Promise.allSettled(taches);
  const erreurs = res.flatMap((r) => (r.status === "rejected" ? [String((r.reason as Error)?.message ?? r.reason)] : []));
  const tous = res.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  const uniques = [...new Map(tous.map((c) => [c.id, c])).values()];
  if (!uniques.length) return { trouvees: 0, nouvelles: 0, erreurs };
  const [{ data: vus }, { data: veille }] = await Promise.all([
    db.from("ads_eclaireur").select("id").in("id", uniques.map((c) => c.id)),
    db.from("ads_veille").select("id").in("id", uniques.map((c) => (c.source === "facebook" ? c.id.slice(3) : c.id))),
  ]);
  const deja = new Set([...(vus ?? []).map((r) => r.id as string), ...(veille ?? []).map((r) => (String(r.id).startsWith("tt_") ? r.id : `fb_${r.id}`) as string)]);
  // Par annonceur, une seule pub : on cherche des formats, pas dix fois la même marque.
  const parMarque = new Set<string>();
  const garder = uniques.filter((c) => !deja.has(c.id)).sort((a, b) => b.score - a.score).filter((c) => {
    const k = `${c.source}:${c.annonceur.toLowerCase()}`;
    if (parMarque.has(k)) return false;
    parMarque.add(k);
    return true;
  });
  const choix = [...garder.filter((c) => c.source === "facebook").slice(0, 12), ...garder.filter((c) => c.source === "tiktok").slice(0, 10)];
  if (choix.length) {
    const { error } = await db.from("ads_eclaireur").insert(choix.map((c) => ({ ...c, statut: "a_analyser", created_by: q.who })));
    if (error) throw new Error(error.message);
  }
  return { trouvees: uniques.length, nouvelles: choix.length, erreurs };
}

export type Fiche = {
  nom: string; description: string; structure: string[]; accroche: string; pourquoi: string; nouveau: boolean; proche: string | null;
  note: number; apps: string[]; accroches: string[]; recette: unknown;
};

/** Prend la pub suivante à analyser (2 à la fois au plus) ; appelée par le serveur de montage, en fond. */
export async function analyserSuivante(db: SupabaseClient) {
  const now = Date.now();
  // Une analyse coupée en route (déploiement, délai dépassé) repart.
  await db.from("ads_eclaireur").update({ statut: "a_analyser" }).eq("statut", "en_analyse").lt("updated_at", new Date(now - 10 * 60_000).toISOString());
  const { count } = await db.from("ads_eclaireur").select("id", { count: "exact", head: true }).eq("statut", "en_analyse");
  if ((count ?? 0) >= 2) return null;
  const { data: next } = await db.from("ads_eclaireur").select("id").eq("statut", "a_analyser").order("score", { ascending: false }).limit(1).maybeSingle();
  if (!next) return null;
  const { data: pris } = await db.from("ads_eclaireur").update({ statut: "en_analyse", updated_at: new Date().toISOString() }).eq("id", next.id).eq("statut", "a_analyser").select("id");
  if (!pris?.length) return null;
  return next.id as string;
}

export async function analyser(db: SupabaseClient, id: string) {
  try {
    await analyserUne(db, id);
  } catch (e) {
    await db.from("ads_eclaireur").update({ statut: "erreur", erreur: (e as Error).message.slice(0, 300), updated_at: new Date().toISOString() }).eq("id", id).eq("statut", "en_analyse");
  }
}

const veilleId = (id: string) => (id.startsWith("fb_") ? id.slice(3) : id);

async function analyserUne(db: SupabaseClient, id: string) {
  const key = process.env.GEMINI_API_KEY_2 || process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY absente.");
  const { data: c } = await db.from("ads_eclaireur").select("*").eq("id", id).single();
  if (!c) return;
  // Les liens Meta et TikTok expirent : la pub est copiée dans le stockage de l'OS (là où la veille range les siennes).
  let fichier = c.fichier as string | null;
  let buf: Buffer | null = null;
  let mime = "";
  if (!fichier) {
    for (const src of [c.media_url, c.cover_url].filter(Boolean) as string[]) {
      const r = await fetch(src, { cache: "no-store" }).catch(() => null);
      const type = r?.headers.get("content-type") ?? "";
      if (!r?.ok || !/^(video|image)\//.test(type)) continue;
      buf = Buffer.from(await r.arrayBuffer());
      mime = type.split(";")[0];
      const ext = mime.startsWith("video/") ? "mp4" : mime.includes("png") ? "png" : "jpg";
      const path = `veille/${veilleId(id)}.${ext}`;
      const { error } = await db.storage.from("creas").upload(path, buf, { contentType: mime, upsert: true });
      if (!error) fichier = path;
      break;
    }
    if (!fichier || !buf) throw new Error("Pub introuvable (lien expiré).");
    await db.from("ads_eclaireur").update({ fichier, media: mime.startsWith("video/") ? "video" : "image" }).eq("id", id);
  } else {
    const { data: blob } = await db.storage.from("creas").download(fichier);
    if (!blob) throw new Error("Fichier introuvable.");
    buf = Buffer.from(await blob.arrayBuffer());
    mime = blob.type || (fichier.endsWith(".mp4") ? "video/mp4" : "image/jpeg");
  }

  const [{ data: formats }, { data: apps }] = await Promise.all([
    db.from("ads_formats").select("id, nom, description"),
    db.from("apps").select("slug, name").eq("active", true),
  ]);
  const sig = c.signaux as Record<string, unknown>;
  const pourquoiChiffres = c.source === "facebook"
    ? `en ligne depuis ${sig.jours} jours, ${sig.variantes} variantes`
    : `TikTok Top Ads ${sig.pays} : CTR ${sig.ctr ?? "?"} %, ${sig.impressions ?? "?"} impressions, ${sig.likes ?? "?"} likes`;
  const prompt = `Tu es l'éclaireur de formats d'un studio qui fait des pubs TikTok / Reels pour ses apps mobiles.
Voici une pub qui marche (${c.source}, ${c.annonceur} : ${pourquoiChiffres}). Texte de la pub : « ${String(c.texte ?? "").slice(0, 600)} »
Regarde-la en entier (image, texte à l'écran, rythme, son) et décris son FORMAT, c'est-à-dire la mécanique réutilisable pour une autre app, pas son produit.
Nos formats actuels : ${JSON.stringify((formats ?? []).map((f) => ({ id: f.id, nom: f.nom, description: f.description })))}
Nos apps : ${JSON.stringify((apps ?? []).map((a) => ({ slug: a.slug, nom: a.name })))}
${BRIQUES}
Réponds en JSON, tout en français :
- nom : nom court du format (3 à 6 mots), qui dit ce qu'on voit.
- description : 2 phrases : ce qu'on voit, la mise en page du texte, le rythme.
- structure : 3 à 6 étapes courtes avec le moment (ex. « 0-2 s : … »).
- accroche : l'accroche de la pub, traduite en français.
- pourquoi : 1 à 2 phrases : pourquoi elle accroche et fait installer.
- nouveau : vrai si aucun de nos formats ne fait déjà cette mécanique.
- proche : id de notre format le plus proche, ou null.
- note : 1 à 10, à quel point ce format vaut la peine d'être essayé pour nos apps.
- apps : slugs de nos apps à qui il irait.
- accroches : 3 accroches dans ce style pour la première de ces apps, sans emoji.
- recette : {"plans":[...]} avec les briques ci-dessus si on peut l'approcher, sinon null.`;
  let gemFile: { name: string; uri: string } | null = null;
  try {
    const media = mime.startsWith("video/")
      ? { fileData: { mimeType: "video/mp4", fileUri: (gemFile = await envoyer(key, buf, mime, id)).uri } }
      : { inlineData: { mimeType: mime, data: buf.toString("base64") } };
    const res = await callGemini(key, "generateContent", {
      contents: [{ role: "user", parts: [media, { text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.3 },
    });
    if (!res.ok) throw new Error(`Gemini : ${res.status}`);
    const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const o = JSON.parse(j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") || "{}") as Partial<Fiche>;
    const ids = new Set((formats ?? []).map((f) => f.id as string));
    const slugs = new Set((apps ?? []).map((a) => a.slug as string));
    const fiche: Fiche = {
      nom: String(o.nom ?? "Format").slice(0, 80), description: String(o.description ?? "").slice(0, 500),
      structure: (Array.isArray(o.structure) ? o.structure : []).map(String).slice(0, 8), accroche: String(o.accroche ?? "").slice(0, 300),
      pourquoi: String(o.pourquoi ?? "").slice(0, 400), nouveau: Boolean(o.nouveau), proche: o.proche && ids.has(String(o.proche)) ? String(o.proche) : null,
      note: Math.max(1, Math.min(10, Math.round(Number(o.note) || 1))), apps: (Array.isArray(o.apps) ? o.apps : []).map(String).filter((s) => slugs.has(s)),
      accroches: (Array.isArray(o.accroches) ? o.accroches : []).map(String).slice(0, 5), recette: clean(o.recette),
    };
    await db.from("ads_eclaireur").update({ statut: fiche.nouveau ? "nouveau" : "connu", fiche, erreur: null, updated_at: new Date().toISOString() }).eq("id", id).eq("statut", "en_analyse");
  } finally {
    if (gemFile) await fetch(`${FILES}/v1beta/${gemFile.name}`, { method: "DELETE", headers: { "x-goog-api-key": key } }).catch(() => {});
  }
}

/** Range la pub dans la veille (bibliothèque) : « D'après une pub » et « Copie fidèle » partent de là. */
export async function versVeille(db: SupabaseClient, id: string, who: string, formatId?: string | null) {
  const { data: c } = await db.from("ads_eclaireur").select("*").eq("id", id).single();
  if (!c) throw new Error("Pub introuvable.");
  if (!c.fichier) throw new Error("Pub pas encore analysée.");
  const s = c.signaux as Record<string, unknown>;
  const fiche = c.fiche as Fiche | null;
  const vid = veilleId(id);
  const today = new Date().toISOString().slice(0, 10);
  const row = {
    id: vid, page_id: c.source === "facebook" ? String(s.page_id ?? "") || null : `tiktok:${c.annonceur}`.slice(0, 120), page_name: c.annonceur,
    texte: c.texte, titre: null, debut: (s.debut as string) ?? today, fin: null, jours: (s.jours as number) ?? null, active: true,
    plateformes: c.source === "tiktok" ? ["tiktok"] : ((s.plateformes as string[]) ?? []), langues: [], portee: (s.portee as number) ?? (s.impressions as number) ?? null,
    variantes: (s.variantes as number) ?? 1, fichier: c.fichier, video_url: null, logo: (s.logo as string) ?? null, media: c.media, langue: guessLang(String(c.texte ?? ""), []) || null,
    source: c.source === "tiktok" ? "tiktok" : "recherche", statut: "inspiration", app_slug: fiche?.apps?.[0] ?? null, created_by: who,
    notes: ["Éclaireur", fiche?.nom, fiche?.pourquoi].filter(Boolean).join(" · ").slice(0, 600), ...(formatId ? { format_id: formatId } : {}),
  };
  const { error } = await db.from("ads_veille").upsert(row);
  if (error) throw new Error(error.message);
  return vid;
}

/** Ajoute le format repéré à nos formats (avec sa recette si Gemini a pu l'écrire), la pub en exemple. */
export async function ajouterFormat(db: SupabaseClient, id: string, who: string) {
  const { data: c } = await db.from("ads_eclaireur").select("id, fiche, format_id").eq("id", id).single();
  const fiche = c?.fiche as Fiche | null;
  if (!c || !fiche) throw new Error("Pub pas encore analysée.");
  let fid = c.format_id as string | null;
  if (!fid) {
    const { data: fs } = await db.from("ads_formats").select("id, sort_order");
    const ids = new Set((fs ?? []).map((f) => f.id as string));
    fid = slug(fiche.nom) || `format-${Date.now()}`;
    while (ids.has(fid)) fid = `${fid}-2`;
    const ordre = Math.max(0, ...(fs ?? []).map((f) => Number(f.sort_order) || 0)) + 1;
    const description = [fiche.description, fiche.structure.length ? `Structure : ${fiche.structure.join(" / ")}` : ""].filter(Boolean).join(" ").slice(0, 600);
    const { error } = await db.from("ads_formats").insert({ id: fid, type: "video", nom: fiche.nom.slice(0, 60), description, exemples: [veilleId(id)], sort_order: ordre, recette: fiche.recette ?? null, created_by: who });
    if (error) throw new Error(error.message);
  }
  await versVeille(db, id, who, fid);
  await db.from("ads_eclaireur").update({ statut: "ajoute", format_id: fid, updated_at: new Date().toISOString() }).eq("id", id);
  return fid;
}

/** Une recherche mise en file par la page : prise par le serveur de montage, puis lancée en fond. */
export async function rechercheEnFile(db: SupabaseClient) {
  const { data: j } = await db.from("ads_jobs").select("id, resultat, created_by").eq("kind", "eclaireur").eq("statut", "file").order("created_at").limit(1).maybeSingle();
  if (!j) return null;
  const { data: pris } = await db.from("ads_jobs").update({ statut: "en_cours", updated_at: new Date().toISOString() }).eq("id", j.id).eq("statut", "file").select("id");
  return pris?.length ? (j as { id: string; resultat: { sources?: string[]; terms?: string | null } | null; created_by: string | null }) : null;
}

export async function executerRecherche(db: SupabaseClient, j: { id: string; resultat: { sources?: string[]; terms?: string | null } | null; created_by: string | null }) {
  const sources = j.resultat?.sources ?? ["facebook", "tiktok"];
  const terms = j.resultat?.terms ?? undefined;
  const now = () => new Date().toISOString();
  try {
    const r = await chercher(db, { sources, terms, who: j.created_by ?? "?" });
    await db.from("ads_jobs").update({ statut: "fini", resultat: { sources, terms: terms ?? null, ...r }, erreur: r.nouvelles ? null : r.erreurs.join(" · ").slice(0, 400) || null, updated_at: now() }).eq("id", j.id);
  } catch (e) {
    await db.from("ads_jobs").update({ statut: "erreur", erreur: (e as Error).message.slice(0, 400), updated_at: now() }).eq("id", j.id);
  }
}
