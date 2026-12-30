import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { callGemini } from "@/lib/assistant/gemini";
import type { Coupes } from "@/lib/gen/coupes";
import { coupesDe, lireJson } from "@/lib/gen/coupes-file";
import { code, PITCH, type Marque } from "@/lib/gen/plan";
import type { Cadre, CopiePlan, PlanMontage } from "@/lib/gen/recipe";
import { copyVeilleVideo } from "@/lib/gen/sons";
import { LANGUES } from "@/lib/pubs/lang";
import { followVideos, startVideos } from "@/lib/pubs/veo";

/**
 * « Refaire dans le même style » : on garde la recette d'une pub (rythme, ambiance, place des textes), jamais ses images ni son son.
 * 1. Le serveur de montage mesure les coupes ; Gemini décrit chaque plan et imagine une scène neuve dans la même ambiance.
 * 2. Veo tourne cette scène (payant) : on la montre avant d'aller plus loin.
 * 3. Une image neuve par image d'origine, notre démo, nos textes et une musique de la bibliothèque : la créa part au rendu.
 */

type Role = "scene" | "image" | "demo" | "texte" | "fin";
export type PlanStyle = {
  debut: number; duree: number; role: Role; texte_original: string; texte: string; description: string;
  zone: Cadre | null; style: CopiePlan["style"]; ligne?: number; fond: string; media: Cadre | null;
  /** Image neuve : son prompt (anglais), et une recherche Pinterest de secours. */ image: string; recherche: string;
  /** Démo : le numéro du passage de notre app le plus proche. */ passage: number;
};
export type Scene = { /** La scène en une phrase, en français. */ idee: string; prompt: string; /** Ce qui arrête le pouce dans l'original, et comment son image est fabriquée. */ declic: string; fabrication: string; ratio: "9:16" | "16:9"; secondes: 4 | 6 | 8 };
export type AnalyseStyle = { /** La pub d'origine dans le stockage, pour comparer. */ video?: string; duree: number; app: string; langue: string; ambiance: string; scene: Scene; /** La musique de notre bibliothèque qui va avec. */ musique: string | null; plans: PlanStyle[] };

const cleGemini = () => { const k = process.env.GEMINI_API_KEY_2 || process.env.GEMINI_API_KEY; if (!k) throw new Error("GEMINI_API_KEY absente."); return k; };
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 400);
export const etiquette = (veille: string) => `style-${veille}`;
const INTERDITS = "Never any text, letters, numbers, logo, watermark, brand, real celebrity, smoking, weapon, blood or nudity.";
/** Vus au premier essai : « camcorder » fait écrire de faux affichages de caméscope et des bords sales, « greenscreen » un halo autour du personnage. */
const DEFAUTS = "on-screen text, letters, numbers, camera overlay, timestamp, REC sign, subtitles, black borders, side bars, tape static on the edges, split screen, mirrored duplicate, kaleidoscope, white outline around the person, extra people, nudity";
/** Les modèles vidéo font du cinéma par défaut : sans ces règles, une vidéo moche et drôle devient belle et plate. */
const REGLES_PROMPT = `Commence par la fabrication (type de caméra, défauts de l'image, incrustation, saturation), car le modèle fait du cinéma léché par défaut : n'écris jamais « cinematic », « epic » ni « majestic » si l'original ne l'est pas. Puis le sujet en gros et ce qu'il fait de ses mains, le décor, ce qui devient fou autour de lui dès la première image, la palette exacte. Compréhensible en une demi-seconde. Si l'original a plusieurs plans au début, écris-en autant (3 au plus) sous la forme « Shot 1: … Hard cut on a white flash. Shot 2: … », de durées égales, le même personnage vu d'un autre endroit (jamais « mirrored » ni « split » : le modèle dédouble l'image) ; sinon un seul plan continu. Si l'original montre quelque chose d'interdit (cigarette, alcool, arme), remplace-le par un geste tout aussi détaché et absurde. Le même personnage garde exactement la même tenue d'un plan à l'autre. Les statues sont toujours drapées (la nudité, même en marbre, est refusée dans les pubs). ${INTERDITS}`;

