/**
 * Créas de référence : rend un exemple de chaque style avec des fichiers d'essai fabriqués sur place
 * (tableaux, vidéo d'iPhone HEVC, réaction, musique), deux à la fois comme sur le serveur de montage.
 * À lancer avant chaque mise en ligne du moteur : `npm test` dans renderer/. Échec = on ne pousse pas.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Plan, RenderProps } from "../src/lib/gen/recipe";
import { renderCrea } from "./render";

const FF = process.env.FFMPEG_PATH || "ffmpeg";
const dir = path.join(tmpdir(), "creas-test");
mkdirSync(dir, { recursive: true });
const ff = (args: string[]) => execFileSync(FF, ["-loglevel", "error", "-y", ...args]);

// Fichiers d'essai.
const fichiers: Record<string, string[]> = {
  "tableau1.jpg": ["-f", "lavfi", "-i", "mandelbrot=s=900x1200", "-frames:v", "1"],
  "tableau2.jpg": ["-f", "lavfi", "-i", "testsrc2=s=1200x900", "-frames:v", "1"],
  "reaction.mp4": ["-f", "lavfi", "-i", "testsrc2=s=720x1280:r=30:d=8", "-f", "lavfi", "-i", "sine=f=330:d=8", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest"],
  "iphone.mov": ["-f", "lavfi", "-i", "testsrc=s=1080x1920:r=60:d=12", "-c:v", "libx265", "-tag:v", "hvc1", "-pix_fmt", "yuv420p"],
  "ecran.mp4": ["-f", "lavfi", "-i", "smptebars=s=590x1278:r=30:d=12", "-c:v", "libx264", "-pix_fmt", "yuv420p"],
  "musique.mp3": ["-f", "lavfi", "-i", "sine=f=220:d=40,volume=0.4", "-f", "lavfi", "-i", "sine=f=2:d=40", "-filter_complex", "[0][1]amix=inputs=2", "-c:a", "libmp3lame"],
};
for (const [nom, args] of Object.entries(fichiers)) {
  const out = path.join(dir, nom);
  try { if (statSync(out).size > 0) continue; } catch { /* à fabriquer */ }
  ff([...args, out]);
}

const server = createServer((req, res) => {
  try { res.writeHead(200).end(readFileSync(path.join(dir, path.basename(req.url ?? "")))); } catch { res.writeHead(404).end(); }
});
await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
const u = (f: string) => `http://127.0.0.1:${(server.address() as AddressInfo).port}/${f}`;

const oeuvres = [1, 2, 1, 2].map((i, k) => ({ image: u(`tableau${i}.jpg`), titre: `Tableau ${k + 1}`, sous_titre: "Peintre, 1889", texte: "Un détail que personne ne remarque." }));
const app = { nom: "Artura", icone: null, widget: "Le tableau du jour" };
const base = { langue: "fr", date: "Lundi 15 décembre", heure: "09:41", musique: u("musique.mp3") } satisfies Omit<RenderProps, "plans">;
const outro: Plan = { style: "outro", fond: { type: "couleur", couleur: "#111" }, duree: 2.5, anim: "aucune", textes: { texte: "Artura", sous: "Un chef-d'œuvre par jour" }, oeuvres, app };

