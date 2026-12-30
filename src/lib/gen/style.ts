import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { callGemini } from "@/lib/assistant/gemini";
import type { Coupes } from "@/lib/gen/coupes";
import { coupesDe, lireJson } from "@/lib/gen/coupes-file";
import { code, PITCH, type Marque } from "@/lib/gen/plan";
import type { Cadre, CopiePlan, PlanMontage } from "@/lib/gen/recipe";
import { copyVeilleVideo } from "@/lib/gen/sons";
import { LANGUES } from "@/lib/pubs/lang";

/**
 * « Refaire dans le même style » : on garde la recette d'une pub (rythme, ambiance, place des textes), jamais ses images ni son son.
 * 1. Le serveur de montage mesure les coupes ; Gemini dit ce qui arrête le pouce et propose 3 scènes neuves au même déclic.
 * 2. Trois images, qu'on choisit, retouche ou décline ; Veo anime la ou les images choisies (voir style-scene.ts).
 * 3. Une image neuve par image d'origine, notre démo, nos textes et une musique de la bibliothèque : la créa part au rendu.
 */

type Role = "scene" | "image" | "demo" | "texte" | "fin";
export type PlanStyle = {
  debut: number; duree: number; role: Role; texte_original: string; texte: string; description: string;
  zone: Cadre | null; style: CopiePlan["style"]; ligne?: number; fond: string; media: Cadre | null;
  /** Image neuve : son prompt (anglais), et une recherche Pinterest de secours. */ image: string; recherche: string;
  /** Image : une vraie œuvre de notre bibliothèque (Artura), à la place d'une image IA. */ oeuvre?: string;
  /** Démo : le numéro du passage de notre app le plus proche. */ passage: number;
};
export type Proposition = { /** La scène en une phrase, en français. */ idee: string; /** Prompt de l'image. */ image: string; /** Prompt de l'animation. */ mouvement: string };
export type Scene = { propositions: Proposition[]; /** Un flash à la coupe entre les plans du début. */ flash: boolean; /** Ce qui arrête le pouce dans l'original, et comment son image est fabriquée. */ declic: string; fabrication: string; ratio: "9:16" | "16:9" };
export type AnalyseStyle = { /** La pub d'origine dans le stockage, pour comparer. */ video?: string; duree: number; app: string; langue: string; ambiance: string; scene: Scene; /** La musique de notre bibliothèque qui va avec. */ musique: string | null; plans: PlanStyle[] };

export const cleGemini = () => { const k = process.env.GEMINI_API_KEY_2 || process.env.GEMINI_API_KEY; if (!k) throw new Error("GEMINI_API_KEY absente."); return k; };
export const msg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 400);
export const etiquette = (veille: string) => `style-${veille}`;
const INTERDITS = "Never any text, letters, numbers, logo, watermark, brand, real celebrity, smoking, weapon, blood or nudity.";
/** Pour la scène du début. Fumer n'est pas interdit : dans certaines pubs, c'est le délire même (à éviter sur TikTok, qui refuse le tabac). */
export const INTERDITS_SCENE = "No text, letters, numbers, logo, brand, watermark or border. No real celebrity, weapon, blood or nudity: statues are always fully draped. Nothing religious.";
/** Les modèles font du cinéma par défaut : sans ces règles, une vidéo moche et drôle devient belle et plate. */
export const REGLES_SCENE = `image : en anglais, 80 à 140 mots, UNE image de la scène, pour un modèle d'image. Le sujet d'abord, en gros (la moitié du cadre), sa tête et ses pieds loin des bords, et ce qu'il fait de ses mains ; puis le décor, ce qui devient fou autour de lui, la palette exacte ; et à la fin la fabrication (type de caméra, défauts, incrustation, saturation). N'écris jamais « cinematic », « epic » ni « majestic » si l'original ne l'est pas : écris plutôt « NOT cinematic, NOT a glossy 3D render ». Compréhensible en une demi-seconde. Si quelqu'un fume dans l'original, le nouveau personnage, clairement adulte, peut fumer aussi : la fumée fait partie du délire. ${INTERDITS_SCENE}
mouvement : en anglais, 50 à 90 mots, pour animer cette image : ce que fait le personnage, ce qui bouge dans le décor, la caméra. Tout bouge dès la première image, un seul plan continu, le personnage ne parle pas.`;

