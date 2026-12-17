import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Mot, Scene } from "@/lib/gen/recipe";
import { imageModel, one, type Img } from "@/lib/pubs/nanobanana";

/**
 * Explainer illustré (façon Blinkist) : Gemini écrit l'histoire en scènes (une phrase de voix-off et une image chacune),
 * Nano Banana dessine chaque scène avec le même personnage (image de référence gardée par app),
 * ElevenLabs dit le texte et donne l'instant de chaque lettre, d'où les sous-titres mot par mot.
 */
export const STYLE_DEFAUT = "Flat 2D vector cartoon illustration, minimal shapes, thick soft outlines, dark night palette (charcoal, slate blue-grey), warm orange glowing light sources and glowing line-art icons, cinematic moody lighting, subtle film grain, simple friendly character with a round head and short hair, no text, no letters, no logos.";

export type ExplainerProps = { scenes: (Scene & { texte: string; image: string })[]; mots: Mot[]; voix: string; duree: number; perso: string; style: string };

const gemKey = () => {
  const k = process.env.GEMINI_API_KEY_2 || process.env.GEMINI_API_KEY;
  if (!k) throw new Error("GEMINI_API_KEY absente.");
  return k;
};

/** Le script : 9 à 13 scènes, chacune une phrase courte de voix-off et la description de l'image (en anglais). */
async function ecrireScript(q: { pitch: string; langue: string; accroche: string | null; consigne?: string; perso?: string }) {
  const { callGemini } = await import("@/lib/assistant/gemini");
  const prompt = `${q.pitch}
Écris le script d'une pub TikTok « explainer illustré » de 20 à 28 secondes, façon pubs Blinkist en dessin animé : une voix-off posée, complice, qui raconte une petite histoire.
Structure : 1) l'accroche (une vérité qui pique), 2) le problème vécu (on scrolle, on ne retient rien), 3) le déclic, 4) ce que fait l'app (nommée), 5) une fin qui donne envie.
${q.accroche ? `La 1re phrase reprend cette accroche (tu peux la raccourcir) : « ${q.accroche} ».` : ""}
${q.consigne ? `Consigne : ${q.consigne}` : ""}
Langue de la voix-off : « ${q.langue} ». 55 à 75 mots AU TOTAL, en 9 à 13 scènes. Chaque scène = une phrase ou un bout de phrase de 3 à 9 mots. Pas d'emoji, pas de chiffre inventé.
Pour chaque scène, décris en anglais l'image à dessiner (1 à 2 phrases) : toujours le même personnage principal, dans une situation concrète et visuelle (métaphores visuelles : écran à la place du cerveau, pile de livres sur la tête, icônes lumineuses qui flottent, public dans une salle sombre…). Varie les plans d'une scène à l'autre comme au cinéma : gros plan sur le visage, plan large dans un vrai décor (chambre la nuit, métro, canapé, musée, salle de classe), plongée, de dos face à un écran, avec d'autres personnes. Jamais deux scènes de suite avec le même cadrage, jamais le personnage seul debout sur un fond vide. Le haut de l'image (un quart) reste calme pour les sous-titres.
Décris aussi le personnage principal en anglais (âge, cheveux, vêtements), en une phrase${q.perso ? ` ; base-toi sur : ${q.perso}` : ""}.
Réponds en JSON : {"perso": "...", "scenes": [{"texte": "...", "image": "..."}]}.`;
  const res = await callGemini(gemKey(), "generateContent", { contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.9 } });
  const out = (await res.json().catch(() => null)) as { candidates?: { content?: { parts?: { text?: string }[] } }[] } | null;
  const raw = JSON.parse(out?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") || "{}") as { perso?: unknown; scenes?: { texte?: unknown; image?: unknown }[] };
  const scenes = (raw.scenes ?? []).filter((s) => typeof s.texte === "string" && s.texte.trim() && typeof s.image === "string").map((s) => ({ texte: String(s.texte).trim().slice(0, 140), image: String(s.image).slice(0, 500) })).slice(0, 14);
  if (scenes.length < 4) throw new Error("Script de l'explainer pas écrit, réessaie.");
  return { perso: typeof raw.perso === "string" ? raw.perso.slice(0, 300) : q.perso ?? "a young adult with short brown hair and a plain sweater", scenes };
}

