/**
 * Les vraies coupes d'une vidéo, mesurées image par image avec ffmpeg, et une petite image par plan.
 * Gemini ne regarde qu'une image par seconde : il rate les images rapides. Ici, chaque coupe est mesurée.
 * En ligne de commande : node --import tsx coupes.ts <video.mp4> <sortie.json>
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Coupes } from "../src/lib/gen/coupes";

const FFMPEG = () => process.env.FFMPEG_PATH || "ffmpeg";
/** Différence entre deux images (0 à 1) à partir de laquelle c'est une coupe. */
const SEUIL = 0.12;
/** Une transition filée donne plusieurs coupes d'affilée, et un plan plus court ne se voit pas : on ne garde que la première. */
const MIN = 0.18;
/** Une vidéo posée dans une bande au milieu : sa coupe ne change qu'un tiers de l'écran. Seuil plus haut, et loin des autres coupes (un éclair n'en est pas une). */
const SEUIL_MILIEU = 0.2, ECART_MILIEU = 0.5;
/** Écart de clarté (0 à 255) à partir duquel c'est un flash. */
const SEUIL_FLASH = 40;
const MAX_PLANS = 40, MAX_IMAGES = 60;

const arrondi = (n: number) => Math.round(n * 100) / 100;

/** La durée et les débuts de plans (0 compris). */
export function trouverCoupes(fichier: string): { duree: number; debuts: number[] } {
  const passe = (zone: string, seuil: number) => {
    const sortie = execFileSync(FFMPEG(), ["-hide_banner", "-loglevel", "error", "-i", fichier, "-an", "-vf", `scale=360:-2,${zone}select='gt(scene,${seuil})',metadata=print:file=-`, "-f", "null", "-"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    return [...sortie.matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(m[1])).filter(Number.isFinite);
  };
  const bruts = passe("", SEUIL);
  for (const t of passe("crop=iw:ih/3:0:ih/3,", SEUIL_MILIEU)) if (t >= ECART_MILIEU && bruts.every((x) => Math.abs(x - t) >= ECART_MILIEU)) bruts.push(t);
  bruts.sort((a, b) => a - b);
  // La durée de l'image (et non du fichier : le son dépasse souvent un peu).
  const tout = execFileSync(FFMPEG(), ["-hide_banner", "-loglevel", "error", "-i", fichier, "-an", "-map", "0:v:0", "-c", "copy", "-progress", "-", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  const temps = [...tout.matchAll(/out_time_us=(\d+)/g)].map((m) => Number(m[1]) / 1e6);
  const duree = arrondi(temps.at(-1) ?? 0);
  const debuts = [0];
  for (const t of bruts) {
    if (t - debuts[debuts.length - 1] < MIN || duree - t < MIN) continue;
    debuts.push(arrondi(t));
  }
  return { duree, debuts: debuts.slice(0, MAX_PLANS) };
}

/** Un flash à la coupe : le milieu de l'écran devient nettement plus clair juste après, puis retombe. */
function flashA(fichier: string, t: number): boolean {
  const s = execFileSync(FFMPEG(), ["-hide_banner", "-loglevel", "error", "-ss", t.toFixed(3), "-t", "0.6", "-i", fichier, "-an", "-vf", "crop=iw:ih/3:0:ih/3,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-f", "null", "-"], { encoding: "utf8" });
  const y = [...s.matchAll(/YAVG=([\d.]+)/g)].map((m) => Number(m[1])), apres = y.slice(-4);
  return y.length > 8 && Math.max(...y.slice(0, 4)) - apres.reduce((a, b) => a + b, 0) / apres.length > SEUIL_FLASH;
}

/** Les coupes, et une image par plan (trois pour un plan long : début, milieu, fin), en petit JPEG ; plus grandes au début, là où se joue la pub. */
export function mesurer(fichier: string): Coupes {
  const { duree, debuts } = trouverCoupes(fichier);
  if (!duree) throw new Error("Vidéo illisible.");
  const dir = mkdtempSync(path.join(tmpdir(), "coupes-"));
  let reste = MAX_IMAGES;
  try {
    const plans = debuts.map((debut, i) => {
      const fin = debuts[i + 1] ?? duree;
      const d = fin - debut;
      const instants = (d > 1.6 ? [0.12, 0.5, 0.88] : [0.6]).map((x) => debut + d * x).slice(0, Math.max(1, reste - (debuts.length - i - 1)));
      reste -= instants.length;
      const images = instants.map((t, k) => {
        const f = path.join(dir, `${i}-${k}.jpg`);
        execFileSync(FFMPEG(), ["-loglevel", "error", "-y", "-ss", t.toFixed(3), "-i", fichier, "-frames:v", "1", "-vf", `scale=${debut < 4 ? 600 : 360}:-2`, "-q:v", "6", f]);
        return { t: arrondi(t), jpg: readFileSync(f).toString("base64") };
      });
      return { debut, duree: arrondi(d), images, ...(i && d >= 0.7 && flashA(fichier, debut) ? { flash: true } : {}) };
    });
    return { duree, plans };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1]?.endsWith("coupes.ts") && process.argv[2]) {
  const c = mesurer(process.argv[2]);
  writeFileSync(process.argv[3] ?? "coupes.json", JSON.stringify(c));
  console.log(`${c.duree} s, ${c.plans.length} plans : ${c.plans.map((p) => `${p.debut} (${p.duree}${p.flash ? ", flash" : ""})`).join(" · ")}`);
}