const CAS: Record<string, RenderProps> = {
  boucle: { ...base, texte: { style: "boite_blanche" }, plans: [
    { style: "reaction", fond: { type: "video", url: u("reaction.mp4") }, debut: 5, clip_secondes: 8, duree: 9, anim: "aucune", textes: { texte: "Plan plus long que la vidéo" } },
  ] },
  reaction_demo_irl: { ...base, texte: { style: "boite_blanche" }, plans: [
    { style: "reaction", fond: { type: "video", url: u("reaction.mp4") }, duree: 3.5, anim: "aucune", textes: { texte: "J'ai eu un date au musée et il m'a demandé comment je connaissais tous ces tableaux ???" } },
    { style: "demo", fond: { type: "couleur", couleur: "#000" }, duree: 4, anim: "aucune", textes: { texte: "Voilà pourquoi" }, video: u("ecran.mp4"), variante: "filmee", filmee: u("iphone.mov"), filmee_debut: 2, points: ["Un chef-d'œuvre par jour"] },
    outro,
  ] },
  doomscroll_ecran: { ...base, plans: [
    { style: "reaction", fond: { type: "video", url: u("reaction.mp4") }, duree: 3, anim: "aucune", textes: { texte: "POV : t'apprends l'art au lieu de doomscroller" } },
    { style: "demo", fond: { type: "couleur", couleur: "#000" }, duree: 5, anim: "aucune", textes: { texte: "" }, video: u("ecran.mp4"), variante: "ecran", sequences: [0, 4, 8], points: ["Le fil de tableaux", "Les détails", "Le quiz"] },
    outro,
  ] },
  montage_nb: { ...base, plans: [{ style: "montage", fond: { type: "couleur", couleur: "#000" }, duree: 6, anim: "aucune", textes: { texte: "Des génies en noir et blanc" }, oeuvres, look: "nb" }, outro] },
  histoire: { ...base, texte: { apparition: "progressif" }, plans: [{ style: "story", fond: { type: "couleur", couleur: "#f5efe6" }, duree: 7, anim: "aucune", textes: { texte: "Cette toile mesure 2 mètres de haut.\n\nSeurat y a passé deux ans." }, oeuvres }, outro] },
  transitions: { ...base, plans: [
    { style: "centered_text", fond: { type: "image", url: u("tableau1.jpg") }, duree: 1.5, anim: "aucune", textes: { texte: "Swipe" } },
    { style: "centered_text", fond: { type: "image", url: u("tableau2.jpg") }, duree: 1.2, anim: "aucune", textes: { texte: "Zoom" }, transition: "swipe_haut" },
    { style: "centered_text", fond: { type: "image", url: u("tableau1.jpg") }, duree: 1.2, anim: "aucune", textes: { texte: "Whip" }, transition: "zoom" },
    { style: "centered_text", fond: { type: "image", url: u("tableau2.jpg") }, duree: 1.2, anim: "aucune", textes: { texte: "Flash" }, transition: "whip" },
    { style: "centered_text", fond: { type: "image", url: u("tableau1.jpg") }, duree: 1.2, anim: "aucune", textes: { texte: "Swipe ←" }, transition: "flash" },
    { ...outro, transition: "swipe_gauche" },
  ] },
  tweet: { ...base, plans: [{ style: "tweet", fond: { type: "image", url: u("tableau1.jpg") }, duree: 4, anim: "zoom_lent", textes: { texte: "j'ai appris plus sur l'art en un mois avec cette app qu'en 5 ans de lycée" }, pseudo: "@marie" }, outro] },
  lockscreen: { ...base, plans: [
    { style: "centered_text", fond: { type: "image", url: u("tableau2.jpg") }, duree: 2.5, anim: "zoom_lent", textes: { texte: "POV : ton écran t'apprend un mot par jour" } },
    { style: "lockscreen", fond: { type: "image", url: u("tableau1.jpg") }, duree: 3.5, anim: "zoom_lent", textes: { mot: "farouche", definition: "Qui fuit le contact des autres" }, oeuvres },
  ] },
  copie: { ...base, musique: `${u("reaction.mp4")}#son`, musique_brute: true, plans: [
    { style: "copie", fond: { type: "video", url: u("reaction.mp4") }, duree: 2, anim: "aucune", debut: 1, textes: { texte: "ce que ça fait d'échapper à la matrice des réseaux sociaux" }, copie: { masques: [{ x0: 0.05, y0: 0.2, x1: 0.95, y1: 0.32, couleur: "#000" }], cadre: { x0: 0.05, y0: 0.2, x1: 0.95, y1: 0.32 }, style: "blanc", taille: 0.022 } },
    { style: "copie", fond: { type: "image", url: u("tableau1.jpg") }, duree: 1.5, anim: "aucune", textes: { texte: "L'alternative pour celles et ceux qui réfléchissent vite." }, copie: { masques: [{ x0: 0.1, y0: 0.32, x1: 0.9, y1: 0.4, couleur: "flou" }], cadre: { x0: 0.1, y0: 0.32, x1: 0.9, y1: 0.4 }, style: "boite_blanche" } },
    { style: "copie", fond: { type: "video", url: u("ecran.mp4") }, duree: 2, anim: "aucune", debut: 3, textes: { texte: "Choisis une œuvre. Apprends vite avec Artura" }, copie: { masques: [], cadre: { x0: 0.1, y0: 0.7, x1: 0.9, y1: 0.8 }, style: "boite_noire" } },
  ] },
  polices: { ...base, texte: { police: "moderne", interligne: 1.5, lettres: 0.05, style: "boite_blanche", taille: 1.4, position: "centre" }, outro: false, plans: [
    { style: "reaction", fond: { type: "video", url: u("reaction.mp4") }, duree: 2, anim: "aucune", textes: { texte: "J'ai remplacé TikTok par un chef-d'œuvre par jour" } },
  ] },
  neon: { ...base, texte: { police: "neon", style: "classique", taille: 1.5, position: "centre" }, plans: [
    { style: "reaction", fond: { type: "video", url: u("reaction.mp4") }, duree: 2, anim: "aucune", textes: { texte: "POV : tu deviens incollable en art" } },
  ] },
  diapo: { ...base, texte: { style: "contour", couleur: "#ffffff", contour: "#ff5fa2", photo: "4:3", rythme: 0.5, taille: 1.15 }, outro: false, plans: [
    { style: "montage", fond: { type: "couleur", couleur: "#000" }, duree: 6, anim: "aucune", look: "diapo", textes: { texte: "Cette sensation quand tu réalises que tu peux tenir une vraie discussion sur n'importe quel sujet grâce à l'application Sophia" }, oeuvres },
  ] },
  chat: { ...base, outro: false, plans: [
    { style: "chat", fond: { type: "couleur", couleur: "#000" }, duree: 16, anim: "aucune", pseudo: "Lucas", textes: { texte: "C'est fini entre nous.\n> Quoi ?? Pourquoi ?\nT'es vraiment pusillanime hein. Sois courageux un peu.\n> Mdrr ça veut dire quoi pusillanime ? Pourquoi tu essaies d'être Molière\nJsp, utilise une app comme Bovary, ça t'aidera\n> Ok mec" } },
  ] },
  chat_statique: { ...base, musique: null, outro: false, plans: [
    { style: "chat", statique: true, fond: { type: "couleur", couleur: "#000" }, duree: 3, anim: "aucune", pseudo: "Camille", textes: { texte: "Je crois que c'est fini entre nous\n> sérieux ?? après 2 ans ?\nTes messages sont devenus tellement laconiques\n> laconiques ?? c'est une insulte ?\nÇa veut dire que tu réponds en 3 mots. Comme maintenant.\n> ok.\nTélécharge Bovary, tu me remercieras" } },
  ] },
  notes: { ...base, outro: false, plans: [
    { style: "notes", fond: { type: "couleur", couleur: "#fff" }, duree: 5, anim: "aucune", textes: { texte: "les 4 mots à dire à ton ex pour lui montrer que t'es supérieur\n- magnanime : qui pardonne avec grandeur\n- pusillanime : qui manque de courage\n- laconique : qui dit beaucoup en peu de mots\n- sibyllin : mystérieux, difficile à comprendre\n\nc'est que des mots que j'ai trouvés sur l'appli Bovary, mon ex ne me voit plus pareil depuis que je les glisse dans mon discours" } },
  ] },
  tweet_seul: { ...base, outro: false, plans: [
    { style: "tweet", fond: { type: "couleur", couleur: "#000" }, duree: 4, anim: "aucune", pseudo: "clémence", textes: { texte: "Mon ex m'a traitée de « pusillanime » quand je l'ai quitté, j'ai pas compris le mot et c'était humiliant mdrr. Améliorez votre vocabulaire les filles, utilisez une app comme Bovary" } },
  ] },
  explainer: { ...base, outro: false, plans: [
    { style: "explainer", fond: { type: "couleur", couleur: "#000" }, duree: 7, anim: "aucune", textes: {}, scenes: [1, 2, 3, 4].map((i) => ({ image: u(`scene${i}.jpg`), debut: (i - 1) * 1.6, fin: i * 1.6 - 0.1 })), mots: "Les gens cultivés ne sont pas plus intelligents. Ils remplacent juste le scroll par une histoire par jour.".split(" ").map((m, i) => ({ m, d: i * 0.36, f: i * 0.36 + 0.3 })) },
  ] },
  homescreen: { ...base, plans: [{ style: "homescreen", fond: { type: "image", url: u("tableau2.jpg") }, duree: 4, anim: "aucune", textes: {}, oeuvres, jours: ["L", "M", "M", "J"], app }] },
};