async function telecharger(db: SupabaseClient, path: string): Promise<Img | null> {
  const { data } = await db.storage.from("creas").download(path);
  return data ? { mimeType: data.type || "image/png", data: Buffer.from(await data.arrayBuffer()).toString("base64") } : null;
}

/** Le personnage de référence de l'app (et du style) : dessiné une fois, puis repris pour toutes les scènes et toutes les créas. */
async function personnage(db: SupabaseClient, q: { app: string; perso: string; style: string; who: string; key: string; model: string; fixe: boolean }): Promise<Img> {
  const cle = createHash("sha256").update(`${q.style}|${q.fixe ? q.perso : ""}`).digest("hex").slice(0, 12);
  const { data: rows } = await db.from("ads_assets").select("fichier").eq("type", "image").eq("app_slug", q.app).contains("tags", ["explainer-perso"]).eq("meta->>cle", cle).limit(1);
  if (rows?.[0]) { const img = await telecharger(db, rows[0].fichier as string); if (img) return img; }
  const img = await one(q.key, q.model, `${q.style}\nCharacter reference sheet: one single character, full body, standing, front view, neutral friendly expression, plain dark background, centered. The character: ${q.perso}.`, []);
  if (!img) throw new Error("Nano Banana n'a pas dessiné le personnage, réessaie.");
  const id = crypto.randomUUID();
  const path = `assets/${q.app}/explainer/perso-${cle}.png`;
  const buf = Buffer.from(img.data, "base64");
  await db.storage.from("creas").upload(path, buf, { contentType: img.mimeType, upsert: true });
  await db.from("ads_assets").insert({ id, app_slug: q.app, type: "image", nom: `Personnage explainer : ${q.perso}`.slice(0, 160), fichier: path, taille: buf.length, tags: ["explainer-perso", "ia"], formats: [], source: `ia:${id}`, licence: "Généré par IA (Gemini)", meta: { origine: "ia", modele: q.model, cle, perso: q.perso, style: q.style }, created_by: q.who });
  return img;
}

/** Fait tourner au plus n tâches à la fois. */
async function parPaquets<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } }));
  return out;
}

/** Voix par défaut : une voix de narration du compte, sinon la première. */
async function voixParDefaut() {
  const { listVoices } = await import("@/lib/gen/voice");
  const voix = await listVoices();
  return (voix.find((v) => /narrat/i.test(v.infos)) ?? voix.find((v) => /calm|warm|deep/i.test(v.infos)) ?? voix[0])?.id ?? null;
}

/** La voix-off avec l'instant de chaque lettre (ElevenLabs « with-timestamps »), rangée dans le stockage. */
async function direAvecTemps(db: SupabaseClient, voix: string, texte: string) {
  const k = process.env.ELEVENLABS_API_KEY;
  if (!k) throw new Error("ELEVENLABS_API_KEY absente : ajoute la clé dans Vercel.");
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voix)}/with-timestamps?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": k, "Content-Type": "application/json" },
    body: JSON.stringify({ text: texte, model_id: "eleven_multilingual_v2" }),
  });
  if (!res.ok) throw new Error(`ElevenLabs : ${res.status} ${(await res.text()).slice(0, 160)}`);
  const out = (await res.json()) as { audio_base64: string; alignment?: { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] } };
  const hash = createHash("sha256").update(`${voix}:ts:${texte}`).digest("hex").slice(0, 16);
  const path = `gen/voix/${hash}.mp3`;
  const { error } = await db.storage.from("creas").upload(path, Buffer.from(out.audio_base64, "base64"), { contentType: "audio/mpeg", upsert: true });
  if (error) throw new Error(error.message);
  return { path, al: out.alignment ?? { characters: [], character_start_times_seconds: [], character_end_times_seconds: [] } };
}

