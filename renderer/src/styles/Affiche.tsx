import { AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { Fond } from "../../../src/lib/gen/recipe";
import { Highlight } from "./Story";

/**
 * Style « affiche » (façon « Explained Like You're 5 ») : un fond illustré (dessins tout autour, blanc au centre),
 * un gros titre arrondi, un sous-titre rouge, puis un paragraphe. Tout est là dès la 1re image (lisible en statique).
 * Texte : 1re ligne = titre, 2e = sous-titre, le reste = paragraphe (*mots* en gras).
 */
export function Affiche({ fond, texte, frames }: { fond: Fond; texte: string; frames: number }) {
  const f = useCurrentFrame();
  const { width } = useVideoConfig();
  const k = width / 1080;
  const [titre = "", sous = "", ...reste] = texte.split("\n");
  const para = reste.join(" ").trim();
  const z = interpolate(f, [0, Math.max(1, frames)], [1, 1.025], { extrapolateRight: "clamp" });
  const tSize = (titre.length > 60 ? 64 : titre.length > 40 ? 72 : 82) * k;
  const pSize = (para.length > 650 ? 28 : para.length > 500 ? 31 : para.length > 380 ? 34 : 38) * k;
  return (
    <AbsoluteFill style={{ backgroundColor: "#fff" }}>
      {fond.type === "image" && <Img src={fond.url} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transform: `scale(${z})` }} />}
      {/* Colonne centrale (les dessins sont sur les bords), sur un blanc doux : le texte reste lisible même si un dessin déborde. */}
      <div style={{ position: "absolute", left: 200 * k, right: 200 * k, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 20 * k, background: "rgba(255,255,255,0.94)", borderRadius: 60 * k, boxShadow: `0 0 ${50 * k}px ${36 * k}px rgba(255,255,255,0.94)`, padding: `${10 * k}px ${6 * k}px` }}>
          <div style={{ fontFamily: "Fredoka, Inter, sans-serif", fontWeight: 700, fontSize: tSize, lineHeight: 1.04, color: "#111", letterSpacing: -0.01 * tSize }}>{titre}</div>
          {sous && <div style={{ fontFamily: "Fredoka, Inter, sans-serif", fontWeight: 600, fontSize: tSize * 0.58, lineHeight: 1.1, color: "#E0262B" }}>{sous}</div>}
          {para && <div style={{ fontFamily: "Inter, sans-serif", fontWeight: 500, fontSize: pSize, lineHeight: 1.3, color: "#1a1a1a", marginTop: 6 * k }}><Highlight texte={para} color="#111" /></div>}
        </div>
      </div>
    </AbsoluteFill>
  );
}
