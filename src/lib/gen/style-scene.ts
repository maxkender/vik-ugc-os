import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lireJson } from "@/lib/gen/coupes-file";
import { PITCH } from "@/lib/gen/plan";
import { analyseDe, cheminAnalyse, cleGemini, decouperClips, demanderJson, etiquette, INTERDITS_SCENE, msg, ouvertureDe, passagesDemo, propre, PROPOSITIONS, REGLES_SCENE, type AnalyseStyle, type Proposition, type Suivi } from "@/lib/gen/style";
import type { Img } from "@/lib/pubs/nanobanana";
import { followVideos, startVideos } from "@/lib/pubs/veo";

/**
 * « Refaire dans le même style », la scène du début : on choisit d'abord une image (quelques centimes),
 * puis Veo anime celle qu'on a choisie. On ne paie jamais une vidéo sans savoir à quoi elle ressemble.
 */

type Cible = { veille: string; app: string; langue: string; who: string };
/** variantes : 4 images neuves, autour de celle choisie s'il y en a une ; retouche : la demande appliquée à l'image choisie ; angle : le même personnage pour le 2e plan. */
export type ModeImage = "variantes" | "retouche" | "angle";
type MetaImage = Proposition & { origine: "ia"; veille: string; ratio: "9:16" | "16:9"; /** Durées des plans du début de la pub. */ plans: number[] };
type ImageScene = { id: string; fichier: string; meta: MetaImage };

const etiquetteImage = (veille: string) => `style-img-${veille}`;
/** Défauts vus aux essais : faux affichage de caméscope, bords sales, écran en miroir, halo autour du personnage. */
const DEFAUTS = "on-screen text, letters, numbers, camera overlay, timestamp, subtitles, borders, tape static, split screen, mirrored duplicate, white outline around the person, extra people, morphing face, nudity";
const MAX_IMAGES = 24;

async function imagesDe(db: SupabaseClient, q: Pick<Cible, "veille" | "app">, ids: string[]): Promise<ImageScene[]> {
  if (!ids.length) return [];
  const { data } = await db.from("ads_assets").select("id, fichier, meta").in("id", ids.slice(0, 2)).eq("app_slug", q.app).contains("tags", [etiquetteImage(q.veille)]);
  // Dans l'ordre du choix : la première est le premier plan.
  const l = ids.slice(0, 2).flatMap((id) => (data ?? []).filter((d) => d.id === id)) as ImageScene[];
  if (l.length !== Math.min(2, ids.length)) throw new Error("Image introuvable, recharge la page.");
  return l;
}
async function lireImage(db: SupabaseClient, chemin: string): Promise<Img> {
  const { data, error } = await db.storage.from("creas").download(chemin);
  if (error || !data) throw new Error("Image illisible dans le stockage.");
  return { mimeType: /\.png$/i.test(chemin) ? "image/png" : /\.webp$/i.test(chemin) ? "image/webp" : "image/jpeg", data: Buffer.from(await data.arrayBuffer()).toString("base64") };
}

/** Un travail en fond pour cette pub et cette app ; un seul à la fois. */
async function ouvrir(db: SupabaseClient, q: Cible, etape: Suivi["etape"]) {
  const { data: ad } = await db.from("ads_veille").select("id, media").eq("id", q.veille).maybeSingle();
  if (!ad) throw new Error("Pub introuvable.");
  if (ad.media !== "video") throw new Error("Ça ne marche que pour une pub vidéo.");
  // Vérifié avant toute dépense.
  if (!(await passagesDemo(db, q.app, q.langue)).length) throw new Error("Aucune démo de cette app : ajoute une vidéo de son écran dans Assets › Démos de l'app, puis relance.");
  if ((await etatScene(db, q)).enCours) throw new Error("Il y a déjà un travail en cours pour cette pub.");
  const { data: job, error } = await db.from("ads_jobs").insert({ kind: "style", statut: "en_cours", app_slug: q.app, langues: [q.langue], token_hash: "-", created_by: q.who, resultat: { veille: q.veille, etape } satisfies Suivi }).select("id").single();
  if (error || !job) throw new Error(error?.message ?? "Lancement impossible.");
  return job.id as string;
}
const suivre = (db: SupabaseClient, job: string, extra: object) => db.from("ads_jobs").update({ updated_at: new Date().toISOString(), ...extra }).eq("id", job);

