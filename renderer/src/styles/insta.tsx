import { AbsoluteFill } from "remotion";
import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import type { Police, TexteStyle } from "../../../src/lib/gen/recipe";

/**
 * Zones sûres Reels / TikTok (en px sur 1080 × 1920) : en haut les onglets, en bas la légende et la musique,
 * à droite la colonne de boutons. Tout texte reste dedans.
 */
export const SAFE = { top: 250, bottom: 500, left: 90, right: 150 };



const fix = (t: string) => t.replace(/ (h|%|\?|!|:|;|»)(?=\s|$)/g, "\u00a0$1").replace(/« /g, "«\u00a0").replace(/(\p{L})-(\p{L})/gu, "$1\u2011$2");

/**
 * Le texte comme posé dans l'éditeur de stories Instagram : police « Classique », centrée,
 * dans une boîte noire arrondie (le plus courant chez GenK), en blanc simple, en boîte blanche, ou avec contour.
 */
/** Les polices des stories Instagram, avec leurs équivalents libres. Gras : celui de la police pour les styles en gras. */
const POLICE: Record<Police, { famille: string; poids: number; gras: number; css?: CSSProperties; lettres: number }> = {
  classique: { famille: "Inter, -apple-system, Helvetica, sans-serif", poids: 500, gras: 800, lettres: -0.01 },
  moderne: { famille: "Oswald, Inter, sans-serif", poids: 500, gras: 700, css: { textTransform: "uppercase" }, lettres: 0.02 },
  fort: { famille: "'Archivo Black', Inter, sans-serif", poids: 400, gras: 400, css: { fontStyle: "italic", textTransform: "uppercase" }, lettres: -0.01 },
  machine: { famille: "'Courier Prime', Courier, monospace", poids: 400, gras: 700, lettres: 0 },
  editeur: { famille: "'Playfair Display', Georgia, serif", poids: 500, gras: 700, lettres: 0 },
  neon: { famille: "Pacifico, cursive", poids: 400, gras: 400, lettres: 0 },
};

export function InstaText({ texte, size, variante = "boite", style }: { texte: string; size: number; variante?: TexteStyle; style?: CSSProperties }) {
  const ctx = useContext(PlanCtx);
  const p = POLICE[ctx.police ?? "classique"] ?? POLICE.classique;
  const base: CSSProperties = { fontFamily: p.famille, fontWeight: p.poids, fontSize: size, lineHeight: ctx.interligne ?? (ctx.police === "neon" ? 1.45 : 1.28), textAlign: "center", letterSpacing: (ctx.lettres ?? p.lettres) * size, whiteSpace: "pre-line", ...p.css, ...style };
  if (ctx.police === "neon" && variante !== "boite" && variante !== "boite_blanche") {
    return <span style={{ ...base, color: "#fff", textShadow: `0 0 ${size * 0.12}px #ff4fd8, 0 0 ${size * 0.3}px #ff4fd8, 0 0 ${size * 0.6}px rgba(255,79,216,0.6)` }}>{fix(texte)}</span>;
  }
  const t = fix(texte);
  if (variante === "boite" || variante === "boite_blanche") {
    const dark = variante === "boite";
    return (
      <span style={{ ...base, display: "inline-block", color: dark ? "#fff" : "#000", background: dark ? "rgba(0,0,0,0.92)" : "#fff", padding: `${size * 0.32}px ${size * 0.55}px`, borderRadius: size * 0.42 }}>{t}</span>
    );
  }
  if (variante === "contour") {
    return <span style={{ ...base, fontWeight: Math.max(p.poids, Math.min(700, p.gras)), color: ctx.couleur ?? "#fff", WebkitTextStroke: `${size * (ctx.contour ? 0.11 : 0.05)}px ${ctx.contour ?? "#000"}`, paintOrder: "stroke fill", textShadow: ctx.contour ? undefined : `0 ${size * 0.04}px ${size * 0.12}px rgba(0,0,0,0.5)` }}>{t}</span>;
  }
  // Texte TikTok classique : blanc, gras, vrai contour noir épais (8 ombres autour de chaque lettre) et halo sombre.
  const w = Math.max(2, size * 0.055);
  const contour = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].map(([x, y]) => `${x * w}px ${y * w}px 0 ${ctx.contour ?? "#000"}`).join(", ");
  return <span style={{ ...base, fontWeight: p.gras, color: ctx.couleur ?? "#fff", textShadow: `${contour}, 0 0 ${size * 0.25}px rgba(0,0,0,0.75)` }}>{t}</span>;
}

/** Réglages du plan en cours, posés par l'éditeur de montage : hauteur du texte (0 à 1) et vitesse des vidéos. */
export const PlanCtx = createContext<{ y?: number; vitesse: number; police?: Police; interligne?: number; lettres?: number; couleur?: string; contour?: string }>({ vitesse: 1 });
export const useVitesse = () => useContext(PlanCtx).vitesse;

/** Place le texte dans la zone sûre, en haut, au centre ou en bas (ou à la hauteur choisie dans l'éditeur). */
export function SafeText({ k, position = "haut", children, opacity = 1 }: { k: number; position?: "haut" | "centre" | "bas"; children: ReactNode; opacity?: number }) {
  const { y } = useContext(PlanCtx);
  if (y != null) {
    return (
      <AbsoluteFill style={{ padding: `0 ${SAFE.right * k}px 0 ${SAFE.left * k}px`, opacity }}>
        <div style={{ position: "absolute", left: SAFE.left * k, right: SAFE.right * k, top: `${8 + y * 76}%`, transform: `translateY(-${y * 100}%)`, textAlign: "center" }}>{children}</div>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ padding: `${SAFE.top * k}px ${SAFE.right * k}px ${SAFE.bottom * k}px ${SAFE.left * k}px`, alignItems: "center", justifyContent: position === "centre" ? "center" : position === "bas" ? "flex-end" : "flex-start", opacity }}>
      <div style={{ maxWidth: "100%", textAlign: "center" }}>{children}</div>
    </AbsoluteFill>
  );
}

/** Taille de texte selon la longueur, comme on le règle à la main dans Instagram. */
export const textSize = (texte: string, k: number, coef = 1) => (texte.length > 110 ? 44 : texte.length > 70 ? 50 : texte.length > 40 ? 56 : 62) * k * coef;
