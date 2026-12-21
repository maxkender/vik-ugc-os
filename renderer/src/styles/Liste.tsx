import { AbsoluteFill, Img, OffthreadVideo, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { FPS, type Fond, type Oeuvre } from "../../../src/lib/gen/recipe";
import { SAFE } from "./insta";

/** Le fond d'une liste : une image (ou vidéo), ou plusieurs qui s'enchaînent en coupe sèche, avec un lent zoom. */
function Fonds({ fond, oeuvres, frames, rythme, filtre }: { fond: Fond; oeuvres: Oeuvre[]; frames: number; rythme: number; filtre?: string }) {
  const f = useCurrentFrame();
  const imgs = oeuvres.map((o) => o.image).filter(Boolean);
  if (!imgs.length && fond.type === "video") return <OffthreadVideo src={fond.url} muted style={{ width: "100%", height: "100%", objectFit: "cover", filter: filtre }} />;
  if (!imgs.length && fond.type === "image") imgs.push(fond.url);
  if (!imgs.length) return <AbsoluteFill style={{ background: fond.type === "couleur" ? fond.couleur : "#111" }} />;
  const per = Math.max(8, Math.round(rythme * FPS));
  const i = imgs.length === 1 ? 0 : Math.floor(f / per) % imgs.length;
  const local = imgs.length === 1 ? f : f % per;
  const z = interpolate(local, [0, imgs.length === 1 ? Math.max(1, frames) : per], [1.03, 1.1]);
  return <Img src={imgs[i]} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transform: `scale(${z})`, filter: filtre }} />;
}

/**
 * Style « liste », trois mises en page :
 * - « carte » (par défaut) : gros titre, sous-titre en italique, puis une liste (« Jour 1. … », 2 colonnes si elle est longue,
 *   « | 2 min » = durée alignée à droite, 1 colonne qui défile si besoin) sur une image ou une vidéo assombrie ;
 * - « bandeau » : une bande blanche en haut avec la phrase entre guillemets, puis la liste numérotée sur fond noir ;
 * - « pile » : quelques lignes courtes empilées au centre, en blanc, sur des images qui s'enchaînent.
 * Texte : lignes avant la 1re ligne vide = en-tête (titre puis sous-titre), après = éléments.
 */
