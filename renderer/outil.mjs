#!/usr/bin/env node
/**
 * Les outils du monteur Claude Code : il ne parle à l'OS que par ce script (aucune clé ni base ici).
 *   node outil.mjs contexte                      la créa, son montage, l'original copié, les leçons
 *   node outil.mjs images rendu [t1 t2 …]        images de notre rendu (toutes les ~1,5 s, ou aux secondes données)
 *   node outil.mjs images original [t1 t2 …]     images de la pub copiée (copie fidèle)
 *   node outil.mjs monter changes.json "note"    applique les changements et relance le rendu
 *   node outil.mjs conclure "verdict"            le montage est bon : la créa part à valider
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const { MONTEUR_URL, RENDER_WORKER_SECRET, MONTEUR_CREA } = process.env;
if (!MONTEUR_URL || !RENDER_WORKER_SECRET || !MONTEUR_CREA) { console.error("Outil mal lancé (variables manquantes)."); process.exit(2); }

async function api(action, extra = {}) {
  const res = await fetch(`${MONTEUR_URL}/api/pubs/monteur`, { method: "POST", headers: { "Content-Type": "application/json", "x-worker-secret": RENDER_WORKER_SECRET }, body: JSON.stringify({ action, id: MONTEUR_CREA, ...extra }), signal: AbortSignal.timeout(280_000) });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) { console.error(`Erreur : ${out.error ?? res.status}`); process.exit(1); }
  return out;
}

const [cmd, ...args] = process.argv.slice(2);

if (cmd === "contexte") {
  const c = await api("contexte");
  // Les liens des vidéos restent ici : le monteur passe par « images ».
  const { videos, ...reste } = c;
  writeFileSync(".videos.json", JSON.stringify(videos ?? {}));
  console.log(JSON.stringify({ ...reste, videos_disponibles: { rendu: Boolean(videos?.rendu), original: Boolean(videos?.original) } }, null, 1));
} else if (cmd === "images") {
  const quoi = args[0];
  if (!["rendu", "original"].includes(quoi)) { console.error("images rendu|original [secondes…]"); process.exit(2); }
  let videos = {};
  try { videos = JSON.parse(readFileSync(".videos.json", "utf8")); } catch { videos = (await api("contexte")).videos ?? {}; }
  const url = videos[quoi];
  if (!url) { console.error(`Pas de vidéo « ${quoi} » pour cette créa.`); process.exit(1); }
  const fichier = `${quoi}.mp4`;
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) { console.error(`Téléchargement impossible (${res.status}).`); process.exit(1); }
  writeFileSync(fichier, Buffer.from(await res.arrayBuffer()));
  const duree = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", fichier]).toString().trim()) || 0;
  let temps = args.slice(1).map(Number).filter((t) => Number.isFinite(t) && t >= 0 && t < duree);
  if (!temps.length) { temps = [0.3, 1.2]; for (let t = 2.5; t < duree - 0.3; t += 1.5) temps.push(Math.round(t * 10) / 10); temps.push(Math.max(0, Math.round((duree - 0.4) * 10) / 10)); }
  temps = [...new Set(temps)].slice(0, 30);
  mkdirSync("images", { recursive: true });
  const faites = [];
  for (const t of temps) {
    const out = `images/${quoi}-${t.toFixed(1)}s.jpg`;
    try { execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(t), "-i", fichier, "-frames:v", "1", "-vf", "scale=432:-2", "-q:v", "4", out]); faites.push(out); } catch { /* image ratée : on passe */ }
  }
  console.log(`Vidéo « ${quoi} » : ${duree.toFixed(1)} s. Images (lis-les avec Read) :\n${faites.join("\n")}`);
} else if (cmd === "monter") {
  const src = args[0];
  if (!src) { console.error("monter changes.json \"note\""); process.exit(2); }
  const changes = JSON.parse(src.trim().startsWith("{") ? src : readFileSync(src, "utf8"));
  const out = await api("monter", { changes, note: args.slice(1).join(" ") });
  console.log(out.change ? `Changé : ${out.reponse}. Le rendu est relancé (tour ${out.monteur?.tours}). Tu peux conclure ou t'arrêter là : tu reviendras voir le rendu.` : `Rien n'a changé : ${out.reponse}`);
} else if (cmd === "conclure") {
  await api("conclure", { note: args.join(" ") || "Montage validé." });
  console.log("Noté. Fin de ton travail sur cette créa.");
} else {
  console.error("Commandes : contexte, images, monter, conclure.");
  process.exit(2);
}