// ---------------------------------------------------------------- les images

export type DemandeImages = Cible & { mode?: ModeImage; images?: string[]; consigne?: string };

export async function commencerImages(db: SupabaseClient, q: DemandeImages) {
  const choisies = await imagesDe(db, q, q.images ?? []);
  if ((q.mode === "retouche" || q.mode === "angle") && !choisies.length) throw new Error("Choisis d'abord une image.");
  if (q.mode === "retouche" && !q.consigne) throw new Error("Écris ce qui doit changer dans l'image.");
  return ouvrir(db, q, q.mode ? "images" : "coupes");
}

/** D'autres scènes au même déclic, selon la demande, autour de l'image choisie s'il y en a une. */
async function autres(a: AnalyseStyle, q: { consigne?: string; choisie?: { idee: string; image: Img }; deja: string[] }): Promise<Proposition[]> {
  const out = await demanderJson<{ propositions?: unknown }>([
    ...(q.choisie ? [{ text: "Image choisie par l'équipe :" }, { inlineData: q.choisie.image }] : []),
    { text: `On cherche la scène d'ouverture d'une pub pour notre app. ${PITCH[a.app] ?? a.app}
Ce qui arrête le pouce dans la pub qui nous inspire, à garder : ${a.scene.declic}
Comment son image est faite, à garder : ${a.scene.fabrication}
Texte affiché dessus : « ${a.plans.find((p) => p.texte)?.texte ?? ""} »
Scènes déjà proposées, à ne pas refaire : ${q.deja.join(" | ") || "aucune"}
${q.choisie ? `L'équipe aime l'image jointe (« ${q.choisie.idee} »). propositions : 4 variations autour d'elle. On garde son idée et son personnage, on change franchement le cadrage, le ciel ou le décor, la tenue ou ce qui devient fou ; une des 4 en gros plan.` : "propositions : 4 scènes très différentes l'une de l'autre."}${q.consigne ? `\nDemande de l'équipe, à suivre à la lettre : « ${q.consigne} »` : ""}
idee : la scène en une phrase, en français. ${REGLES_SCENE}` },
  ], { type: "OBJECT", properties: { propositions: PROPOSITIONS }, required: ["propositions"] }, 0.9);
  const l = propre(out.propositions).slice(0, 4);
  if (!l.length) throw new Error("Pas de nouvelle scène proposée, relance.");
  return l;
}

/** Une image de la scène, rangée dans les assets. */
async function dessiner(db: SupabaseClient, q: Cible, p: Proposition, consigne: string, refs: Img[], base: Pick<MetaImage, "ratio" | "plans">): Promise<string> {
  const nb = await import("@/lib/pubs/nanobanana");
  const img = await nb.one(cleGemini(), await nb.imageModel(cleGemini()), `${consigne}\nOne single full-bleed ${base.ratio} frame. ${INTERDITS_SCENE}`, refs, base.ratio);
  if (!img) throw new Error("L'image n'a pas pu être faite, relance.");
  const id = crypto.randomUUID();
  const chemin = `assets/${q.app}/photos/${id}.${img.mimeType.includes("png") ? "png" : img.mimeType.includes("webp") ? "webp" : "jpg"}`;
  const buf = Buffer.from(img.data, "base64");
  const { error } = await db.storage.from("creas").upload(chemin, buf, { contentType: img.mimeType });
  if (error) throw new Error(error.message);
  const meta: MetaImage = { origine: "ia", veille: q.veille, ...p, ratio: base.ratio, plans: base.plans };
  const { error: e2 } = await db.from("ads_assets").insert({ id, app_slug: q.app, type: "image", nom: (p.idee || p.image).slice(0, 160), fichier: chemin, taille: buf.length, tags: ["meme-style", "ia", etiquetteImage(q.veille)], formats: [base.ratio], source: `ia:${id}`, licence: "Généré par IA (Gemini)", meta, created_by: q.who });
  if (e2) throw new Error(e2.message);
  return id;
}

