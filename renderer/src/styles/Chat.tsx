import { AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import { FPS } from "../../../src/lib/gen/recipe";

/** Un message : « > » au début de la ligne = envoyé par moi (à droite, en vert), sinon reçu. */
export type Msg = { moi: boolean; texte: string };
export const lireChat = (raw: string): Msg[] => raw.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => (l.startsWith(">") ? { moi: true, texte: l.slice(1).trim() } : { moi: false, texte: l.replace(/^<\s*/, "") }));

const SF = "-apple-system, 'SF Pro Text', Inter, Helvetica, sans-serif";

/** Quand chaque message arrive (s) : le temps de lire le précédent, et « écrit… » avant une réponse reçue. */
export function horaires(msgs: Msg[], duree: number) {
  const base = msgs.map((m, i) => (i === 0 ? 0.4 : 0.55 + m.texte.split(/\s+/).length * 0.07) + (m.moi ? 0 : i === 0 ? 0 : 0.7));
  const lect = msgs.map((m) => m.texte.split(/\s+/).length * 0.24);
  // Le temps de lire chaque message s'ajoute avant le suivant.
  const t: number[] = [];
  let acc = 0;
  for (let i = 0; i < msgs.length; i++) { acc += base[i] + (i ? lect[i - 1] : 0); t.push(acc); }
  const besoin = acc + lect[lect.length - 1] + 1.2;
  const k = besoin > 0 ? Math.min(1.25, duree / besoin) : 1;
  return t.map((x) => x * k);
}

/**
 * Style « conversation WhatsApp » (façon whatbrandonthinks) : l'écran d'une discussion sur iPhone,
 * les messages arrivent un par un, « écrit… » s'affiche avant chaque message reçu.
 */
export function Chat({ texte, nom, avatar, frames, heure, statique }: { texte: string; nom: string; avatar: string | null; frames: number; heure: string; statique?: boolean }) {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const k = width / 1080;
  const msgs = lireChat(texte);
  const t = horaires(msgs, frames / FPS);
  // Statique : la conversation entière dès la 1re image.
  const now = statique ? 1e6 : f / FPS;
  const vus = msgs.map((_, i) => now >= t[i]);
  const ecrit = msgs.findIndex((m, i) => !m.moi && i > 0 && now >= t[i] - 0.75 && now < t[i]);
  // Heures des messages : une minute de plus toutes les deux bulles.
  const [hh, mm] = heure.split(":").map(Number);
  const hm = (i: number) => { const m = (hh || 23) * 60 + (mm || 12) + Math.floor(i / 2); return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
  const top = 260 * k, bas = 170 * k;
  // Si la conversation dépasse l'écran, elle remonte doucement (estimation de la hauteur des bulles).
  const hBulle = (m: Msg) => (Math.ceil((m.texte.length * 25 * k) / (740 * k)) * 64 + 62) * k + 14 * k;
  const total = msgs.reduce((s, m, i) => s + (vus[i] ? hBulle(m) : 0), 0) + (ecrit >= 0 ? 110 * k : 0);
  const dispo = height - top - bas - 40 * k;
  const monte = Math.max(0, total - dispo);
  return (
    <AbsoluteFill style={{ backgroundColor: "#EFE7DE", fontFamily: SF }}>
      {/* Papier peint discret. */}
      <AbsoluteFill style={{ backgroundImage: `radial-gradient(rgba(120,100,80,0.10) ${2.2 * k}px, transparent ${2.4 * k}px)`, backgroundSize: `${46 * k}px ${46 * k}px` }} />
      <div style={{ position: "absolute", left: 0, right: 0, top, bottom: bas, overflow: "hidden" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 * k, padding: `${30 * k}px ${34 * k}px`, transform: `translateY(${-monte}px)` }}>
          <div style={{ alignSelf: "center", background: "rgba(255,255,255,0.85)", borderRadius: 14 * k, padding: `${8 * k}px ${20 * k}px`, fontSize: 26 * k, color: "#54656F", marginBottom: 10 * k }}>Aujourd’hui</div>
          {msgs.map((m, i) => vus[i] && <Bulle key={i} m={m} k={k} heure={hm(i)} d={now - t[i]} />)}
          {ecrit >= 0 && <Ecrit k={k} f={f} />}
        </div>
      </div>
      <Entete nom={nom} avatar={avatar} k={k} heure={heure} ecrit={ecrit >= 0} />
      <Saisie k={k} />
    </AbsoluteFill>
  );
}

function Bulle({ m, k, heure, d }: { m: Msg; k: number; heure: string; d: number }) {
  const p = interpolate(d, [0, 0.18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(1.6)) });
  return (
    <div style={{ alignSelf: m.moi ? "flex-end" : "flex-start", maxWidth: "80%", background: m.moi ? "#D9FDD3" : "#fff", borderRadius: 26 * k, [m.moi ? "borderTopRightRadius" : "borderTopLeftRadius"]: 6 * k, padding: `${14 * k}px ${22 * k}px ${12 * k}px`, boxShadow: `0 ${1.5 * k}px ${1.5 * k}px rgba(0,0,0,0.13)`, transform: `scale(${0.6 + 0.4 * p})`, opacity: p, transformOrigin: m.moi ? "100% 100%" : "0% 100%" }}>
      <span style={{ fontSize: 50 * k, lineHeight: 1.28, color: "#111B21" }}>{m.texte}</span>
      <span style={{ float: "right", marginLeft: 16 * k, marginTop: 18 * k, fontSize: 27 * k, color: "#667781", display: "inline-flex", alignItems: "center", gap: 6 * k }}>
        {heure}
        {m.moi && <svg width={34 * k} height={22 * k} viewBox="0 0 18 11"><path d="M1 6l3 3 6-7M7 9l1 1 7-8" fill="none" stroke="#53BDEB" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>}
      </span>
    </div>
  );
}

