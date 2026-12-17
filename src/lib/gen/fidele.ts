import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ENDPOINT, MODEL } from "@/lib/assistant/gemini";
import { envoyer } from "@/lib/gen/moments";
import { LANGUES } from "@/lib/pubs/lang";
import type { PlanMontage } from "@/lib/gen/recipe";

const FILES = "https://generativelanguage.googleapis.com";

/** Un plan de la pub d'origine : sa durée exacte, son texte, et ce qu'on voit. */
export type PlanOrigine = {
  debut: number; duree: number; type: "accroche" | "demo" | "reaction" | "image" | "texte" | "outro"; texte_original: string; texte: string; y: number; description: string;
  /** app : on y voit l'app ou la marque du concurrent → notre démo. reutilisable : plan générique, gardé avec son texte caché. a_refaire : image refaite. */
  visuel?: "app" | "reutilisable" | "a_refaire";
  /** Zone du texte incrusté (0 à 1), son style, ce qu'il y a derrière, hauteur d'une ligne (part de la hauteur). */
  zone?: { x0: number; y0: number; x1: number; y1: number } | null; style?: "boite_blanche" | "boite_noire" | "blanc" | "blanc_contour" | "noir"; derriere?: "noir" | "blanc" | "image"; ligne?: number;
  /** Recherche Pinterest (anglais) pour refaire l'image. */ recherche?: string;
};
export type Decoupe = { duree: number; plans: PlanOrigine[]; langue: string; app: string };