export async function faireImages(db: SupabaseClient, q: DemandeImages & { job: string }) {
  try {
    const etape = (e: Suivi["etape"]) => suivre(db, q.job, { resultat: { veille: q.veille, etape: e } satisfies Suivi });
    const choisies = await imagesDe(db, q, q.images ?? []);
    const refs = await Promise.all(choisies.map((c) => lireImage(db, c.fichier)));
    let travaux: Promise<string>[];
    if (q.mode === "retouche" || q.mode === "angle") {
      const m = choisies[0].meta, p: Proposition = { idee: m.idee, image: m.image, mouvement: m.mouvement };
      travaux = q.mode === "retouche"
        ? [dessiner(db, q, { ...p, idee: `${p.idee} (${q.consigne})`.slice(0, 300) }, `Edit the FIRST image. Keep absolutely everything else identical (character, pose, outfit, setting, framing, light). Apply only this request, written in French: « ${q.consigne} ».${refs[1] ? " The SECOND image is only a reference for what the request takes from it." : ""}`, refs, m)]
        : [dessiner(db, q, p, `New shot of the exact same scene right after a cut, with the exact same character as in the reference image (same face, outfit and accessories) and the same sky, colors and weather. Much closer: from the waist up, the face, the hands and what they are doing are big, and the effect of that action fills the other half of the frame.${q.consigne ? ` Also follow this request, written in French: « ${q.consigne} ».` : ""}`, refs.slice(0, 1), m)];
    } else {
      const vue = await analyseDe(db, { ...q, suivre: etape });
      const a = vue.a, base = { ratio: a.scene.ratio, plans: ouvertureDe(a) };
      const { data: faites } = await db.from("ads_assets").select("meta").eq("app_slug", q.app).contains("tags", [etiquetteImage(q.veille)]).order("created_at", { ascending: false }).limit(12);
      const deja = (faites ?? []).map((f) => (f.meta as MetaImage).idee);
      await etape("images");
      // Première fois : les 3 propositions de l'analyse. Ensuite : 4 nouvelles.
      const props = !q.mode && !deja.length ? a.scene.propositions : await autres(a, { consigne: q.consigne, choisie: refs[0] ? { idee: choisies[0].meta.idee, image: refs[0] } : undefined, deja });
      travaux = props.map((p) => dessiner(db, q, p, `${refs[0] ? "Same character as in the reference image, but a completely new shot. " : ""}${p.image}`, refs.slice(0, 1), base));
    }
    // Une image ratée n'annule pas les autres.
    const faites = await Promise.allSettled(travaux);
    const rate = faites.find((f) => f.status === "rejected");
    if (rate && faites.every((f) => f.status === "rejected")) throw rate.reason;
    await suivre(db, q.job, { statut: "fini", resultat: { veille: q.veille, etape: "images" } satisfies Suivi });
  } catch (e) {
    await suivre(db, q.job, { statut: "erreur", erreur: msg(e) });
  }
}

// ---------------------------------------------------------------- l'animation

export async function commencerScene(db: SupabaseClient, q: Cible & { images: string[] }) {
  if (!(await imagesDe(db, q, q.images)).length) throw new Error("Choisis d'abord une image.");
  return ouvrir(db, q, "tournage");
}

/** Veo anime l'image choisie, ou les deux (une par plan). */
export async function tournerScene(db: SupabaseClient, q: Cible & { job: string; images: string[] }) {
  const ops: string[] = [];
  const suivi = (): Suivi => ({ veille: q.veille, etape: "tournage", ops, images: q.images.slice(0, 2) });
  try {
    const choisies = await imagesDe(db, q, q.images);
    const { secondes } = decouperClips(choisies[0].meta.plans, choisies.length);
    for (const [i, c] of choisies.slice(0, secondes.length).entries()) {
      const r = await startVideos(db, { categorie: etiquette(q.veille), prompt: c.meta.mouvement || c.meta.image, n: 1, app_slug: q.app, who: q.who, brut: true, ratio: c.meta.ratio, secondes: secondes[i], sans: DEFAUTS, image: await lireImage(db, c.fichier) });
      ops.push(...r.ops.map((o) => o.name));
      // Noté tout de suite : une vidéo payée n'est jamais perdue si la suite échoue.
      await suivre(db, q.job, { resultat: suivi() });
    }
    await suivre(db, q.job, { statut: "fini", resultat: suivi() });
  } catch (e) {
    await suivre(db, q.job, { statut: "erreur", erreur: msg(e), resultat: suivi() });
  }
}

