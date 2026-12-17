import { AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { Oeuvre } from "../../../src/lib/gen/recipe";

const COULEURS = ["#3FD3F2", "#F36BB8", "#FFE14D", "#F5A04A", "#C9B2FF", "#FF5A6E"];
const h = (s: string) => { let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return (x >>> 0) / 4294967296; };

/**
 * Style « texte cinétique » : des phrases courtes en grosses capitales à empattements, mot après mot, chaque mot
 * d'une couleur vive, sur des images sombres qui changent à chaque phrase (coupe sèche).
 * Texte : une ligne = une phrase à l'écran ; « / » coupe la phrase en lignes ; *mot* = mot en grand.
 */
export function Cinetique({ oeuvres = [], texte, frames }: { oeuvres?: Oeuvre[]; texte: string; frames: number }) {
  const f = useCurrentFrame();
  const { width } = useVideoConfig();
  const k = width / 1080;
  const phrases = texte.split("\n").map((l) => l.trim()).filter(Boolean);
  const imgs = oeuvres.map((o) => o.image).filter(Boolean);
  // Chaque phrase dure selon son nombre de mots (au moins 0,9 s).
  const poids = phrases.map((p) => Math.max(2.2, p.replace(/[/*]/g, " ").split(/\s+/).filter(Boolean).length));
  const tot = poids.reduce((a, b) => a + b, 0) || 1;
  const debuts = poids.map((_, i) => Math.round((poids.slice(0, i).reduce((a, b) => a + b, 0) / tot) * frames));
  const n = Math.max(0, debuts.reduce((acc, d, i) => (f >= d ? i : acc), 0));
  const local = f - (debuts[n] ?? 0);
  const fin = (debuts[n + 1] ?? frames) - (debuts[n] ?? 0);
  const phrase = phrases[n] ?? "";
  const lignes = phrase.split("/").map((l) => l.trim()).filter(Boolean);
  const mots = lignes.flatMap((l, li) => l.split(/\s+/).filter(Boolean).map((m) => ({ m, li })));
  const pas = Math.max(2, Math.min(6, Math.floor((fin * 0.55) / Math.max(1, mots.length))));
  const img = imgs.length ? imgs[n % imgs.length] : null;
  const z = interpolate(local, [0, Math.max(1, fin)], [1.06, 1.14]);
  const seul = mots.length <= 2;
  let w = -1;
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {img && <Img src={img} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transform: `scale(${z})`, filter: "grayscale(0.75) contrast(1.25) brightness(0.48)" }} />}
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 30%, rgba(0,0,0,0.6) 100%)" }} />
      <div style={{ position: "absolute", left: 90 * k, right: 150 * k, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: seul ? "center" : "flex-start", gap: 6 * k }}>
        {lignes.map((l, li) => (
          <div key={li} style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: 18 * k, justifyContent: seul ? "center" : "flex-start" }}>
            {l.split(/\s+/).filter(Boolean).map((m, mi) => {
              w += 1;
              const grand = /^\*.*\*$/.test(m) || seul;
              const mot = m.replace(/\*/g, "");
              const vu = local >= w * pas;
              const c = COULEURS[Math.floor(h(`${n}-${w}-${mot}`) * COULEURS.length)];
              const size = (grand ? 150 : li === 0 && lignes.length > 1 ? 104 : 62) * k * (mot.length > 11 ? 0.8 : 1);
              const s = vu ? interpolate(local - w * pas, [0, 3], [1.25, 1], { extrapolateRight: "clamp" }) : 1;
              return <span key={mi} style={{ fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 700, fontSize: size, lineHeight: 1.02, color: c, textTransform: "uppercase", opacity: vu ? 1 : 0, transform: `scale(${s})`, display: "inline-block", textShadow: `0 ${3 * k}px ${14 * k}px rgba(0,0,0,0.55)` }}>{mot}</span>;
            })}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
}