export async function demanderJson<T>(parts: unknown[], responseSchema: object, temperature = 0.7): Promise<T> {
  const res = await callGemini(cleGemini(), "generateContent", { contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", responseSchema, temperature } });
  if (!res.ok) throw new Error(`Analyse impossible (Gemini ${res.status}).`);
  const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  try { return JSON.parse(j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "") as T; } catch { throw new Error("Gemini a rendu une réponse illisible, relance."); }
}

// ---------------------------------------------------------------- notre démo

export type Passage = { src: string; debut: number; fin: number; quoi: string };
/** Un passage qui ne vend rien : mur de paiement, abonnement, écran de défaite, réglages du téléphone. */
const PAS_VENDEUR = /paywall|abonnement|pop-?up|promotion|essai gratuit|d[ée]faite|plus de c(œ|oe)urs|centre de contr[ôo]le/i;

/** Une page de texte qu'on lit : rien ne se passe à l'écran, seulement quand il n'y a pas mieux. */
const LECTURE = /^(on )?(lit |lecture|poursuite de la lecture|avance dans le texte)|d[ée]fil\S* (du|le|des cartes de) texte/i;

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
    const vivants = bons.filter((x) => !LECTURE.test(x.quoi));
    return (vivants.length >= 3 ? vivants : bons).map((x) => ({ src, debut: x.debut, fin: x.fin, quoi: x.quoi }));
  });
}

/** Nos musiques utilisables, sans celles prises telles quelles dans les pubs des concurrents. */
async function musiquesDispo(db: SupabaseClient) {
  const { data } = await db.from("ads_assets").select("id, nom, tags").eq("type", "son").not("source", "is", null).not("tags", "ov", "{extrait-remplace,muet,japonais,rejete,a-valider,concurrent}").order("created_at", { ascending: false }).limit(100);
  const rows = ((data ?? []) as { id: string; nom: string; tags: string[] }[]).filter((s) => !/^son de la pub/i.test(s.nom));
  return rows.map((s) => ({ id: s.id, nom: s.nom, favori: s.tags.includes("favori") }));
}

