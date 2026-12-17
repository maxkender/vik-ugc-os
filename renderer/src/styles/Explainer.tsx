import { AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import { FPS, type Mot, type Scene } from "../../../src/lib/gen/recipe";
import { SAFE } from "./insta";

/** Décalage de la voix-off par rapport au début de la vidéo (voir Crea). */
const VOIX = 0.3;
const FONDU = 0.25;

// Pseudo-hasard stable : même créa, même mouvement de caméra.
const rnd = (i: number) => { const v = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return v - Math.floor(v); };

/** Une scène illustrée : zoom lent vers un point, un peu de dérive, qui change de sens d'une scène à l'autre. */
function SceneView({ src, t, len, i }: { src: string; t: number; len: number; i: number }) {
  const p = Math.max(0, Math.min(1, t / Math.max(0.1, len)));
  const zoomIn = i % 3 !== 2;
  const scale = zoomIn ? 1.04 + 0.1 * p : 1.14 - 0.1 * p;
  const dx = (rnd(i) - 0.5) * 4 * p;
  const dy = (rnd(i + 3) - 0.5) * 3 * p;
  // Petit « punch » à l'entrée de la scène.
  const punch = interpolate(t, [0, 0.35], [1.04, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  return <Img src={src} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transform: `translate(${dx}%, ${dy}%) scale(${scale * punch})` }} />;
}

/**
 * Style « explainer illustré » (façon Blinkist) : des illustrations générées par l'IA, une par phrase de la voix-off,
 * en fondu avec un zoom lent, une lueur chaude qui vacille, du grain et des lignes d'écran,
 * et les sous-titres mot par mot calés sur la voix.
 */
export function Explainer({ scenes, mots, start }: { scenes: Scene[]; mots: Mot[]; start: number }) {
  const f = useCurrentFrame();
  const { width } = useVideoConfig();
  const k = width / 1080;
  // Temps dans la voix-off.
  const tv = f / FPS + start - VOIX;
  let i = scenes.findIndex((s, j) => tv < (scenes[j + 1]?.debut ?? Infinity));
  if (i < 0) i = scenes.length - 1;
  const cur = scenes[i];
  const prev = scenes[i - 1];
  const dans = cur ? tv - cur.debut : 0;
  const fondu = prev ? Math.max(0, Math.min(1, dans / FONDU)) : 1;
  const flicker = 0.85 + 0.15 * Math.sin(f * 0.9) * Math.sin(f * 0.37 + 1.3);
  return (
    <AbsoluteFill style={{ backgroundColor: "#0b0c10", overflow: "hidden" }}>
      {prev && fondu < 1 && <AbsoluteFill><SceneView src={prev.image} t={tv - prev.debut} len={cur.debut - prev.debut + FONDU} i={i - 1} /></AbsoluteFill>}
      {cur && <AbsoluteFill style={{ opacity: fondu }}><SceneView src={cur.image} t={Math.max(0, dans)} len={(scenes[i + 1]?.debut ?? cur.fin + 0.6) - cur.debut} i={i} /></AbsoluteFill>}
      {/* Lueur chaude qui vacille, comme une lampe. */}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 70% 45% at 50% 30%, rgba(255,170,90,0.16), rgba(255,170,90,0) 70%)", opacity: flicker, mixBlendMode: "screen" }} />
      <Ecran f={f} />
      <Sous mots={mots} tv={tv} k={k} />
    </AbsoluteFill>
  );
}

/** Lignes d'écran, grain et vignette. */
function Ecran({ f }: { f: number }) {
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill style={{ backgroundImage: "repeating-linear-gradient(0deg, rgba(0,0,0,0.12) 0px, rgba(0,0,0,0.12) 1px, rgba(0,0,0,0) 1px, rgba(0,0,0,0) 4px)" }} />
      <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, opacity: 0.16, mixBlendMode: "overlay" }}>
        <filter id="gx"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed={f % 9} /><feColorMatrix type="saturate" values="0" /></filter>
        <rect width="100%" height="100%" filter="url(#gx)" />
      </svg>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 50%, rgba(0,0,0,0.6) 100%)" }} />
    </AbsoluteFill>
  );
}

/** Sous-titres : des groupes de 1 à 3 mots ; le mot dit en ce moment est blanc plein, les autres pâlis. */
function Sous({ mots, tv, k }: { mots: Mot[]; tv: number; k: number }) {
  if (!mots.length) return null;
  const groupes = grouper(mots);
  const g = groupes.find((x) => tv >= x[0].d - 0.05 && tv < (x[x.length - 1].f + 0.25)) ?? null;
  if (!g) return null;
  const debut = g[0].d;
  const pop = interpolate(tv - debut, [0, 0.12], [0.9, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const size = (g.length === 1 && g[0].m.length <= 8 ? 104 : 78) * k;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-start", paddingTop: 1920 * 0.36 * k, paddingLeft: SAFE.left * k, paddingRight: SAFE.right * k }}>
      <p style={{ margin: 0, textAlign: "center", transform: `scale(${pop})`, fontFamily: "'Noto Serif', 'DejaVu Serif', Georgia, serif", fontWeight: 700, fontSize: size, lineHeight: 1.02, textTransform: "uppercase", letterSpacing: 0.01 * size, color: "#fff", textShadow: `0 ${3 * k}px ${14 * k}px rgba(0,0,0,0.85), 0 0 ${2 * k}px rgba(0,0,0,0.9)` }}>
        {g.map((m, j) => <span key={j} style={{ opacity: tv >= m.d - 0.03 ? 1 : 0.45 }}>{m.m}{j < g.length - 1 ? " " : ""}</span>)}
      </p>
    </AbsoluteFill>
  );
}

/** Coupe la voix en groupes courts : au plus 3 mots, 18 lettres, et une coupe à chaque ponctuation ou silence. */
export function grouper(mots: Mot[]): Mot[][] {
  const out: Mot[][] = [];
  let cur: Mot[] = [];
  for (const [i, m] of mots.entries()) {
    const len = cur.reduce((s, x) => s + x.m.length + 1, 0) + m.m.length;
    if (cur.length && (cur.length >= 3 || len > 18 || m.d - cur[cur.length - 1].f > 0.35)) { out.push(cur); cur = []; }
    cur.push({ ...m, m: m.m.replace(/[.,;:!?…]+$/u, "") });
    if (/[.,;:!?…]$/u.test(m.m) || i === mots.length - 1) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out;
}