/** Gemini découpe la pub concurrente plan par plan (durées exactes, textes, position) et réécrit les textes pour notre app. */
export async function decouper(db: SupabaseClient, q: { veille: string; app: string; langue: string; path: string; page?: string | null; consigne?: string }): Promise<Decoupe | null> {
  const key = process.env.GEMINI_API_KEY_2 || process.env.GEMINI_API_KEY;
  if (!key) return null;
  // Déjà découpée pour cette app et cette langue : réutilisée.
  const cache = `veille/${q.veille}.${q.app}.${q.langue}${q.consigne ? `.${Buffer.from(q.consigne).toString("base64url").slice(0, 24)}` : ""}.decoupe2.json`;
  const { data: old } = await db.storage.from("creas").download(cache);
  if (old) { try { return JSON.parse(await old.text()) as Decoupe; } catch { /* refaite */ } }
  const { data: blob } = await db.storage.from("creas").download(q.path);
  if (!blob) return null;
  const { data: app } = await db.from("apps").select("name").eq("slug", q.app).maybeSingle();
  const f = await envoyer(key, Buffer.from(await blob.arrayBuffer()), "video/mp4", `veille-${q.veille}`);
  const langue = LANGUES[q.langue] ?? q.langue;
  const { data: appInfo } = await db.from("apps").select("description").eq("slug", q.app).maybeSingle();
  const prompt = `Tu es monteur de pubs TikTok. On refait cette pub${q.page ? ` du concurrent « ${q.page} »` : ""} À L'IDENTIQUE pour notre app ${app?.name ?? q.app}${appInfo?.description ? ` (${String(appInfo.description).slice(0, 300)})` : ""}.
Découpe-la plan par plan, au dixième de seconde près (chaque coupe = un nouveau plan, ne fusionne jamais deux plans). Pour chaque plan :
- debut et duree en secondes (la somme des durées = durée totale) ;
- type : accroche, demo (l'app ou un téléphone), reaction (personne face caméra), image (photo, b-roll, vidéo d'illustration), texte (texte sur fond uni), outro (logo, appel à télécharger) ;
- texte_original : le texte écrit à l'écran, mot pour mot (vide s'il n'y en a pas) ;
- texte : le même texte pour notre app, en ${langue}. Garde la phrase au plus près : mêmes mots, même structure, même longueur, même ponctuation, mêmes minuscules ou majuscules. Ne change QUE ce qui est propre au concurrent (son nom, ce que fait son produit) pour que ce soit vrai pour notre app. Pas de reformulation créative. Vide si pas de texte ;
- visuel : « app » si on voit l'app, le site, le logo, la mascotte ou le produit du concurrent ; « reutilisable » si c'est une image ou vidéo générique (b-roll, paysage, illustration) qu'on peut garder en cachant juste son texte ; « a_refaire » si le plan est générique mais impossible à garder (texte mélangé à l'image, filigrane, marque visible, personne qui parle pour le concurrent) ;
- zone : le rectangle qui contient TOUT le texte incrusté du plan (toutes les lignes, boîte comprise), [ymin, xmin, ymax, xmax] en millièmes de la hauteur et de la largeur ; [] si pas de texte ;
- style : boite_blanche (texte noir dans une boîte blanche), boite_noire (texte blanc dans une boîte noire), blanc (texte blanc sans boîte ni contour), blanc_contour (texte blanc contour noir, style TikTok), noir (texte noir sans boîte) ;
- derriere : ce qu'il y a juste autour du texte : noir (bande ou fond noir uni), blanc (fond blanc uni), image ;
- ligne : hauteur d'une ligne de texte, en millièmes de la hauteur de l'image ;
- y : position verticale du centre du texte, de 0 (haut) à 1 (bas) ;
- recherche : pour un plan « a_refaire » ou « reutilisable », une recherche Pinterest en anglais (3 à 6 mots) qui retrouverait une image du même genre ; sinon vide ;
- description : en 10 mots, ce qu'on voit.${q.consigne ? `\nConsigne en plus : ${q.consigne}` : ""}
Réponds en JSON.`;
  try {
    const res = await fetch(`${ENDPOINT}/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ fileData: { mimeType: "video/mp4", fileUri: f.uri } }, { text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              duree: { type: "NUMBER" },
              plans: { type: "ARRAY", items: { type: "OBJECT", properties: { debut: { type: "NUMBER" }, duree: { type: "NUMBER" }, type: { type: "STRING", enum: ["accroche", "demo", "reaction", "image", "texte", "outro"] }, texte_original: { type: "STRING" }, texte: { type: "STRING" }, y: { type: "NUMBER" }, description: { type: "STRING" }, visuel: { type: "STRING", enum: ["app", "reutilisable", "a_refaire"] }, zone: { type: "ARRAY", items: { type: "NUMBER" } }, style: { type: "STRING", enum: ["boite_blanche", "boite_noire", "blanc", "blanc_contour", "noir"] }, derriere: { type: "STRING", enum: ["noir", "blanc", "image"] }, ligne: { type: "NUMBER" }, recherche: { type: "STRING" } }, required: ["visuel", "style", "derriere", "zone", "debut", "duree", "type", "texte_original", "texte", "y", "description"] } },
            },
            required: ["duree", "plans"],
          },
        },
      }),
    });
    if (!res.ok) throw new Error(`Découpage impossible (${res.status}).`);
    const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const out = JSON.parse(j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") || "{}") as Partial<Decoupe>;
    const plans = (out.plans ?? []).filter((p) => Number(p.duree) > 0.15).slice(0, 30).map((p) => ({
      debut: Math.max(0, Number(p.debut) || 0), duree: Math.round(Math.max(0.3, Math.min(30, Number(p.duree))) * 100) / 100,
      type: p.type, texte_original: String(p.texte_original ?? "").slice(0, 400), texte: String(p.texte ?? "").slice(0, 400),
      y: Math.max(0, Math.min(1, Number(p.y) || 0.5)), description: String(p.description ?? "").slice(0, 120),
      visuel: p.visuel, style: p.style, derriere: p.derriere, ligne: Number(p.ligne) > 5 ? Math.min(0.12, Number(p.ligne) / 1000) : undefined,
      recherche: String(p.recherche ?? "").slice(0, 80),
      zone: zoneDe((p as { zone?: unknown }).zone),
    })) as PlanOrigine[];
    if (!plans.length) return null;
    const d: Decoupe = { duree: plans.reduce((s, p) => s + p.duree, 0), plans, langue: q.langue, app: q.app };
    await db.storage.from("creas").upload(cache, JSON.stringify(d), { contentType: "application/json", upsert: true });
    return d;
  } finally {
    await fetch(`${FILES}/v1beta/${f.name}`, { method: "DELETE", headers: { "x-goog-api-key": key } }).catch(() => {});
  }
}

const zoneDe = (z: unknown) => {
  if (!Array.isArray(z) || z.length !== 4) return null;
  const [y0, x0, y1, x1] = z.map((v) => Math.max(0, Math.min(1, Number(v) / 1000)));
  return y1 - y0 > 0.01 && x1 - x0 > 0.02 ? { x0, y0, x1, y1 } : null;
};

/**
 * Copie fidèle, plan par plan : la démo du concurrent devient la nôtre (nos enregistrements de l'app),
 * un plan générique garde la vidéo d'origine avec son texte caché, un plan impossible à garder prend une image du même genre (Pinterest).
 * Notre texte est posé au même endroit, dans le même style. Le son est celui de la pub (props.fidele.son).
 */
export async function montageFidele(db: SupabaseClient, d: Decoupe, q: { app: string; langue: string; who: string }): Promise<PlanMontage[]> {
  const { data: recs } = await db.from("ads_assets").select("id, tags, meta").eq("app_slug", q.app).eq("type", "video").contains("tags", ["enregistrement"]).order("created_at", { ascending: false }).limit(60);
  const lang = (t: string[], exact: boolean) => t.some((x) => (exact ? x === q.langue : x.slice(0, 2) === q.langue.slice(0, 2)));
  const tous = (recs ?? []).filter((r) => lang(r.tags as string[], true));
  const miens = (tous.length ? tous : (recs ?? []).filter((r) => lang(r.tags as string[], false))).filter((r) => !(r.tags as string[]).includes("fil"));
  // Les passages repérés dans nos enregistrements, pris à la suite : chaque plan de démo montre un moment différent.
  const passages = miens.flatMap((r) => (((r.meta as { moments?: { debut: number; fin: number }[] } | null)?.moments ?? [{ debut: 0, fin: 30 }]).map((m) => ({ src: `rec:${r.id}`, debut: m.debut, fin: m.fin }))));
  let n = 0;
  const { imageSimilaire } = await import("@/lib/pubs/photos");
  // Les images à refaire sont cherchées en même temps.
  const images = await Promise.all(d.plans.map((p) => (p.visuel === "a_refaire" && p.type !== "demo" && p.recherche ? imageSimilaire(db, { recherche: p.recherche, description: p.description, app_slug: q.app, who: q.who }).catch(() => null) : Promise.resolve(null))));
  return d.plans.map((p, i) => {
    const style = p.style ?? "blanc_contour";
    const cadre = p.zone ?? { x0: 0.1, x1: 0.9, y0: Math.max(0, p.y - 0.05), y1: Math.min(1, p.y + 0.05) };
    const copie = { masques: [] as (typeof cadre & { couleur: string })[], cadre, style, ...(p.ligne ? { taille: p.ligne } : {}) };
    const commun = { base: -1, duree: p.duree, texte: p.texte.trim(), transition: "coupe" as const };
    if ((p.visuel === "app" || p.type === "demo") && passages.length) {
      const m = passages[n++ % passages.length];
      const debut = Math.max(0, Math.min(m.debut, m.fin - p.duree));
      return { ...commun, debut: Math.round(debut * 100) / 100, fond: { type: "video" as const, url: m.src }, copie };
    }
    if (images[i]) return { ...commun, fond: { type: "image" as const, url: `asset:${images[i]}` }, copie };
    // Plan gardé avec le même texte (rien de propre au concurrent) : l'image d'origine telle quelle, sans masque ni texte réécrit.
    const pareil = (t: string) => t.replace(/[’']/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
    if (p.texte_original && pareil(p.texte) === pareil(p.texte_original)) return { ...commun, texte: "", debut: p.debut, fond: { type: "video" as const, url: "orig" }, copie: { ...copie, masques: [] } };
    // Plan gardé : la vidéo d'origine à ce moment-là, son texte caché sous la couleur de sa boîte (ou flouté sur une image).
    const couleur = style === "boite_blanche" ? "#fff" : style === "boite_noire" ? "#000" : p.derriere === "noir" ? "#000" : p.derriere === "blanc" ? "#fff" : "flou";
    if (p.zone) copie.masques.push({ ...p.zone, couleur });
    return { ...commun, debut: p.debut, fond: { type: "video" as const, url: "orig" }, copie };
  });
}

/**
 * Le squelette de la pub d'origine posé sur notre créa : même nombre de plans, mêmes durées, mêmes textes (réécrits),
 * même position du texte. Chaque plan prend le plan de notre recette le plus proche (démo → démo, images → images).
 */
export function squelette(d: Decoupe, base: { style: string }[]): PlanMontage[] {
  const demos = base.map((p, i) => (p.style === "demo" ? i : -1)).filter((i) => i >= 0);
  const outro = base.findIndex((p) => p.style === "outro");
  const autres = base.map((p, i) => (p.style !== "demo" && p.style !== "outro" ? i : -1)).filter((i) => i >= 0);
  let a = 0, dm = 0;
  // Un plan de la recette repris plusieurs fois continue sa vidéo là où il s'était arrêté, au lieu de rejouer le même passage.
  const deja = new Map<number, number>();
  return d.plans.map((p) => {
    let b: number;
    if (p.type === "outro" && outro >= 0) b = outro;
    else if (p.type === "demo" && demos.length) b = demos[dm++ % demos.length];
    else b = autres.length ? autres[Math.min(a++, autres.length - 1)] : demos[0] ?? 0;
    // Plusieurs plans d'images de suite : on avance dans les plans de la recette, puis on reste sur le dernier.
    const debut = deja.get(b);
    deja.set(b, (debut ?? 0) + p.duree);
    return { base: b, duree: p.duree, ...(debut ? { debut: Math.round(debut * 100) / 100 } : {}), ...(p.texte.trim() ? { texte: p.texte.trim(), y: p.y } : { texte: "" }) };
  });
}