async function demanderJson<T>(parts: unknown[], responseSchema: object, temperature = 0.7): Promise<T> {
  const res = await callGemini(cleGemini(), "generateContent", { contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", responseSchema, temperature } });
  if (!res.ok) throw new Error(`Analyse impossible (Gemini ${res.status}).`);
  const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  try { return JSON.parse(j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "") as T; } catch { throw new Error("Gemini a rendu une réponse illisible, relance."); }
}

// ---------------------------------------------------------------- notre démo

export type Passage = { src: string; debut: number; fin: number; quoi: string };
/** Un passage qui ne vend rien : mur de paiement, abonnement, écran de défaite, réglages du téléphone. */
const PAS_VENDEUR = /paywall|abonnement|pop-?up|promotion|essai gratuit|d[ée]faite|plus de c(œ|oe)urs|centre de contr[ôo]le/i;

/** Les passages de notre app à montrer : écran enregistré dans la langue, sinon démo filmée, sinon écran dans une autre langue. */
export async function passagesDemo(db: SupabaseClient, app: string, langue: string): Promise<Passage[]> {
  const { data } = await db.from("ads_assets").select("id, tags, meta").eq("app_slug", app).eq("type", "video").or("tags.cs.{demo-filmee},tags.cs.{enregistrement}").order("created_at", { ascending: false }).limit(80);
  type Demo = { id: string; tags: string[]; meta: { langue?: string | null; secondes?: number | null; moments?: { debut: number; fin: number; quoi: string }[] } | null };
  const tous = ((data ?? []) as Demo[]).filter((r) => !r.tags.includes("rejete"));
  const court = langue.slice(0, 2);
  const ecran = tous.filter((r) => r.tags.includes("enregistrement")), filmees = tous.filter((r) => !r.tags.includes("enregistrement"));
  const parle = (r: Demo) => r.tags.some((t) => t.slice(0, 2) === court && LANGUES[t.slice(0, 2)] && t.length <= 5) || (r.meta?.langue ?? "").slice(0, 2) === court;
  const choix = [ecran.filter(parle), filmees.filter(parle), filmees, ecran].find((l) => l.length) ?? [];
  return choix.flatMap((r) => {
    const src = `${r.tags.includes("enregistrement") ? "rec" : "asset"}:${r.id}`;
    const fin = r.meta?.secondes ?? 12;
    // Pas encore découpée par l'IA : des tranches de 3 s, pour ne pas montrer trois fois le même début.
    const m = r.meta?.moments?.length ? r.meta.moments : Array.from({ length: Math.max(1, Math.min(8, Math.floor(fin / 3))) }, (_, i) => ({ debut: i * 3, fin: Math.min(fin, i * 3 + 3), quoi: "écran de l'app" }));
    const bons = m.filter((x) => !PAS_VENDEUR.test(x.quoi));
    return bons.map((x) => ({ src, debut: x.debut, fin: x.fin, quoi: x.quoi }));
  });
}

/** Nos musiques utilisables, sans celles prises telles quelles dans les pubs des concurrents. */
async function musiquesDispo(db: SupabaseClient) {
  const { data } = await db.from("ads_assets").select("id, nom, tags").eq("type", "son").not("source", "is", null).not("tags", "ov", "{extrait-remplace,muet,japonais,rejete,a-valider,concurrent}").order("created_at", { ascending: false }).limit(100);
  const rows = ((data ?? []) as { id: string; nom: string; tags: string[] }[]).filter((s) => !/^son de la pub/i.test(s.nom));
  return rows.map((s) => ({ id: s.id, nom: s.nom, favori: s.tags.includes("favori") }));
}

// ---------------------------------------------------------------- l'analyse

const cadre = (z: unknown, min = 0.01): Cadre | null => {
  if (!Array.isArray(z) || z.length !== 4) return null;
  const [y0, x0, y1, x1] = z.map((v) => Math.max(0, Math.min(1, Number(v) / 1000)));
  return y1 - y0 > min && x1 - x0 > min ? { x0, y0, x1, y1 } : null;
};
/** Le cadre de l'image dans l'écran ; rien si elle le remplit (à quelques points près). */
const bande = (z: unknown): Cadre | null => { const c = cadre(z, 0.15); return c && (c.y1 - c.y0) * (c.x1 - c.x0) < 0.9 ? c : null; };

const NOMBRES = { type: "ARRAY", items: { type: "NUMBER" } };
const TEXTE = { type: "STRING" };
const LIGNES = { type: "ARRAY", items: TEXTE };
const SCHEMA = {
  type: "OBJECT",
  properties: {
    declic: TEXTE, fabrication: TEXTE, ambiance: TEXTE, scene_idee: TEXTE, scene_prompt: TEXTE, musique: { type: "INTEGER" },
    plans: { type: "ARRAY", items: { type: "OBJECT", properties: {
      numero: { type: "INTEGER" }, role: { type: "STRING", enum: ["scene", "image", "demo", "texte", "fin"] }, lignes_original: LIGNES, lignes: LIGNES, description: TEXTE,
      zone: NOMBRES, style: { type: "STRING", enum: ["boite_blanche", "boite_noire", "blanc", "blanc_contour", "noir"] }, fond: TEXTE, media: NOMBRES, image: TEXTE, recherche: TEXTE, passage: { type: "INTEGER" },
    }, required: ["numero", "role", "lignes_original", "lignes", "description", "zone", "style", "fond", "media", "image", "recherche", "passage"] } },
  },
  required: ["declic", "fabrication", "ambiance", "scene_idee", "scene_prompt", "musique", "plans"],
  // Il doit d'abord comprendre la scène d'origine, puis en proposer une.
  propertyOrdering: ["declic", "fabrication", "ambiance", "scene_idee", "scene_prompt", "musique", "plans"],
};

type Brut = { musique?: number; declic?: string; fabrication?: string; ambiance?: string; scene_idee?: string; scene_prompt?: string; plans?: (Omit<PlanStyle, "zone" | "media" | "debut" | "duree" | "texte" | "texte_original" | "ligne"> & { numero: number; lignes_original: string[]; lignes: string[]; zone: unknown; media: unknown })[] };

/** Gemini regarde une image de chaque plan mesuré : ce qu'il est, son texte réécrit pour notre app, et de quoi refaire son image. */
export async function analyser(q: { coupes: Coupes; app: string; langue: string; passages: Passage[]; musiques: { id: string; nom: string }[]; page?: string | null; consigne?: string }): Promise<AnalyseStyle> {
  const langue = LANGUES[q.langue] ?? q.langue;
  const vues = q.coupes.plans.flatMap((p, i) => [
    { text: `Plan ${i} · de ${p.debut.toFixed(2)} s à ${(p.debut + p.duree).toFixed(2)} s :` },
    ...p.images.map((im) => ({ inlineData: { mimeType: "image/jpeg", data: im.jpg } })),
  ]);
  const consigne = `Voici une pub verticale${q.page ? ` de « ${q.page} »` : ""} qui marche, découpée en ${q.coupes.plans.length} plans (coupes mesurées, images dans l'ordre).
On garde sa RECETTE (rythme, ambiance, place des textes) pour faire une pub NEUVE pour notre app. Aucune image d'origine n'est reprise : tout est refait.
Notre app. ${PITCH[q.app] ?? q.app}

Réponds pour chaque plan (numero = son numéro, tous les plans, dans l'ordre) :
- role : « scene » (la vidéo d'ambiance ou la personne du début), « image » (illustration ou photo qui passe), « demo » (l'app ou son interface), « texte » (texte seul sur fond uni), « fin » (logo, appel à télécharger) ;
- lignes_original : le texte incrusté par le monteur, mot pour mot, une entrée par ligne telle qu'on la voit à l'écran ; jamais celui de l'interface de l'app ni celui écrit dans l'image ; [] s'il n'y en a pas ;
- lignes : le même pour notre app, en ${langue}, une entrée par ligne : même structure, même ton, autant de lignes, et des lignes pas plus longues que celles d'origine. Change ce qui est propre au concurrent (nom, ce que fait l'app) pour que ce soit VRAI pour notre app, et corrige les fautes. Deux plans qui ont le même texte d'origine gardent le même texte ;
- zone : le rectangle qui contient tout ce texte, [ymin, xmin, ymax, xmax] en millièmes de la hauteur et de la largeur ; [] sans texte ;
- style : boite_blanche (noir dans une boîte blanche), boite_noire (blanc dans une boîte noire), blanc (blanc nu), blanc_contour (blanc, contour noir), noir (noir nu) ;
- media : le rectangle où se trouve l'image ou la vidéo, même format que zone ; [0, 0, 1000, 1000] si elle remplit l'écran ; fond : la couleur unie autour (hexadécimal, #000000 par défaut) ;
- description : ce qu'on voit, en 10 mots ;
- image (plans « image » seulement) : en anglais, 30 à 60 mots, le prompt d'une image NEUVE dans exactement le même traitement (couleurs, ou noir et blanc pur sans teinte crème ni sépia, grain, contraste, type d'image : gravure, scan, photo, microscope…) mais avec un sujet DIFFÉRENT, choisi dans le monde de notre app. Chaque plan a un sujet différent. ${INTERDITS} ;
- recherche (plans « image » seulement) : 3 à 6 mots en anglais pour trouver une image du même genre sur Pinterest ;
- passage (plans « demo » et « fin ») : le numéro du passage de notre app le plus proche de ce qu'on voit ; -1 sinon. Prends des passages différents d'un plan à l'autre.
${q.passages.map((p, i) => `  ${i}. ${p.quoi}`).join("\n")}

Et pour la scène du début, le plus important : c'est elle qui arrête le pouce. Regarde bien toutes ses images avant de répondre.
- declic : en deux phrases, en français, ce qui la rend impossible à zapper : qui fait quoi, le DÉCALAGE (un geste banal dans un décor délirant, un personnage qui n'a rien à faire là, quelqu'un de calme au milieu du chaos…), l'humour ou le malaise. Sois concret : « une ambiance surréaliste » ne dit rien ;
- fabrication : en deux phrases, en français, comment l'image est FAITE : caméra (téléphone, caméscope, cinéma), propre ou crade, incrustation ratée ou réaliste, saturation, noirs, grain, compression, cadrage, place du sujet, nombre de plans et ce qui se passe à la coupe (flash…) ;
- ambiance : en une phrase, en français, ce qui fait son style (couleurs, lumière, registre, mouvement) ;
- scene_idee : en une phrase, en français, la scène NEUVE que tu proposes. Elle garde le MÊME déclic (même genre de décalage, même calme ou même folie, même niveau d'absurde, au moins aussi fort) et la MÊME fabrication, mais TOUT ce qu'on voit change : personnage, costume, chaussures, accessoires, lieu et ce qu'il y a au loin ; ne reprends aucun de ces éléments de l'original. Ce qui devient fou (le ciel, le sol, les objets) vient du monde de notre app. Pousse le délire : si on peut la décrire comme « belle » ou « épique », elle est ratée. Pas de personnage qui ressemble à une figure religieuse. Un spectateur qui connaît la pub d'origine ne doit pas y voir une copie ;
- musique : le numéro de la musique qui va le mieux avec cette ambiance et ce rythme :
${q.musiques.map((m, i) => `  ${i}. ${m.nom}`).join("\n")}
- scene_prompt : cette scène en anglais, 100 à 170 mots, pour un modèle texte vers vidéo. ${REGLES_PROMPT}${q.consigne ? `\nDemande de notre équipe, à suivre en priorité pour la scène : « ${q.consigne} »` : ""}`;
  const out = await demanderJson<Brut>([...vues, { text: consigne }], SCHEMA);
  return { ...assembler(out, q), musique: q.musiques[Number(out.musique)]?.id ?? null };
}

const lignes = (l: unknown) => (Array.isArray(l) ? l : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 8).map((x) => x.slice(0, 120));
/** Hauteur d'une ligne, déduite du rectangle du texte : une boîte ajoute une marge, un texte nu est serré au ras des lettres. */
const hauteurLigne = (z: Cadre, n: number, style: CopiePlan["style"]) => Math.round(Math.min(0.12, (z.y1 - z.y0) / (style.startsWith("boite") ? n + 0.8 : n - 0.22)) * 1000) / 1000;

/** … sans dépasser ce qui fait tenir la ligne la plus longue dans sa largeur (écran 9:16, une lettre fait environ la moitié de sa taille) : sinon elle se coupe en deux. */
const largeurLigne = (z: Cadre, l: string[]) => ((z.x1 - z.x0) * 9 * 1.28) / (16 * 0.52 * Math.max(8, ...l.map((x) => x.length)));

/** Les réponses de Gemini recollées aux plans mesurés, nettoyées, et les plans trop courts d'une même suite réunis. */
export function assembler(out: Brut, q: { coupes: Coupes; app: string; langue: string }): Omit<AnalyseStyle, "musique"> {
  const par = new Map((out.plans ?? []).map((p) => [Number(p.numero), p]));
  const plans: PlanStyle[] = q.coupes.plans.map((c, i) => {
    const p = par.get(i);
    if (!p) throw new Error("L'analyse a oublié un plan, relance.");
    const zone = cadre(p.zone), avant = lignes(p.lignes_original);
    return {
      debut: c.debut, duree: c.duree, role: p.role, texte_original: avant.join("\n"), texte: lignes(p.lignes).join("\n"), description: String(p.description ?? "").slice(0, 160),
      zone, style: p.style, ligne: zone && avant.length ? Math.round(Math.min(hauteurLigne(zone, avant.length, p.style), largeurLigne(zone, lignes(p.lignes))) * 1000) / 1000 : undefined, fond: /^#[0-9a-f]{6}$/i.test(String(p.fond)) ? String(p.fond) : "#000000", media: bande(p.media),
      image: String(p.image ?? "").slice(0, 900), recherche: String(p.recherche ?? "").slice(0, 80), passage: Number.isInteger(p.passage) ? p.passage : -1,
    };
  });
  // Une « scène » plus loin dans la pub est une illustration comme une autre : seule l'ouverture est tournée.
  const premier = plans.findIndex((p) => p.role !== "scene");
  if (premier === 0 || !out.scene_prompt?.trim()) throw new Error("Cette pub ne commence pas par une scène à refaire : utilise « Recréer fidèlement » ou « Nouvelle, avec en exemple ».");
  if (premier > 0) for (const p of plans.slice(premier)) if (p.role === "scene") p.role = "image";
  const unis = reunir(plans);
  const ouverture = unis.filter((p) => p.role === "scene");
  const besoin = ouverture.reduce((s, p) => s + p.duree, 0);
  const m = ouverture[0].media;
  // Une bande plus large que haute demande une vidéo en paysage (sinon on n'en verrait qu'une tranche).
  const paysage = m ? (m.x1 - m.x0) * 9 > (m.y1 - m.y0) * 16 : false;
  return {
    duree: q.coupes.duree, app: q.app, langue: q.langue, ambiance: String(out.ambiance ?? "").slice(0, 300),
    scene: { idee: String(out.scene_idee ?? "").slice(0, 300), declic: String(out.declic ?? "").slice(0, 500), fabrication: String(out.fabrication ?? "").slice(0, 500), prompt: out.scene_prompt.trim().slice(0, 2000), ratio: paysage ? "16:9" : "9:16", secondes: besoin <= 4 ? 4 : besoin <= 6 ? 6 : 8 },
    plans: unis,
  };
}

/** L'ouverture en plans d'au moins 1 s, et les démos d'au moins 1,2 s : un défilement dans l'app donne des coupes qui n'en sont pas. */
function reunir(plans: PlanStyle[]): PlanStyle[] {
  const out: PlanStyle[] = [];
  const coller = (a: PlanStyle, b: PlanStyle) => { a.duree = Math.round((a.duree + b.duree) * 100) / 100; if (!a.texte) Object.assign(a, { texte: b.texte, texte_original: b.texte_original, zone: b.zone, style: b.style, ligne: b.ligne }); };
  for (const p of plans) {
    const d = out.at(-1);
    const meme = d && d.role === p.role && (d.texte === p.texte || !p.texte || !d.texte);
    if (d && meme && ((p.role === "scene" && (d.duree < 1 || p.duree < 1)) || (p.role === "demo" && d.duree < 1.2))) coller(d, p);
    else out.push({ ...p });
  }
  // Un reste de démo trop court en fin de pub rejoint le plan d'avant.
  const [a, b] = out.slice(-2);
  if (b && a.role === "demo" && b.role === "demo" && b.duree < 0.8) { coller(a, b); out.pop(); }
  return out;
}

/** La même ambiance, une autre scène, selon ce que l'équipe demande. */
async function autreScene(a: AnalyseStyle, consigne: string): Promise<Scene> {
  const out = await demanderJson<{ idee?: string; prompt?: string }>([{ text: `On tourne avec une IA vidéo la scène d'ouverture d'une pub pour notre app. ${PITCH[a.app] ?? a.app}
Ce qui arrête le pouce dans l'original, à garder : ${a.scene.declic}
Comment son image est faite, à garder : ${a.scene.fabrication}
Ambiance : ${a.ambiance}
Texte affiché dessus : « ${a.plans[0]?.texte ?? ""} »
Scène déjà proposée : ${a.scene.idee}
Son prompt : ${a.scene.prompt}
Demande : « ${consigne} »
Réécris la scène en suivant la demande à la lettre, avec le même déclic et la même fabrication. idee : la scène en une phrase, en français. prompt : en anglais, 100 à 170 mots. ${REGLES_PROMPT}` }], { type: "OBJECT", properties: { idee: TEXTE, prompt: TEXTE }, required: ["idee", "prompt"] });
  if (!out.prompt?.trim()) throw new Error("Pas de nouvelle scène proposée, relance.");
  return { ...a.scene, idee: String(out.idee ?? "").slice(0, 300), prompt: out.prompt.trim().slice(0, 2000) };
}

// ---------------------------------------------------------------- étape 1 : la scène

const cheminAnalyse = (veille: string, app: string, langue: string) => `veille/${veille}.${app}.${langue}.style.json`;
type Suivi = { veille: string; etape: "coupes" | "analyse" | "tournage" };

/** La vidéo de la pub dans notre stockage : ajoutée à la main, déjà copiée, ou copiée de Meta. */
async function videoDe(db: SupabaseClient, ad: { id: string; fichier: string | null; video_url: string | null }) {
  return /^veille\/.+\.(mp4|mov|webm)$/i.test(ad.fichier ?? "") ? ad.fichier! : copyVeilleVideo(db, ad);
}

/** L'analyse de la pub pour cette app et cette langue : gardée, ou faite maintenant. */
async function analyseDe(db: SupabaseClient, q: { veille: string; app: string; langue: string; who: string; consigne?: string; suivre?: (etape: Suivi["etape"]) => PromiseLike<unknown> }): Promise<{ a: AnalyseStyle; neuve: boolean }> {
  const deja = (await lireJson(db, cheminAnalyse(q.veille, q.app, q.langue))) as AnalyseStyle | null;
  if (deja) return { a: deja, neuve: false };
  const { data: ad } = await db.from("ads_veille").select("id, page_name, fichier, video_url").eq("id", q.veille).single();
  if (!ad) throw new Error("Pub introuvable.");
  const video = await videoDe(db, ad as { id: string; fichier: string | null; video_url: string | null });
  const coupes = await coupesDe(db, q.veille, video, q.who);
  await q.suivre?.("analyse");
  const a = { ...(await analyser({ coupes, app: q.app, langue: q.langue, passages: await passagesDemo(db, q.app, q.langue), musiques: await musiquesDispo(db), page: ad.page_name as string | null, consigne: q.consigne })), video };
  await garderAnalyse(db, q, a);
  return { a, neuve: true };
}
async function garderAnalyse(db: SupabaseClient, q: { veille: string; app: string; langue: string }, a: AnalyseStyle) {
  const { error } = await db.storage.from("creas").upload(cheminAnalyse(q.veille, q.app, q.langue), JSON.stringify(a), { contentType: "application/json", upsert: true });
  if (error) throw new Error(error.message);
}

/** Lance l'étape 1 en fond : le job renvoyé est suivi par `etatScene`. Refuse avant tout paiement s'il manque une démo de l'app. */
export async function commencerScene(db: SupabaseClient, q: { veille: string; app: string; langue: string; who: string }) {
  const { data: ad } = await db.from("ads_veille").select("id, media").eq("id", q.veille).maybeSingle();
  if (!ad) throw new Error("Pub introuvable.");
  if (ad.media !== "video") throw new Error("Ça ne marche que pour une pub vidéo.");
  if (!(await passagesDemo(db, q.app, q.langue)).length) throw new Error("Aucune démo de cette app : ajoute une vidéo de son écran dans Assets › Démos de l'app, puis relance.");
  const etat = await etatScene(db, q);
  if (etat.enCours) throw new Error("Une scène est déjà en cours pour cette pub.");
  const { data: job, error } = await db.from("ads_jobs").insert({ kind: "style", statut: "en_cours", app_slug: q.app, langues: [q.langue], token_hash: "-", created_by: q.who, resultat: { veille: q.veille, etape: "coupes" } satisfies Suivi }).select("id").single();
  if (error || !job) throw new Error(error?.message ?? "Lancement impossible.");
  return job.id as string;
}

export async function tournerScene(db: SupabaseClient, q: { job: string; veille: string; app: string; langue: string; who: string; consigne?: string }) {
  const suivre = (extra: object) => db.from("ads_jobs").update({ updated_at: new Date().toISOString(), ...extra }).eq("id", q.job);
  try {
    const etape = (e: Suivi["etape"]) => suivre({ resultat: { veille: q.veille, etape: e } satisfies Suivi });
    const vue = await analyseDe(db, { ...q, suivre: etape });
    let a = vue.a;
    // Une nouvelle scène demandée : la recette de la pub reste, seule la scène change.
    if (!vue.neuve && q.consigne) { a = { ...a, scene: await autreScene(a, q.consigne) }; await garderAnalyse(db, q, a); }
    await etape("tournage");
    await startVideos(db, { categorie: etiquette(q.veille), prompt: a.scene.prompt, n: 1, app_slug: q.app, who: q.who, brut: true, ratio: a.scene.ratio, secondes: a.scene.secondes, sans: DEFAUTS });
    await suivre({ statut: "fini" });
  } catch (e) {
    await suivre({ statut: "erreur", erreur: msg(e) });
  }
}

export type EtatScene = { enCours: Suivi["etape"] | null; erreur: string | null; idee: string | null; ambiance: string | null; secondes: number | null; plans: { role: string; duree: number }[]; scenes: { id: string; url: string }[] };

/** Où en est la scène d'une pub, et celles déjà tournées (gardées : rouvrir la fenêtre ne refait rien payer). */
export async function etatScene(db: SupabaseClient, q: { veille: string; app: string; langue: string; who?: string }): Promise<EtatScene> {
  const tag = etiquette(q.veille);
  const enTournage = async () => (await db.from("ads_video_ops").select("name", { count: "exact", head: true }).eq("categorie", tag).eq("app_slug", q.app)).count ?? 0;
  let ops = await enTournage();
  if (ops && q.who) { await followVideos(db, { who: q.who }).catch(() => null); ops = await enTournage(); }
  const [{ data: jobs }, { data: rows }, analyse] = await Promise.all([
    db.from("ads_jobs").select("statut, erreur, resultat, created_at").eq("kind", "style").eq("app_slug", q.app).contains("langues", [q.langue]).eq("resultat->>veille", q.veille).order("created_at", { ascending: false }).limit(1),
    db.from("ads_assets").select("id, fichier, meta, created_at").eq("type", "video").eq("app_slug", q.app).contains("tags", [tag]).order("created_at", { ascending: false }).limit(6),
    lireJson(db, cheminAnalyse(q.veille, q.app, q.langue)) as Promise<AnalyseStyle | null>,
  ]);
  const j = jobs?.[0];
  // Une requête Vercel dure 300 s au plus : au-delà, l'étape a été coupée.
  const vivant = j?.statut === "en_cours" && Date.now() - Date.parse(j.created_at as string) < 6 * 60_000;
  const { data: su } = rows?.length ? await db.storage.from("creas").createSignedUrls(rows.map((r) => r.fichier as string), 3600) : { data: [] };
  const recente = rows?.[0] && j && Date.parse(rows[0].created_at as string) > Date.parse(j.created_at as string);
  const erreur = j?.statut === "erreur" ? (j.erreur as string | null) ?? "Échec" : j?.statut === "en_cours" && !vivant ? "Coupé en route, relance." : j?.statut === "fini" && !ops && !recente ? "Veo a refusé cette scène : demande-en une autre." : null;
  return {
    enCours: vivant ? (j!.resultat as Suivi).etape : ops ? "tournage" : null, erreur,
    idee: analyse?.scene.idee ?? null, ambiance: analyse?.ambiance ?? null, secondes: analyse?.scene.secondes ?? null, plans: (analyse?.plans ?? []).map((p) => ({ role: p.role, duree: p.duree })),
    scenes: (rows ?? []).map((r, i) => ({ id: r.id as string, url: su?.[i]?.signedUrl ?? "" })).filter((x) => x.url),
  };
}

// ---------------------------------------------------------------- étape 2 : les images et le montage

/** Une image neuve pour un plan : dessinée par l'IA, sinon la plus proche trouvée sur Pinterest (droits à vérifier). */
async function imagePlan(db: SupabaseClient, p: PlanStyle, q: { app: string; who: string; veille: string }): Promise<{ id: string; ia: boolean } | null> {
  const nb = await import("@/lib/pubs/nanobanana");
  const img = p.image ? await nb.imageModel(cleGemini()).then((m) => nb.one(cleGemini(), m, `${p.image}\nVertical 9:16, full frame. ${INTERDITS}`, [])).catch(() => null) : null;
  if (img) {
    const id = crypto.randomUUID();
    const chemin = `assets/${q.app}/photos/${id}.${img.mimeType.includes("png") ? "png" : img.mimeType.includes("webp") ? "webp" : "jpg"}`;
    const buf = Buffer.from(img.data, "base64");
    const { error } = await db.storage.from("creas").upload(chemin, buf, { contentType: img.mimeType });
    const { error: e2 } = error ? { error } : await db.from("ads_assets").insert({ id, app_slug: q.app, type: "image", nom: p.image.slice(0, 160), fichier: chemin, taille: buf.length, tags: ["meme-style", "ia"], formats: ["9:16"], source: `ia:${id}`, licence: "Généré par IA (Gemini)", meta: { origine: "ia", prompt: p.image, veille: q.veille }, created_by: q.who });
    if (!e2) return { id, ia: true };
  }
  if (!p.recherche) return null;
  const id = await (await import("@/lib/pubs/photos")).imageSimilaire(db, { recherche: p.recherche, description: p.description, app_slug: q.app, who: q.who }).catch(() => null);
  return id ? { id, ia: false } : null;
}

/** Le montage : chaque plan d'origine devient notre scène, notre image ou notre démo, avec notre texte à la même place. */
export function monterStyle(a: AnalyseStyle, q: { scene: string; images: (string | null)[]; passages: Passage[] }): PlanMontage[] {
  // Les plans du début sont pris d'un bout à l'autre de la scène tournée : sa coupe, vers le milieu, tombe entre deux plans.
  const ouverture = a.plans.filter((p) => p.role === "scene");
  const reste = Math.max(0, a.scene.secondes - 0.1 - ouverture.reduce((s, p) => s + p.duree, 0));
  let dansScene = 0, rang = 0;
  const pris = new Set<number>();
  const passage = (voulu: number) => {
    const libre = voulu >= 0 && voulu < q.passages.length && !pris.has(voulu) ? voulu : q.passages.findIndex((_, i) => !pris.has(i));
    const i = libre >= 0 ? libre : Math.max(0, voulu) % q.passages.length;
    pris.add(i);
    return q.passages[i];
  };
  // Une image ratée est remplacée par une voisine plutôt que par un écran noir.
  const dispo = q.images.filter((x): x is string => Boolean(x));
  return a.plans.map((p, i): PlanMontage => {
    const copie: CopiePlan = {
      masques: [], style: p.style, ...(p.zone ? { cadre: p.zone } : {}), ...(p.ligne ? { taille: p.ligne } : {}),
      ...(p.media && p.role !== "demo" && p.role !== "fin" ? { media: { ...p.media, couleur: p.fond } } : {}),
    };
    // Le moteur ne descend pas sous 0,3 s par plan.
    const commun = { base: -1, duree: Math.max(0.3, p.duree), texte: p.texte, transition: "coupe" as const, copie };
    if (p.role === "scene") {
      const debut = Math.round((dansScene + (ouverture.length > 1 ? (reste * rang) / (ouverture.length - 1) : 0)) * 100) / 100;
      dansScene += p.duree;
      rang++;
      return { ...commun, debut, fond: { type: "video", url: `asset:${q.scene}` } };
    }
    if ((p.role === "demo" || p.role === "fin") && q.passages.length) {
      const m = passage(p.passage);
      return { ...commun, debut: Math.round(Math.max(0, Math.min(m.debut, m.fin - p.duree)) * 100) / 100, fond: { type: "video", url: m.src } };
    }
    const img = q.images[i] ?? (p.role === "image" && dispo.length ? dispo[i % dispo.length] : null);
    return { ...commun, fond: img ? { type: "image", url: `asset:${img}` } : { type: "couleur", couleur: p.fond } };
  });
}

/** Étape 2 : la scène choisie, une image par image d'origine, notre démo et nos textes ; la créa part au rendu. */
export async function recreerStyle(db: SupabaseClient, q: { veille: string; scene: string; app: string; langue?: string; who: string; marque?: Marque }) {
  const langue = q.langue ?? "fr";
  const [{ data: scene }, { data: ad }, passages] = await Promise.all([
    db.from("ads_assets").select("id, meta").eq("id", q.scene).eq("app_slug", q.app).contains("tags", [etiquette(q.veille)]).maybeSingle(),
    db.from("ads_veille").select("id").eq("id", q.veille).single(),
    passagesDemo(db, q.app, langue),
  ]);
  if (!scene || !ad) throw new Error("Tourne d'abord la scène du début.");
  if (!passages.length) throw new Error("Aucune démo de cette app dans les Assets.");
  // La scène sert dans toutes les langues : seuls les textes sont réécrits.
  const { a } = await analyseDe(db, { veille: q.veille, app: q.app, langue, who: q.who });
  // Une image par image d'origine, par petits lots (limites de l'API).
  const images: Awaited<ReturnType<typeof imagePlan>>[] = [];
  for (let i = 0; i < a.plans.length; i += 6) images.push(...(await Promise.all(a.plans.slice(i, i + 6).map((p) => (p.role === "image" ? imagePlan(db, p, q) : null)))));
  const voulues = a.plans.filter((p) => p.role === "image").length, faites = images.filter(Boolean).length;
  if (voulues && !faites) throw new Error("Aucune image n'a pu être faite (IA et Pinterest) : relance dans une minute.");
  const montage = monterStyle(a, { scene: q.scene, images: images.map((x) => x?.id ?? null), passages });
  const musiques = await musiquesDispo(db);
  const favorites = musiques.some((m) => m.favori) ? musiques.filter((m) => m.favori) : musiques;
  const musique = musiques.find((m) => m.id === a.musique) ?? favorites[Math.floor(Math.random() * favorites.length)] ?? null;
  // Rangée dans « Photos qui défilent », le type le plus proche ; tous ses plans sont dans le montage.
  const { data: fmt } = await db.from("ads_formats").select("id").eq("id", "defile-photos").maybeSingle();
  if (!fmt) throw new Error("Type de créa « Photos qui défilent » introuvable.");
  const base = `${code(q.app)}_style_${String(ad.id).slice(-4)}_${langue}`;
  const { data: noms } = await db.from("gen_creas").select("nom").like("nom", `${base}_v%`);
  const version = 1 + Math.max(0, ...(noms ?? []).map((n) => Number(/_v(\d+)$/.exec(n.nom as string)?.[1]) || 0));
  const { PRIORITE } = await import("@/lib/gen/edit");
  const id = crypto.randomUUID(), nom = `${base}_v${version}`, lot = crypto.randomUUID().slice(0, 8);
  // Écrite d'un coup, montage compris : le serveur de montage ne peut pas la prendre à moitié faite.
  const { error } = await db.from("gen_creas").insert({
    id, app_slug: q.app, format_id: fmt.id, nom, langue, hook_texte: a.plans.find((p) => p.texte)?.texte ?? null, tableaux: images.flatMap((x) => (x ? [x.id] : [])), musique: musique?.id ?? null, statut: "en_attente", lot, created_by: q.who, updated_at: PRIORITE(), ...(q.marque?.origine ? { origine: q.marque.origine } : {}),
    // « meme_style » : la pub d'origine à côté dans l'éditeur, pour comparer. Ni ses images ni son son ne sont dans la créa.
    props: { ...(q.marque?.job ? { job: q.marque.job } : {}), montage, outro: false, meme_style: { veille: ad.id, video: a.video ?? `veille/${ad.id}.mp4`, plans: a.plans.map((p) => ({ debut: p.debut, duree: p.duree, type: p.role, texte_original: p.texte_original, texte: p.texte })), duree: a.duree, scene: q.scene } },
  });
  if (error) throw new Error(error.message);
  await db.from("ads_assets").update({ meta: { ...((scene.meta as object | null) ?? {}), veille: ad.id, statut: "gardee" } }).eq("id", q.scene);
  await db.from("ads_veille").update({ statut: "recree", updated_at: new Date().toISOString() }).eq("id", ad.id);
  const pin = images.filter((x) => x && !x.ia).length;
  const demos = montage.filter((m) => m.fond?.type === "video" && m.fond.url !== `asset:${q.scene}`).length;
  return { lot, creas: [{ id, nom }], reponse: `Même style : une scène neuve, ${faites} image${faites > 1 ? "s" : ""} neuve${faites > 1 ? "s" : ""}${pin ? ` (dont ${pin} de Pinterest, droits à vérifier)` : ""}, ${demos} plan${demos > 1 ? "s" : ""} de notre app${musique ? `, musique « ${musique.nom} »` : ", sans musique"}.` };
}