/** Les vraies œuvres de la bibliothèque d'une app (Artura) : elles parlent mieux d'art qu'une image IA, et ne coûtent rien. */
async function oeuvresDispo(db: SupabaseClient, app: string) {
  const { data } = await db.from("ads_assets").select("id, nom").eq("type", "image").eq("app_slug", app).contains("tags", ["oeuvre"]).order("nom").limit(80);
  return (data ?? []) as { id: string; nom: string }[];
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
export const PROPOSITIONS = { type: "ARRAY", items: { type: "OBJECT", properties: { idee: TEXTE, image: TEXTE, mouvement: TEXTE }, required: ["idee", "image", "mouvement"], propertyOrdering: ["idee", "image", "mouvement"] } };
export const propre = (l: unknown): Proposition[] => (Array.isArray(l) ? (l as Partial<Proposition>[]) : []).filter((p) => p.image?.trim()).map((p) => ({ idee: String(p.idee ?? "").trim().slice(0, 300), image: p.image!.trim().slice(0, 1800), mouvement: String(p.mouvement ?? "").trim().slice(0, 1200) }));
const SCHEMA = {
  type: "OBJECT",
  properties: {
    declic: TEXTE, fabrication: TEXTE, ambiance: TEXTE, propositions: PROPOSITIONS, musique: { type: "INTEGER" },
    plans: { type: "ARRAY", items: { type: "OBJECT", properties: {
      numero: { type: "INTEGER" }, role: { type: "STRING", enum: ["scene", "image", "demo", "texte", "fin"] }, lignes_original: LIGNES, lignes: LIGNES, description: TEXTE,
      zone: NOMBRES, style: { type: "STRING", enum: ["boite_blanche", "boite_noire", "blanc", "blanc_contour", "noir"] }, fond: TEXTE, media: NOMBRES, image: TEXTE, recherche: TEXTE, oeuvre: { type: "INTEGER" }, passage: { type: "INTEGER" },
    }, required: ["numero", "role", "lignes_original", "lignes", "description", "zone", "style", "fond", "media", "image", "recherche", "oeuvre", "passage"] } },
  },
  required: ["declic", "fabrication", "ambiance", "propositions", "musique", "plans"],
  // Il doit d'abord comprendre la scène d'origine, puis en proposer une.
  propertyOrdering: ["declic", "fabrication", "ambiance", "propositions", "musique", "plans"],
};

type Brut = { musique?: number; declic?: string; fabrication?: string; ambiance?: string; propositions?: unknown; plans?: (Omit<PlanStyle, "zone" | "media" | "debut" | "duree" | "texte" | "texte_original" | "ligne" | "oeuvre"> & { numero: number; oeuvre: number; lignes_original: string[]; lignes: string[]; zone: unknown; media: unknown })[] };

/** Gemini regarde une image de chaque plan mesuré : ce qu'il est, son texte réécrit pour notre app, et de quoi refaire son image. */
export async function analyser(q: { coupes: Coupes; app: string; langue: string; passages: Passage[]; musiques: { id: string; nom: string }[]; oeuvres?: { id: string; nom: string }[]; page?: string | null; consigne?: string }): Promise<AnalyseStyle> {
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
- image (plans « image » seulement) : en anglais, 30 à 60 mots, le prompt d'une image NEUVE dans exactement le même traitement (couleurs, ou noir et blanc pur sans teinte crème ni sépia, grain, contraste, type d'image : gravure, scan, photo, microscope…) mais avec un sujet DIFFÉRENT qui parle clairement de notre app et illustre le texte affiché dessus : quelqu'un qui coupe avant la démo doit avoir deviné de quoi parle l'app. Pas de décor vague ni de schéma générique. Chaque plan a un sujet différent. ${INTERDITS} ;
- oeuvre (plans « image » seulement) : ${q.oeuvres?.length ? `le numéro d'une vraie œuvre de notre bibliothèque, qui remplace cette image. Prends les plus célèbres, reconnaissables en un quart de seconde, une différente par plan, et choisis-les ENSEMBLE pour illustrer le mot fort du texte (« cultivent leur œil » : les regards les plus connus de la peinture). La plus forte sur le plan le plus long. -1 si aucune ne va :\n${q.oeuvres.map((o, i) => `  ${i}. ${o.nom}`).join("\n")}` : "-1"} ;
- recherche (plans « image » seulement) : 3 à 6 mots en anglais pour trouver une image du même genre sur Pinterest ;
- passage (plans « demo » et « fin ») : le numéro du passage de notre app le plus proche de ce qu'on voit ; -1 sinon. Prends des passages différents d'un plan à l'autre, dans l'ordre de l'app, ceux où l'écran bouge et montre ce que l'app a d'unique (un geste, un zoom, un jeu, un résultat) ; évite les pages de texte qui défilent.
${q.passages.map((p, i) => `  ${i}. ${p.quoi}`).join("\n")}

Et pour la scène du début, le plus important : c'est elle qui arrête le pouce. Regarde bien toutes ses images avant de répondre.
- declic : en deux phrases, en français, ce qui la rend impossible à zapper : qui fait quoi, le DÉCALAGE (un geste banal dans un décor délirant, un personnage qui n'a rien à faire là, quelqu'un de calme au milieu du chaos…), l'humour ou le malaise. Sois concret : « une ambiance surréaliste » ne dit rien ;
- fabrication : en deux phrases, en français, comment l'image est FAITE : caméra (téléphone, caméscope, cinéma), propre ou crade, incrustation ratée ou réaliste, saturation, noirs, grain, compression, cadrage, place du sujet, nombre de plans et ce qui se passe à la coupe (flash…) ;
- ambiance : en une phrase, en français, ce qui fait son style (couleurs, lumière, registre, mouvement) ;
- propositions : 3 scènes NEUVES, très différentes l'une de l'autre (autre personnage, autre lieu, autre folie), chacune avec idee, image et mouvement. idee : la scène en une phrase, en français. Chacune garde le MÊME déclic (même genre de décalage, même calme ou même folie, même niveau d'absurde, au moins aussi fort) et la MÊME fabrication, mais TOUT ce qu'on voit change : personnage, costume, chaussures, accessoires, lieu et ce qu'il y a au loin ; ne reprends aucun de ces éléments de l'original. Ce qui devient fou (le ciel, le sol, les objets) vient du monde de notre app. Pousse le délire : si on peut la décrire comme « belle » ou « épique », elle est ratée. Pas de personnage qui ressemble à une figure religieuse. Un spectateur qui connaît la pub d'origine ne doit pas y voir une copie ;
- musique : le numéro de la musique qui va le mieux avec cette ambiance et ce rythme :
${q.musiques.map((m, i) => `  ${i}. ${m.nom}`).join("\n")}
${REGLES_SCENE}${q.consigne ? `\nDemande de notre équipe, à suivre en priorité pour les 3 scènes : « ${q.consigne} »` : ""}`;
  const out = await demanderJson<Brut>([...vues, { text: consigne }], SCHEMA);
  return { ...assembler(out, q), musique: q.musiques[Number(out.musique)]?.id ?? null };
}

const lignes = (l: unknown) => (Array.isArray(l) ? l : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 8).map((x) => x.slice(0, 120));
/** Hauteur d'une ligne, déduite du rectangle du texte : une boîte ajoute une marge, un texte nu est serré au ras des lettres. */
const hauteurLigne = (z: Cadre, n: number, style: CopiePlan["style"]) => Math.round(Math.min(0.12, (z.y1 - z.y0) / (style.startsWith("boite") ? n + 0.8 : n - 0.22)) * 1000) / 1000;

/** … sans dépasser ce qui fait tenir la ligne la plus longue dans sa largeur (écran 9:16, une lettre fait environ la moitié de sa taille) : sinon elle se coupe en deux. */
const largeurLigne = (z: Cadre, l: string[]) => ((z.x1 - z.x0) * 9 * 1.28) / (16 * 0.52 * Math.max(8, ...l.map((x) => x.length)));

/** Les réponses de Gemini recollées aux plans mesurés, nettoyées, et les plans trop courts d'une même suite réunis. */
export function assembler(out: Brut, q: { coupes: Coupes; app: string; langue: string; oeuvres?: { id: string }[] }): Omit<AnalyseStyle, "musique"> {
  const par = new Map((out.plans ?? []).map((p) => [Number(p.numero), p]));
  const plans: PlanStyle[] = q.coupes.plans.map((c, i) => {
    const p = par.get(i);
    if (!p) throw new Error("L'analyse a oublié un plan, relance.");
    const zone = cadre(p.zone), avant = lignes(p.lignes_original);
    return {
      debut: c.debut, duree: c.duree, role: p.role, texte_original: avant.join("\n"), texte: lignes(p.lignes).join("\n"), description: String(p.description ?? "").slice(0, 160),
      zone, style: p.style, ligne: zone && avant.length ? Math.round(Math.min(hauteurLigne(zone, avant.length, p.style), largeurLigne(zone, lignes(p.lignes))) * 1000) / 1000 : undefined, fond: /^#[0-9a-f]{6}$/i.test(String(p.fond)) ? String(p.fond) : "#000000", media: bande(p.media),
      image: String(p.image ?? "").slice(0, 900), recherche: String(p.recherche ?? "").slice(0, 80), passage: Number.isInteger(p.passage) ? p.passage : -1, oeuvre: q.oeuvres?.[Number(p.oeuvre)]?.id,
    };
  });
  // Une « scène » plus loin dans la pub est une illustration comme une autre : seule l'ouverture est tournée.
  const premier = plans.findIndex((p) => p.role !== "scene");
  const propositions = propre(out.propositions).slice(0, 3);
  if (premier === 0 || !propositions.length) throw new Error("Cette pub ne commence pas par une scène à refaire : utilise « Recréer fidèlement » ou « Nouvelle, avec en exemple ».");
  if (premier > 0) for (const p of plans.slice(premier)) if (p.role === "scene") p.role = "image";
  const unis = reunir(plans);
  const ouverture = unis.filter((p) => p.role === "scene");
  const m = ouverture[0].media;
  // Une bande plus large que haute demande une vidéo en paysage (sinon on n'en verrait qu'une tranche).
  const paysage = m ? (m.x1 - m.x0) * 9 > (m.y1 - m.y0) * 16 : false;
  return {
    duree: q.coupes.duree, app: q.app, langue: q.langue, ambiance: String(out.ambiance ?? "").slice(0, 300),
    scene: { propositions, flash: q.coupes.plans.some((c, i) => c.flash && plans[i]?.role === "scene"), declic: String(out.declic ?? "").slice(0, 500), fabrication: String(out.fabrication ?? "").slice(0, 500), ratio: paysage ? "16:9" : "9:16" },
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

// ---------------------------------------------------------------- étape 1 : la scène

export const cheminAnalyse = (veille: string, app: string, langue: string) => `veille/${veille}.${app}.${langue}.style.json`;
export type Suivi = { veille: string; etape: "coupes" | "analyse" | "images" | "tournage"; /** Les vidéos demandées, dans l'ordre des plans, et les images dont elles partent. */ ops?: string[]; images?: string[] };

/** La vidéo de la pub dans notre stockage : ajoutée à la main, déjà copiée, ou copiée de Meta. */
async function videoDe(db: SupabaseClient, ad: { id: string; fichier: string | null; video_url: string | null }) {
  return /^veille\/.+\.(mp4|mov|webm)$/i.test(ad.fichier ?? "") ? ad.fichier! : copyVeilleVideo(db, ad);
}

/** L'analyse de la pub pour cette app et cette langue : gardée, ou faite maintenant. */
export async function analyseDe(db: SupabaseClient, q: { veille: string; app: string; langue: string; who: string; consigne?: string; suivre?: (etape: Suivi["etape"]) => PromiseLike<unknown> }): Promise<{ a: AnalyseStyle; neuve: boolean }> {
  const deja = (await lireJson(db, cheminAnalyse(q.veille, q.app, q.langue))) as AnalyseStyle | null;
  if (deja) return { a: deja, neuve: false };
  const { data: ad } = await db.from("ads_veille").select("id, page_name, fichier, video_url").eq("id", q.veille).single();
  if (!ad) throw new Error("Pub introuvable.");
  const video = await videoDe(db, ad as { id: string; fichier: string | null; video_url: string | null });
  const coupes = await coupesDe(db, q.veille, video, q.who);
  await q.suivre?.("analyse");
  const a = { ...(await analyser({ coupes, app: q.app, langue: q.langue, passages: await passagesDemo(db, q.app, q.langue), musiques: await musiquesDispo(db), oeuvres: await oeuvresDispo(db, q.app), page: ad.page_name as string | null, consigne: q.consigne })), video };
  await garderAnalyse(db, q, a);
  return { a, neuve: true };
}
async function garderAnalyse(db: SupabaseClient, q: { veille: string; app: string; langue: string }, a: AnalyseStyle) {
  const { error } = await db.storage.from("creas").upload(cheminAnalyse(q.veille, q.app, q.langue), JSON.stringify(a), { contentType: "application/json", upsert: true });
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------- étape 2 : les images et le montage

/** Largeur et hauteur d'un JPEG ou d'un PNG, lues dans son en-tête. */
function tailleImage(b: Buffer): { w: number; h: number } | null {
  if (b.length > 24 && b.toString("ascii", 1, 4) === "PNG") return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2)) if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1])) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
  return null;
}
/** Le cadrage 9:16 d'un détail : en gros, juste sous le texte quand il est en haut, sans trop agrandir l'image ni en sortir. */
export function cadrerDetail(t: { w: number; h: number }, d: Cadre, texte: Cadre | null): Cadre {
  const haut = texte && texte.y0 < 0.5 ? Math.min(0.55, texte.y1 + 0.02) : 0.2;
  const dl = (d.x1 - d.x0) * t.w, dh = (d.y1 - d.y0) * t.h;
  let l = Math.min(t.w, (t.h * 9) / 16, Math.max(dl / 0.75, (dh / Math.max(0.3, 0.92 - haut)) * (9 / 16), t.w * 0.36));
  // Un visage tout en haut de l'œuvre passerait sous le texte : on se rapproche jusqu'à ce qu'il soit dessous.
  const sous = ((d.y0 * t.h) / haut) * (9 / 16);
  if (l > sous) l = Math.min(l, Math.max(sous, dl / 0.9, t.w * 0.3));
  const h = (l * 16) / 9;
  const x = Math.max(0, Math.min(t.w - l, ((d.x0 + d.x1) / 2) * t.w - l / 2)), y = Math.max(0, Math.min(t.h - h, d.y0 * t.h - haut * h));
  return { x0: x / t.w, y0: y / t.h, x1: (x + l) / t.w, y1: (y + h) / t.h };
}
/** Le visage d'une œuvre (sinon son détail le plus fort), trouvé par Gemini ; sans réponse, l'œuvre est montrée en entier. */
async function cadrerOeuvre(db: SupabaseClient, id: string, texte: Cadre | null): Promise<{ zoom?: Cadre } | null> {
  const { data: a } = await db.from("ads_assets").select("fichier, meta").eq("id", id).maybeSingle();
  const meta = (a?.meta ?? {}) as { detail?: { taille: { w: number; h: number }; zone: Cadre } };
  // Trouvé une fois, gardé avec l'œuvre.
  if (meta.detail) return { zoom: cadrerDetail(meta.detail.taille, meta.detail.zone, texte) };
  const { data } = a ? await db.storage.from("creas").download(a.fichier as string) : { data: null };
  if (!data) return null;
  const b = Buffer.from(await data.arrayBuffer()), t = tailleImage(b);
  const r = t ? await demanderJson<{ detail?: unknown }>([{ inlineData: { mimeType: b[0] === 0xff ? "image/jpeg" : "image/png", data: b.toString("base64") } }, { text: "detail : le rectangle [ymin, xmin, ymax, xmax], en millièmes de la hauteur et de la largeur, du visage principal de cette œuvre, des sourcils au menton. Sans visage, son détail le plus frappant." }], { type: "OBJECT", properties: { detail: NOMBRES }, required: ["detail"] }, 0).catch(() => null) : null;
  const d = cadre(r?.detail);
  if (t && d) await db.from("ads_assets").update({ meta: { ...meta, detail: { taille: t, zone: d } } }).eq("id", id);
  return t && d ? { zoom: cadrerDetail(t, d, texte) } : {};
}

/** Une image neuve pour un plan : une vraie œuvre de la bibliothèque, sinon dessinée par l'IA, sinon la plus proche trouvée sur Pinterest (droits à vérifier). */
async function imagePlan(db: SupabaseClient, p: PlanStyle, q: { app: string; who: string; veille: string }): Promise<{ id: string; ia: boolean; zoom?: Cadre } | null> {
  if (p.oeuvre) {
    const o = await cadrerOeuvre(db, p.oeuvre, p.zone).catch(() => null);
    if (o) return { id: p.oeuvre, ia: true, ...o };
  }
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

/** Les durées des plans du début (la scène à refaire). */
export const ouvertureDe = (a: Pick<AnalyseStyle, "plans">) => a.plans.filter((p) => p.role === "scene").map((p) => p.duree);
/** Quel clip sert à quel plan du début, à partir de quand, et la durée à faire tourner pour chaque clip. Un clip utilisé deux fois est pris d'un bout à l'autre. */
export function decouperClips(durees: number[], clips: number) {
  const n = Math.max(1, Math.min(clips, durees.length || 1));
  const secondes = Array.from({ length: n }, (_, c) => { const t = durees.reduce((s, d, i) => (i % n === c ? s + d : s), 0); return (t <= 4 ? 4 : t <= 6 ? 6 : 8) as 4 | 6 | 8; });
  const plans = durees.map((_, i) => {
    const clip = i % n, meme = durees.map((d, k) => ({ d, k })).filter((x) => x.k % n === clip), rang = meme.findIndex((x) => x.k === i);
    const reste = Math.max(0, secondes[clip] - 0.1 - meme.reduce((s, x) => s + x.d, 0));
    const avant = meme.slice(0, rang).reduce((s, x) => s + x.d, 0);
    return { clip, debut: Math.round((avant + (meme.length > 1 ? (reste * rang) / (meme.length - 1) : 0)) * 100) / 100 };
  });
  return { plans, secondes };
}

/** Notre démo : l'écran du téléphone en entier, jamais coupé, et notre texte au-dessus plutôt que sur celui de l'app. */
export function placerDemo(p: Pick<PlanStyle, "texte" | "style" | "fond" | "ligne">): Partial<CopiePlan> & Pick<CopiePlan, "media"> {
  const lignes = p.texte ? p.texte.split("\n").length : 0, taille = Math.max(0.026, Math.min(0.036, p.ligne ?? 0.03));
  const bas = lignes ? 0.07 + lignes * taille + 0.02 : 0.04;
  // Texte blanc sans boîte : fond sombre ; sinon le fond clair de la pub d'origine, ou un blanc cassé.
  const n = /^#[0-9a-f]{6}$/i.test(p.fond) ? parseInt(p.fond.slice(1), 16) : 0, clair = ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 170;
  const couleur = p.style === "blanc" || p.style === "blanc_contour" ? "#0b0b0c" : clair ? p.fond : "#f4efe6";
  return { ...(lignes ? { taille, cadre: { x0: 0.06, x1: 0.94, y0: 0.07, y1: bas } } : {}), media: { x0: 0.05, x1: 0.95, y0: bas + 0.02, y1: 0.97, couleur, telephone: true } };
}

/** Le montage : chaque plan d'origine devient notre scène, notre image ou notre démo, avec notre texte à la même place. */
export function monterStyle(a: AnalyseStyle, q: { /** Les vidéos du début, dans l'ordre des plans. */ clips: string[]; images: ({ id: string; zoom?: Cadre } | null)[]; passages: Passage[] }): PlanMontage[] {
  const debuts = decouperClips(ouvertureDe(a), q.clips.length);
  let rang = 0;
  const pris = new Set<number>();
  const passage = (voulu: number) => {
    const libre = voulu >= 0 && voulu < q.passages.length && !pris.has(voulu) ? voulu : q.passages.findIndex((_, i) => !pris.has(i));
    const i = libre >= 0 ? libre : Math.max(0, voulu) % q.passages.length;
    pris.add(i);
    return i;
  };
  // Notre démo avance toujours dans le sens de l'app : les passages d'un même enregistrement restent dans l'ordre, jamais de retour en arrière.
  const demos = q.passages.length ? a.plans.filter((p) => p.role === "demo" || p.role === "fin").map((p) => passage(p.passage)) : [];
  const source = (i: number) => demos.findIndex((x) => q.passages[x].src === q.passages[i].src);
  const suite = [...demos].sort((x, y) => source(x) - source(y) || q.passages[x].debut - q.passages[y].debut);
  // Une image ratée est remplacée par une voisine plutôt que par un écran noir.
  const dispo = q.images.filter((x) => x !== null);
  return a.plans.map((p, i): PlanMontage => {
    const copie: CopiePlan = {
      masques: [], style: p.style, ...(p.zone ? { cadre: p.zone } : {}), ...(p.ligne ? { taille: p.ligne } : {}),
      ...(p.media && p.role !== "demo" && p.role !== "fin" ? { media: { ...p.media, couleur: p.fond } } : {}),
    };
    // Le moteur ne descend pas sous 0,3 s par plan.
    const commun = { base: -1, duree: Math.max(0.3, p.duree), texte: p.texte, transition: "coupe" as const, copie };
    if (p.role === "scene") {
      const d = debuts.plans[rang++];
      return { ...commun, ...(rang > 1 && a.scene.flash ? { transition: "flash" as const } : {}), debut: d.debut, fond: { type: "video", url: `asset:${q.clips[d.clip]}` } };
    }
    if ((p.role === "demo" || p.role === "fin") && q.passages.length) {
      const m = q.passages[suite.shift()!];
      return { ...commun, copie: { ...copie, ...placerDemo(p) }, debut: Math.round(Math.max(0, Math.min(m.debut, m.fin - p.duree)) * 100) / 100, fond: { type: "video", url: m.src } };
    }
    const img = q.images[i] ?? (p.role === "image" && dispo.length ? dispo[i % dispo.length] : null);
    return { ...commun, ...(img?.zoom ? { copie: { ...copie, zoom: img.zoom } } : {}), fond: img ? { type: "image", url: `asset:${img.id}` } : { type: "couleur", couleur: p.fond } };
  });
}

/** Les vidéos d'une scène tournée (un travail « style »), dans l'ordre des plans. */
async function clipsDe(db: SupabaseClient, q: { scene: string; veille: string; app: string }) {
  const { data: job } = await db.from("ads_jobs").select("resultat").eq("id", q.scene).eq("kind", "style").eq("app_slug", q.app).maybeSingle();
  const r = job?.resultat as { veille?: string; ops?: string[] } | null;
  if (!r?.ops?.length || r.veille !== q.veille) return [];
  const { data } = await db.from("ads_assets").select("id, source, meta").in("source", r.ops.map((o) => `veo:${o}`));
  return r.ops.flatMap((o) => { const x = data?.find((d) => d.source === `veo:${o}`); return x ? [{ id: x.id as string, meta: (x.meta ?? {}) as object }] : []; });
}

/** Étape 2 : la scène choisie, une image par image d'origine, notre démo et nos textes ; la créa part au rendu. */
export async function recreerStyle(db: SupabaseClient, q: { veille: string; scene: string; app: string; langue?: string; who: string; marque?: Marque }) {
  const langue = q.langue ?? "fr";
  const [clips, { data: ad }, passages] = await Promise.all([
    clipsDe(db, q),
    db.from("ads_veille").select("id").eq("id", q.veille).single(),
    passagesDemo(db, q.app, langue),
  ]);
  if (!clips.length || !ad) throw new Error("Anime d'abord une image pour le début.");
  if (!passages.length) throw new Error("Aucune démo de cette app dans les Assets.");
  // La scène sert dans toutes les langues : seuls les textes sont réécrits.
  const { a } = await analyseDe(db, { veille: q.veille, app: q.app, langue, who: q.who });
  // Une image par image d'origine, par petits lots (limites de l'API).
  const images: Awaited<ReturnType<typeof imagePlan>>[] = [];
  for (let i = 0; i < a.plans.length; i += 6) images.push(...(await Promise.all(a.plans.slice(i, i + 6).map((p) => (p.role === "image" ? imagePlan(db, p, q) : null)))));
  const voulues = a.plans.filter((p) => p.role === "image").length, faites = images.filter(Boolean).length;
  if (voulues && !faites) throw new Error("Aucune image n'a pu être faite (IA et Pinterest) : relance dans une minute.");
  const montage = monterStyle(a, { clips: clips.map((c) => c.id), images, passages });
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
  for (const c of clips) await db.from("ads_assets").update({ meta: { ...c.meta, veille: ad.id, statut: "gardee" } }).eq("id", c.id);
  await db.from("ads_veille").update({ statut: "recree", updated_at: new Date().toISOString() }).eq("id", ad.id);
  const oeuvres = a.plans.filter((p, i) => p.oeuvre && images[i]?.id === p.oeuvre).length;
  const pin = images.filter((x) => x && !x.ia).length;
  const demos = montage.filter((m) => m.fond?.type === "video" && !clips.some((c) => m.fond?.type === "video" && m.fond.url === `asset:${c.id}`)).length;
  return { lot, creas: [{ id, nom }], reponse: `Même style : une scène neuve, ${faites} image${faites > 1 ? "s" : ""}${oeuvres ? ` (dont ${oeuvres} vraie${oeuvres > 1 ? "s" : ""} œuvre${oeuvres > 1 ? "s" : ""})` : ""}${pin ? ` (dont ${pin} de Pinterest, droits à vérifier)` : ""}, ${demos} plan${demos > 1 ? "s" : ""} de notre app${musique ? `, musique « ${musique.nom} »` : ", sans musique"}.` };
}
