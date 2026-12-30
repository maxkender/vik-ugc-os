import { AbsoluteFill, Img, OffthreadVideo, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { FPS, type CopiePlan, type Fond } from "../../../src/lib/gen/recipe";
import { InstaText, textSize } from "./insta";

const pc = (n: number) => `${n * 100}%`;
/** Le cadre de l'image ou de la vidéo : tout l'écran, ou la bande où elle est posée dans la pub d'origine. */
export const cadreMedia = (m: CopiePlan["media"]) => ({
  position: "absolute" as const, overflow: "hidden",
  left: `${(m?.x0 ?? 0) * 100}%`, top: `${(m?.y0 ?? 0) * 100}%`, width: `${((m?.x1 ?? 1) - (m?.x0 ?? 0)) * 100}%`, height: `${((m?.y1 ?? 1) - (m?.y0 ?? 0)) * 100}%`,
});

/**
 * Copie fidèle d'une pub : le plan d'origine (ou notre démo, ou une image refaite) en plein écran,
 * son texte caché sous un masque de la couleur de sa boîte (ou flouté), et notre texte au même endroit, dans le même style.
 */
export function Copie({ fond, debut, frames, texte, copie }: { fond: Fond; debut: number; frames: number; texte: string; copie: CopiePlan }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const k = width / 1080;
  const zoom = fond.type === "image" ? interpolate(frame, [0, frames], [1.02, 1.08], { extrapolateRight: "clamp" }) : 1;
  const c = copie.cadre;
  // Taille du texte : hauteur d'une ligne de l'original (part de la hauteur de l'image), sinon la taille habituelle.
  const size = copie.taille ? Math.max(28 * k, Math.min(90 * k, (copie.taille * height) / 1.28)) : textSize(texte, k);
  const variante = copie.style === "boite_blanche" ? "boite_blanche" : copie.style === "boite_noire" ? "boite" : copie.style === "blanc_contour" ? "classique" : "nu";
  const pad = 0.012;
  return (
    <AbsoluteFill style={{ backgroundColor: copie.media?.couleur ?? "#000", overflow: "hidden" }}>
      <div style={cadreMedia(copie.media)}>
        {fond.type === "video" && copie.media?.telephone && (
          <div style={{ height: "100%", display: "flex", justifyContent: "center" }}>
            <div style={{ height: "100%", boxSizing: "border-box", overflow: "hidden", borderRadius: 62 * k, border: `${9 * k}px solid #111`, backgroundColor: "#111" }}>
              <OffthreadVideo src={fond.url} startFrom={Math.round(debut * FPS)} muted style={{ height: "100%", width: "auto", display: "block", borderRadius: 52 * k }} />
            </div>
          </div>
        )}
        {fond.type === "video" && !copie.media?.telephone && <OffthreadVideo src={fond.url} startFrom={Math.round(debut * FPS)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
        {fond.type === "image" && !copie.zoom && <Img src={fond.url} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${zoom})` }} />}
        {fond.type === "image" && copie.zoom && (
          <div style={{ width: "100%", height: "100%", transform: `scale(${zoom})` }}>
            <Img src={fond.url} style={{ position: "absolute", maxWidth: "none", width: pc(1 / (copie.zoom.x1 - copie.zoom.x0)), height: pc(1 / (copie.zoom.y1 - copie.zoom.y0)), left: pc(-copie.zoom.x0 / (copie.zoom.x1 - copie.zoom.x0)), top: pc(-copie.zoom.y0 / (copie.zoom.y1 - copie.zoom.y0)) }} />
          </div>
        )}
      </div>
      {fond.type === "couleur" && <AbsoluteFill style={{ backgroundColor: fond.couleur }} />}
      {copie.masques.map((m, i) => (
        <div
          key={i}
          style={{
            position: "absolute", left: `${(m.x0 - pad) * 100}%`, top: `${(m.y0 - pad) * 100}%`, width: `${(m.x1 - m.x0 + 2 * pad) * 100}%`, height: `${(m.y1 - m.y0 + 2 * pad) * 100}%`,
            borderRadius: 18 * k,
            ...(m.couleur === "flou" ? { backdropFilter: `blur(${28 * k}px)`, WebkitBackdropFilter: `blur(${28 * k}px)`, backgroundColor: "rgba(0,0,0,0.18)" } : { backgroundColor: m.couleur }),
          }}
        />
      ))}
      {texte && (
        <div style={{ position: "absolute", left: `${(c ? Math.max(0.04, Math.min(c.x0, 1 - c.x1)) : 0.08) * 100}%`, right: `${(c ? Math.max(0.04, Math.min(c.x0, 1 - c.x1)) : 0.08) * 100}%`, top: `${((c ? (c.y0 + c.y1) / 2 : 0.5)) * 100}%`, transform: "translateY(-50%)", display: "flex", justifyContent: "center" }}>
          {variante === "nu" ? (
            <span style={{ fontFamily: "Inter, -apple-system, Helvetica, sans-serif", fontWeight: 500, fontSize: size, lineHeight: 1.28, textAlign: "center", color: copie.style === "noir" ? "#000" : "#fff", whiteSpace: "pre-line" }}>{texte}</span>
          ) : (
            <InstaText texte={texte} size={size} variante={variante} />
          )}
        </div>
      )}
    </AbsoluteFill>
  );
}
