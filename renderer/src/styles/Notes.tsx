import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

const SF = "-apple-system, 'SF Pro Text', Inter, Helvetica, sans-serif";
const JAUNE = "#E0A100";

/**
 * Style « note iPhone » : l'app Notes en plein écran. 1re ligne = titre en gras, « - » = puce (tiret),
 * « mot : définition » met le mot en gras. Tout est là dès le début (lisible en statique), le curseur clignote à la fin.
 */
export function Notes({ texte, date, frames }: { texte: string; date: string; frames: number }) {
  const f = useCurrentFrame();
  const { width } = useVideoConfig();
  const k = width / 1080;
  const [titre = "", ...lignes] = texte.split("\n");
  const z = interpolate(f, [0, frames], [1, 1.03], { extrapolateRight: "clamp" });
  const curseur = Math.floor(f / 16) % 2 === 0;
  const puces = lignes.filter((l) => l.trim().startsWith("-")).length;
  const corps = puces > 4 || lignes.join(" ").length > 420 ? 44 : 50;
  return (
    <AbsoluteFill style={{ backgroundColor: "#fff", fontFamily: SF, color: "#000" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: `${44 * k}px ${70 * k}px 0`, fontSize: 36 * k, fontWeight: 600 }}>
        <span>{date.split(" à ")[1] ?? "01:47"}</span>
        <span style={{ display: "flex", gap: 12 * k, alignItems: "center" }}>
          <svg width={40 * k} height={26 * k} viewBox="0 0 20 13">{[0, 1, 2, 3].map((i) => <rect key={i} x={i * 5} y={9 - i * 3} width="3.4" height={4 + i * 3} rx="1" fill="#000" />)}</svg>
          <svg width={60 * k} height={28 * k} viewBox="0 0 30 14"><rect x="0.5" y="0.5" width="25" height="13" rx="4" fill="none" stroke="#000" opacity="0.4" /><rect x="2.5" y="2.5" width="6" height="9" rx="2" fill="#FF3B30" /><rect x="27" y="4.5" width="2" height="5" rx="1" fill="#000" opacity="0.4" /></svg>
        </span>
      </div>
      <div style={{ display: "flex", alignItems: "center", padding: `${40 * k}px ${34 * k}px 0`, color: JAUNE, fontSize: 40 * k }}>
        <svg width={30 * k} height={50 * k} viewBox="0 0 12 20"><path d="M10 2L2 10l8 8" fill="none" stroke={JAUNE} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span style={{ marginLeft: 12 * k }}>Notes</span>
        <span style={{ flex: 1 }} />
        <svg width={44 * k} height={52 * k} viewBox="0 0 20 24" style={{ marginRight: 34 * k }}><path d="M10 2v13M5 7l5-5 5 5M4 11H2v11h16V11h-2" fill="none" stroke={JAUNE} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <svg width={50 * k} height={50 * k} viewBox="0 0 24 24" style={{ marginRight: 30 * k }}><circle cx="12" cy="12" r="10" fill="none" stroke={JAUNE} strokeWidth="1.8" /><circle cx="7.5" cy="12" r="1.4" fill={JAUNE} /><circle cx="12" cy="12" r="1.4" fill={JAUNE} /><circle cx="16.5" cy="12" r="1.4" fill={JAUNE} /></svg>
        <span style={{ fontWeight: 600 }}>OK</span>
      </div>
      <div style={{ padding: `${36 * k}px ${64 * k}px 0`, transform: `scale(${z})`, transformOrigin: "50% 0%" }}>
        <div style={{ textAlign: "center", color: "#8E8E93", fontSize: 28 * k, marginBottom: 26 * k }}>{date}</div>
        <div style={{ fontSize: 66 * k, fontWeight: 700, lineHeight: 1.12, letterSpacing: -0.01 * 66 * k, marginBottom: 30 * k }}>{titre}</div>
        {lignes.map((l, i) => {
          const s = l.trim();
          if (!s) return <div key={i} style={{ height: 26 * k }} />;
          const puce = s.startsWith("-");
          const corpsTxt = puce ? s.replace(/^-\s*/, "") : s;
          const [mot, ...def] = corpsTxt.split(/\s:\s|\s—\s/);
          const fin = i === lignes.length - 1;
          return (
            <div key={i} style={{ display: "flex", gap: 22 * k, fontSize: corps * k, lineHeight: 1.3, marginBottom: (puce ? 14 : 22) * k, paddingLeft: puce ? 6 * k : 0 }}>
              {puce && <span>–</span>}
              <span>
                {def.length ? <><b>{mot}</b> : {def.join(" : ")}</> : corpsTxt}
                {fin && <span style={{ display: "inline-block", width: 4 * k, height: corps * 1.1 * k, background: JAUNE, marginLeft: 6 * k, verticalAlign: "middle", opacity: curseur ? 1 : 0 }} />}
              </span>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 60 * k, display: "flex", justifyContent: "space-around", padding: `0 ${60 * k}px` }}>
        {["M4 6h2M9 6h11M4 12h2M9 12h11M4 18h2M9 18h11", "M12 5v14M5 12h14", "M4 20l4-1L19 8l-3-3L5 16z", "M4 4h11l5 5v11H4zM9 15l6-6"].map((d, i) => (
          <svg key={i} width={50 * k} height={50 * k} viewBox="0 0 24 24"><path d={d} fill="none" stroke={JAUNE} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        ))}
      </div>
    </AbsoluteFill>
  );
}