function Ecrit({ k, f }: { k: number; f: number }) {
  return (
    <div style={{ alignSelf: "flex-start", background: "#fff", borderRadius: 26 * k, borderTopLeftRadius: 6 * k, padding: `${26 * k}px ${28 * k}px`, display: "flex", gap: 10 * k, boxShadow: `0 ${1.5 * k}px ${1.5 * k}px rgba(0,0,0,0.13)` }}>
      {[0, 1, 2].map((i) => <span key={i} style={{ width: 16 * k, height: 16 * k, borderRadius: "50%", background: "#8696A0", transform: `translateY(${Math.sin(f / 4 - i * 0.9) * 5 * k}px)`, opacity: 0.55 + 0.45 * Math.max(0, Math.sin(f / 4 - i * 0.9)) }} />)}
    </div>
  );
}

function Entete({ nom, avatar, k, heure, ecrit }: { nom: string; avatar: string | null; k: number; heure: string; ecrit: boolean }) {
  const bleu = "#007AFF";
  return (
    <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 260 * k, background: "rgba(246,246,246,0.97)", borderBottom: `${1.5 * k}px solid #D1D1D6` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: `${44 * k}px ${70 * k}px 0`, fontSize: 36 * k, fontWeight: 600, color: "#000" }}>
        <span>{heure}</span>
        <span style={{ display: "flex", gap: 12 * k, alignItems: "center" }}>
          <svg width={40 * k} height={26 * k} viewBox="0 0 20 13">{[0, 1, 2, 3].map((i) => <rect key={i} x={i * 5} y={9 - i * 3} width="3.4" height={4 + i * 3} rx="1" fill="#000" />)}</svg>
          <svg width={60 * k} height={28 * k} viewBox="0 0 30 14"><rect x="0.5" y="0.5" width="25" height="13" rx="4" fill="none" stroke="#000" opacity="0.4" /><rect x="2.5" y="2.5" width="15" height="9" rx="2" fill="#000" /><rect x="27" y="4.5" width="2" height="5" rx="1" fill="#000" opacity="0.4" /></svg>
        </span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 18 * k, padding: `${34 * k}px ${30 * k}px 0` }}>
        <svg width={30 * k} height={50 * k} viewBox="0 0 12 20"><path d="M10 2L2 10l8 8" fill="none" stroke={bleu} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span style={{ color: bleu, fontSize: 36 * k, marginLeft: -6 * k }}>12</span>
        <div style={{ width: 90 * k, height: 90 * k, borderRadius: "50%", overflow: "hidden", background: "#CFD8DC", marginLeft: 8 * k, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 44 * k, fontWeight: 600 }}>
          {avatar ? <Img src={avatar} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : nom.slice(0, 1).toUpperCase()}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 38 * k, fontWeight: 600, color: "#000" }}>{nom}</div>
          <div style={{ fontSize: 27 * k, color: "#8E8E93" }}>{ecrit ? "écrit…" : "en ligne"}</div>
        </div>
        <svg width={58 * k} height={40 * k} viewBox="0 0 26 18" style={{ marginRight: 34 * k }}><rect x="1" y="2" width="16" height="14" rx="3.5" fill="none" stroke={bleu} strokeWidth="1.8" /><path d="M17 7l7-4v12l-7-4z" fill="none" stroke={bleu} strokeWidth="1.8" strokeLinejoin="round" /></svg>
        <svg width={46 * k} height={46 * k} viewBox="0 0 24 24"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 005 5L15 12l5 2v4a2 2 0 01-2 2A16 16 0 013 5a2 2 0 012-2z" fill="none" stroke={bleu} strokeWidth="1.8" strokeLinejoin="round" /></svg>
      </div>
    </div>
  );
}

function Saisie({ k }: { k: number }) {
  const bleu = "#007AFF";
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 170 * k, background: "rgba(246,246,246,0.97)", borderTop: `${1.5 * k}px solid #D1D1D6`, display: "flex", alignItems: "flex-start", gap: 22 * k, padding: `${22 * k}px ${30 * k}px 0` }}>
      <svg width={46 * k} height={46 * k} viewBox="0 0 24 24"><path d="M12 4v16M4 12h16" stroke={bleu} strokeWidth="2" strokeLinecap="round" /></svg>
      <div style={{ flex: 1, height: 62 * k, borderRadius: 32 * k, background: "#fff", border: `${1.5 * k}px solid #D1D1D6` }} />
      <svg width={50 * k} height={46 * k} viewBox="0 0 26 24"><rect x="2" y="6" width="22" height="15" rx="3" fill="none" stroke={bleu} strokeWidth="1.8" /><circle cx="13" cy="13.5" r="4" fill="none" stroke={bleu} strokeWidth="1.8" /><path d="M9 6l2-3h4l2 3" fill="none" stroke={bleu} strokeWidth="1.8" /></svg>
      <svg width={40 * k} height={50 * k} viewBox="0 0 18 24"><rect x="5" y="2" width="8" height="13" rx="4" fill="none" stroke={bleu} strokeWidth="1.8" /><path d="M2 11a7 7 0 0014 0M9 18v4" fill="none" stroke={bleu} strokeWidth="1.8" strokeLinecap="round" /></svg>
    </div>
  );
}