const only = process.argv[2];
const noms = Object.keys(CAS).filter((n) => !only || n.includes(only));
const echecs: string[] = [];
const t0 = Date.now();
// Deux rendus à la fois : on vérifie aussi le Chrome partagé.
for (let i = 0; i < noms.length; i += 2) {
  await Promise.all(noms.slice(i, i + 2).map(async (nom) => {
    const out = path.join(dir, `${nom}.mp4`);
    const t = Date.now();
    try {
      await renderCrea(CAS[nom] as unknown as Record<string, unknown>, out, path.join(dir, `${nom}.jpg`));
      const d = Number(execFileSync(process.env.FFPROBE_PATH || "ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]).toString());
      const attendu = CAS[nom].plans.reduce((s, p) => s + p.duree, 0);
      if (Math.abs(d - attendu) > 0.6) throw new Error(`durée ${d.toFixed(1)} s au lieu de ${attendu} s`);
      console.log(`✓ ${nom} · ${d.toFixed(1)} s · rendu en ${Math.round((Date.now() - t) / 1000)} s`);
    } catch (e) {
      echecs.push(nom);
      console.error(`✗ ${nom} : ${e instanceof Error ? e.message.split("\n")[0] : e}`);
    }
  }));
}
server.close();
console.log(`${noms.length - echecs.length}/${noms.length} en ${Math.round((Date.now() - t0) / 1000)} s · vidéos dans ${dir}`);
process.exit(echecs.length ? 1 : 0);