export function Liste({ fond, oeuvres = [], texte, frames, look, rythme = 1 }: { fond: Fond; oeuvres?: Oeuvre[]; texte: string; frames: number; look?: string; rythme?: number }) {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const k = width / 1080;
  const blocs = texte.split(/\n\s*\n/);
  const tete = (blocs.length > 1 ? blocs[0] : "").split("\n").map((l) => l.trim()).filter(Boolean);
  const items = (blocs.length > 1 ? blocs.slice(1).join("\n") : blocs[0]).split("\n").map((l) => l.trim()).filter(Boolean);

  if (look === "pile") {
    const size = (items.length > 7 ? 46 : 56) * k;
    return (
      <AbsoluteFill style={{ backgroundColor: "#000" }}>
        <Fonds fond={fond} oeuvres={oeuvres} frames={frames} rythme={rythme} filtre="brightness(0.62) saturate(0.85)" />
        <div style={{ position: "absolute", left: SAFE.left * k, right: SAFE.left * k, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: size * 0.62 }}>
          {items.map((l, i) => <div key={i} style={{ fontFamily: "Inter, sans-serif", fontWeight: 500, fontSize: size, lineHeight: 1.18, color: "#fff", textAlign: "center", textShadow: `0 ${2 * k}px ${12 * k}px rgba(0,0,0,0.85)` }}>{l}</div>)}
        </div>
      </AbsoluteFill>
    );
  }

  if (look === "bandeau") {
    const size = (items.length > 10 ? 50 : 56) * k;
    return (
      <AbsoluteFill style={{ backgroundColor: "#000" }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 430 * k, background: "#fff", display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", padding: `0 ${70 * k}px ${44 * k}px`, textAlign: "center" }}>
          {tete.map((l, i) => <div key={i} style={{ fontFamily: "Inter, sans-serif", fontWeight: 600, fontSize: 52 * k, lineHeight: 1.22, color: "#000" }}>{l}</div>)}
        </div>
        <div style={{ position: "absolute", left: 80 * k, right: 80 * k, top: 530 * k, display: "flex", flexDirection: "column", gap: size * 0.52 }}>
          {items.map((l, i) => <div key={i} style={{ fontFamily: "Inter, sans-serif", fontWeight: 400, fontSize: size, color: i < 2 ? "#8a8a8a" : "#f2f2f2" }}>{/^\d+[.)]/.test(l) ? l : `${i + 1}. ${l}`}</div>)}
        </div>
      </AbsoluteFill>
    );
  }

  // « carte »
  const [titre = "", sous = ""] = tete;
  const deux = items.length > 14 && !items.some((l) => l.includes("|"));
  const colonnes = deux ? [items.slice(0, Math.ceil(items.length / 2)), items.slice(Math.ceil(items.length / 2))] : [items];
  const zone = height - 600 * k - SAFE.bottom * k * 0.45;
  const rangs = deux ? Math.ceil(items.length / 2) : items.length;
  const size0 = (deux ? Math.min(40, Math.max(30, zone / k / (rangs * 1.38))) : rangs * 1.38 * 48 * k <= zone ? 48 : 42) * k;
  // Jamais de titre coupé par « … » : la taille baisse jusqu'à ce que la ligne la plus longue tienne dans sa colonne.
  const colonne = deux ? (width - 112 * k - 28 * k) / 2 : width - 112 * k;
  const em = (t: string) => [...t].reduce((n, ch) => n + (/[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch) ? 1 : /[ilj.,:;'’!|()\s]/.test(ch) ? 0.3 : /[A-ZÀ-ÞΑ-Ωmw0-9MW]/.test(ch) ? 0.68 : 0.56), 0);
  const plusLongue = Math.max(0, ...items.map((l) => em(l.split("|")[0].trim()) + 0.12));
  const size = plusLongue * size0 > colonne * 0.97 ? Math.max(20 * k, (colonne * 0.97 - 10 * k) / plusLongue) : size0;
  const ligne = size * 1.38;
  const hauteur = (deux ? Math.ceil(items.length / 2) : items.length) * ligne;
  const defile = !deux && hauteur > zone ? interpolate(f, [FPS * 0.6, frames], [0, hauteur - zone * 0.85], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
  const tSize = (titre.length > 28 ? 82 : 96) * k;
  const item = (l: string, i: number) => {
    const [g, duree] = l.split("|").map((x) => x.trim());
    const m = /^([^.]+\.)\s*(.*)$/.exec(g);
    return (
      <div key={i} style={{ display: "flex", alignItems: "baseline", height: ligne, fontFamily: "Inter, sans-serif", fontSize: size, fontWeight: 500, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textShadow: `0 ${1 * k}px ${8 * k}px rgba(0,0,0,0.8)` }}>
        {m ? <><b style={{ fontWeight: 800, marginRight: 10 * k }}>{m[1]}</b><span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{m[2]}</span></> : <span>{g}</span>}
        {duree && <span style={{ marginLeft: "auto", paddingLeft: 20 * k, fontWeight: 600, opacity: 0.95 }}>{duree}</span>}
      </div>
    );
  };
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <Fonds fond={fond} oeuvres={oeuvres} frames={frames} rythme={rythme} />
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.5) 40%, rgba(0,0,0,0.62) 100%)" }} />
      <div style={{ position: "absolute", left: 80 * k, right: 80 * k, top: 190 * k, textAlign: "center" }}>
        <div style={{ fontFamily: "Inter, sans-serif", fontWeight: 800, fontSize: tSize, lineHeight: 1.02, color: "#fff", textTransform: "uppercase", letterSpacing: 0.005 * tSize, textShadow: `0 ${2 * k}px ${12 * k}px rgba(0,0,0,0.5)` }}>{titre}</div>
        {sous && <div style={{ fontFamily: "Inter, sans-serif", fontStyle: "italic", fontWeight: 500, fontSize: 40 * k, color: "#fff", marginTop: 22 * k, textShadow: `0 ${1 * k}px ${8 * k}px rgba(0,0,0,0.6)` }}>{sous}</div>}
      </div>
      <div style={{ position: "absolute", left: 56 * k, right: 56 * k, top: 600 * k, height: zone, overflow: "hidden", WebkitMaskImage: defile ? "linear-gradient(180deg, transparent 0, #000 8%, #000 90%, transparent 100%)" : undefined }}>
        <div style={{ display: "flex", gap: 28 * k, transform: `translateY(${-defile}px)` }}>
          {colonnes.map((col, c) => <div key={c} style={{ flex: 1, minWidth: 0 }}>{col.map((l, i) => item(l, i))}</div>)}
        </div>
      </div>
    </AbsoluteFill>
  );
}
