import { AbsoluteFill, Img, Loop, OffthreadVideo, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { Fond, TexteStyle } from "../../../src/lib/gen/recipe";
import { InstaText, SafeText, textSize, useVitesse } from "./insta";
import { FPS } from "../../../src/lib/gen/recipe";

/** Style « réaction » : une personne (vidéo ou photo) plein écran, la légende par-dessus, léger zoom avant. */
export function Reaction({ fond, debut = 0, clip, frames, texte, bulle, position, reglage }: { fond: Fond; debut?: number; clip?: number; frames: number; texte: string; bulle?: boolean; position?: "haut" | "centre" | "bas"; reglage?: { taille?: number; style?: TexteStyle; voile?: number } }) {
  const f = useCurrentFrame();
  const vitesse = useVitesse();
  const { width } = useVideoConfig();
  const k = width / 1080;
  const scale = interpolate(f, [0, frames], [1.0, 1.09]);
  const appear = 1; // le texte est là dès la première image
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <AbsoluteFill style={{ transform: `scale(${scale})` }}>
        {fond.type === "video" && <Clip url={fond.url} debut={debut} clip={clip} frames={frames} vitesse={vitesse} />}
        {fond.type === "image" && <Img src={fond.url} style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
      </AbsoluteFill>
      {texte && (reglage?.voile ?? 0) > 0 && <AbsoluteFill style={{ backgroundColor: `rgba(0,0,0,${Math.min(0.6, reglage!.voile!)})` }} />}
      {texte && <SafeText k={k} position={position ?? "haut"} opacity={appear}><InstaText texte={texte} size={textSize(texte, k, reglage?.taille)} variante={reglage?.style ?? "boite_blanche"} /></SafeText>}
    </AbsoluteFill>
  );
}

/**
 * La vidéo de fond d'un plan, même quand le plan dure plus longtemps qu'elle : on la ralentit
 * (jusqu'à ×0,7, ça reste naturel), puis, s'il en manque encore, elle repart du début en boucle
 * au lieu de rester figée sur sa dernière image.
 */
function Clip({ url, debut, clip, frames, vitesse }: { url: string; debut: number; clip?: number; frames: number; vitesse: number }) {
  const style = { width: "100%", height: "100%", objectFit: "cover" as const };
  const dispo = clip ? Math.max(0.5, clip - debut - 0.1) : 0;
  const besoin = (frames / FPS) * vitesse;
  if (!clip || besoin <= dispo) return <OffthreadVideo src={url} startFrom={Math.round(debut * FPS)} playbackRate={vitesse} muted style={style} />;
  const rate = Math.max(0.7, vitesse * (dispo / besoin));
  const tour = Math.max(FPS, Math.floor((dispo / rate) * FPS));
  if (tour >= frames) return <OffthreadVideo src={url} startFrom={Math.round(debut * FPS)} playbackRate={rate} muted style={style} />;
  return <Loop durationInFrames={tour}><OffthreadVideo src={url} startFrom={Math.round(debut * FPS)} playbackRate={rate} muted style={style} /></Loop>;
}