export type EtatScene = {
  enCours: Suivi["etape"] | null; erreur: string | null; /** Ce qui arrête le pouce dans l'original. */ declic: string | null;
  /** Plans du début dans l'original, et secondes de Veo à payer si on anime une ou deux images. */ plans: number; secondes: [number, number];
  images: { id: string; url: string; idee: string }[]; scenes: { id: string; clips: string[] }[];
};

/** Où en est la scène d'une pub, les images et les scènes déjà faites (gardées : rouvrir la fenêtre ne refait rien payer). */
export async function etatScene(db: SupabaseClient, q: Omit<Cible, "who"> & { who?: string }): Promise<EtatScene> {
  const enTournage = async () => ((await db.from("ads_video_ops").select("name").eq("categorie", etiquette(q.veille)).eq("app_slug", q.app)).data ?? []).map((o) => o.name as string);
  let ops = await enTournage();
  if (ops.length && q.who) { await followVideos(db, { who: q.who }).catch(() => null); ops = await enTournage(); }
  const [{ data: jobs }, { data: rows }, { data: clips }, analyse] = await Promise.all([
    db.from("ads_jobs").select("id, statut, erreur, resultat, created_at").eq("kind", "style").eq("app_slug", q.app).eq("resultat->>veille", q.veille).order("created_at", { ascending: false }).limit(40),
    db.from("ads_assets").select("id, fichier, meta").eq("type", "image").eq("app_slug", q.app).contains("tags", [etiquetteImage(q.veille)]).order("created_at", { ascending: false }).limit(MAX_IMAGES),
    db.from("ads_assets").select("source, fichier").eq("type", "video").eq("app_slug", q.app).contains("tags", [etiquette(q.veille)]).order("created_at", { ascending: false }).limit(24),
    lireJson(db, cheminAnalyse(q.veille, q.app, q.langue)) as Promise<AnalyseStyle | null>,
  ]);
  const images = (rows ?? []) as ImageScene[];
  const chemins = [...images.map((i) => i.fichier), ...(clips ?? []).map((c) => c.fichier as string)];
  const { data: signees } = chemins.length ? await db.storage.from("creas").createSignedUrls(chemins, 3600) : { data: [] };
  const url = (chemin: string) => signees?.[chemins.indexOf(chemin)]?.signedUrl ?? "";
  const clip = (op: string) => clips?.find((c) => c.source === `veo:${op}`)?.fichier as string | undefined;

  const j = jobs?.[0], suivi = j?.resultat as Suivi | undefined;
  // Une requête Vercel dure 300 s au plus : au-delà, l'étape a été coupée.
  const vivant = j?.statut === "en_cours" && Date.now() - Date.parse(j.created_at as string) < 6 * 60_000;
  const refusee = j?.statut === "fini" && suivi?.etape === "tournage" && !ops.length && !suivi.ops?.some(clip);
  const plans = analyse ? ouvertureDe(analyse) : images[0]?.meta.plans ?? [];
  const prix = (n: number) => decouperClips(plans, n).secondes.reduce((s, x) => s + x, 0);
  return {
    enCours: vivant ? suivi!.etape : ops.length ? "tournage" : null,
    erreur: j?.statut === "erreur" ? (j.erreur as string | null) ?? "Échec" : j?.statut === "en_cours" && !vivant ? "Coupé en route, relance." : refusee ? "Veo a refusé cette image : choisis-en une autre ou retouche-la." : null,
    declic: analyse?.scene.declic || null, plans: plans.length, secondes: [prix(1), prix(2)],
    images: images.map((i) => ({ id: i.id, url: url(i.fichier), idee: i.meta.idee })).filter((i) => i.url),
    scenes: (jobs ?? []).flatMap((x) => {
      const l = ((x.resultat as Suivi).ops ?? []).filter((o) => !ops.includes(o)).map(clip).filter((c): c is string => Boolean(c)).map(url).filter(Boolean);
      return l.length && !((x.resultat as Suivi).ops ?? []).some((o) => ops.includes(o)) ? [{ id: x.id as string, clips: l }] : [];
    }).slice(0, 6),
  };
}