/** Prépare tout un explainer pour une créa : script, images, voix, temps des mots et des scènes. */
export async function fabriquerExplainer(db: SupabaseClient, q: { id: string; app: string; pitch: string; langue: string; accroche: string | null; consigne?: string; voix?: string | null; who: string; style?: string; perso?: string }): Promise<ExplainerProps> {
  const key = gemKey();
  const style = q.style?.trim() || STYLE_DEFAUT;
  const [script, model, voix] = await Promise.all([ecrireScript(q), imageModel(key), q.voix ? Promise.resolve(q.voix) : voixParDefaut()]);
  if (!voix) throw new Error("Aucune voix ElevenLabs sur le compte.");
  // Le texte entier, et où commence chaque scène dedans.
  let texte = "";
  const bornes = script.scenes.map((s) => { const a = texte.length + (texte ? 1 : 0); texte = texte ? `${texte} ${s.texte}` : s.texte; return [a, texte.length] as const; });
  const ref = await personnage(db, { app: q.app, perso: q.perso?.trim() || script.perso, style, who: q.who, key, model, fixe: Boolean(q.perso?.trim()) });
  const [images, dit] = await Promise.all([
    parPaquets(script.scenes, 4, async (s, i) => {
      const prompt = `${style}\nThe attached image is the main character: keep exactly the same character design, colors and drawing style.\nScene: ${s.image}\nVertical 9:16 frame, a real environment around the character (not an empty background), follow the framing described in the scene, the scene fills the whole frame edge to edge (no border, no blank band, no plain strip at the top or bottom); the top quarter is a calm, darker part of the same scene (wall, ceiling, night sky) for captions. The main character always looks exactly like the reference (same gender, hair, glasses, sweater). No text, no letters, no captions.`;
      let img: Img | null = null;
      for (let essai = 0; essai < 3 && !img; essai++) img = await one(key, model, prompt, [ref]).catch((e: unknown) => { if (essai === 2) throw e; return null; });
      if (!img) throw new Error(`Image de la scène ${i + 1} pas dessinée.`);
      const path = `gen/explainer/${q.id}/${i}.${img.mimeType.includes("png") ? "png" : "jpg"}`;
      const { error } = await db.storage.from("creas").upload(path, Buffer.from(img.data, "base64"), { contentType: img.mimeType, upsert: true });
      if (error) throw new Error(error.message);
      return path;
    }),
    direAvecTemps(db, voix, texte),
  ]);
  const { characters: ch, character_start_times_seconds: st, character_end_times_seconds: en } = dit.al;
  // Les mots : suites de lettres entre les espaces.
  const mots: (Mot & { a: number })[] = [];
  let cur: { m: string; d: number; f: number; a: number } | null = null;
  for (let i = 0; i < ch.length; i++) {
    if (/\s/.test(ch[i])) { if (cur) { mots.push(cur); cur = null; } continue; }
    if (!cur) cur = { m: "", d: st[i] ?? 0, f: en[i] ?? 0, a: i };
    cur.m += ch[i];
    cur.f = en[i] ?? cur.f;
  }
  if (cur) mots.push(cur);
  const fin = en.length ? en[en.length - 1] : 0;
  const scenes = script.scenes.map((s, i) => {
    const [a, b] = bornes[i];
    const dedans = mots.filter((m) => m.a >= a && m.a < b);
    return { texte: s.texte, image: images[i], debut: i === 0 ? 0 : dedans[0]?.d ?? 0, fin: dedans[dedans.length - 1]?.f ?? fin };
  });
  // Les scènes se suivent sans trou : chacune commence au premier mot qu'elle dit.
  for (let i = 1; i < scenes.length; i++) if (!scenes[i].debut) scenes[i].debut = scenes[i - 1].fin;
  return { scenes, mots: mots.map(({ m, d, f }) => ({ m, d: Math.round(d * 100) / 100, f: Math.round(f * 100) / 100 })), voix: dit.path, duree: Math.round((fin + 0.3 + 0.7) * 10) / 10, perso: script.perso, style };
}
