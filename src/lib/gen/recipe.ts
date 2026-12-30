/**
 * Recette d'une créa vidéo : une suite de plans, chacun avec un fond, un style visuel, des textes, une durée et une animation.
 * Partagé entre le QG et le moteur de rendu (renderer/), sans dépendance.
 */
export const FPS = 30;
export type Fond = { type: "image"; url: string } | { type: "video"; url: string } | { type: "couleur"; couleur: string };
export type Style = "centered_text" | "lockscreen" | "image" | "homescreen" | "montage" | "demo" | "story" | "tweet" | "reaction" | "outro" | "copie" | "explainer" | "chat" | "notes" | "affiche" | "liste" | "cinetique";
export type Anim = "zoom_lent" | "fondu" | "aucune";
/** Entrée d'un plan, façon Deepstash : swipe vers le haut ou le côté, zoom punch, whip (filé), flash blanc, fondu, coupe franche. */
export type Transition = "fondu" | "coupe" | "swipe_haut" | "swipe_gauche" | "zoom" | "whip" | "flash";
export const TRANSITIONS: [Transition, string][] = [["coupe", "Coupe"], ["fondu", "Fondu"], ["swipe_haut", "Swipe ↑"], ["swipe_gauche", "Swipe ←"], ["zoom", "Zoom"], ["whip", "Whip"], ["flash", "Flash"]];
/** Une œuvre montrée dans un widget (écran d'accueil Artura). */
export type Plaque = { url: string; w: number; h: number; widget: [number, number, number, number]; coupe: number; rayon: number };
export type Oeuvre = { image: string; titre: string; sous_titre: string; texte: string };
/** Zone de l'image, en part de la largeur et de la hauteur (0 à 1). */
export type Cadre = { x0: number; y0: number; x1: number; y1: number };
/** Copie fidèle : le texte d'origine caché (couleur de sa boîte, ou flou), et notre texte posé au même endroit, dans le même style. */
export type CopiePlan = { /** La partie de l'image à montrer (au format du cadre), pour un détail d'une œuvre. */ zoom?: Cadre; /** Même style : l'image ou la vidéo ne remplit pas l'écran, elle est posée dans ce cadre sur un fond uni (noir par défaut). */ media?: Cadre & { couleur?: string; /** Notre démo : l'écran du téléphone en entier (rien de coupé), coins arrondis, centré dans ce cadre. */ telephone?: boolean }; masques: (Cadre & { couleur: string })[]; cadre?: Cadre; style: "boite_blanche" | "boite_noire" | "blanc" | "blanc_contour" | "noir"; taille?: number };
/** Explainer illustré : une scène (image générée) par phrase de la voix-off, et chaque mot dit, en s depuis le début de la voix. */
export type Scene = { image: string; debut: number; fin: number };
export type Mot = { m: string; d: number; f: number };
export type Plan = {
  /** Explainer illustré : les scènes et les mots de la voix-off. */ scenes?: Scene[]; mots?: Mot[];
  /** Statique : tout est affiché dès la 1re image. */ statique?: boolean;
  style: Style; fond: Fond; duree: number; anim: Anim; textes: Record<string, string>;
  /** Écran verrouillé : l'image affichée dans le widget (le tableau du jour). */ vignette?: string;
  /** Écran d'accueil : les œuvres du widget, une par jour, le nom des jours, et l'app (nom, icône, titre du widget). */
  oeuvres?: Oeuvre[]; jours?: string[]; app?: { nom: string; icone: string | null; widget: string };
  /** Écran d'accueil réel : une capture de vrai iPhone ; seul l'intérieur du widget change (rectangle en px de la capture). */
  plaque?: Plaque;
  /** Démo : la vidéo de l'app (enregistrée sur le simulateur), et où commencer dedans (s). */
  video?: string; debut?: number;
  /** Démo : le fil de l'app filmé (tableaux qui défilent) et la mise en scène tirée pour cette créa. */ fil?: string | null; variante?: "plein" | "main" | "coupes" | "zoom" | "filmee" | "ecran";
  /** Démo filmée à la main (vraie vidéo, montée telle quelle) et l'endroit où on y entre (s). */ filmee?: string; filmee_debut?: number;
  /** Montage : « nb » = noir et blanc, grain, vignette ; « diapo » = photos qui défilent en coupes nettes, à rythme fixe, dans un cadre. */ look?: "nb" | "diapo" | "bandeau" | "pile" | "carte";
  /** Liste : secondes par image du fond. */ rythme?: number;
  /** Durée de la vidéo de fond (réaction) : si le plan est plus long, la vidéo ralentit un peu puis boucle. */ clip_secondes?: number;
  /** Légende dans une bulle blanche plutôt qu'en blanc sur l'image. */ bulle?: boolean; position?: "haut" | "centre" | "bas";
  /** Tweet : pseudo et avatar. */ pseudo?: string; icone?: string | null;
  /** Démo : les petites phrases qui montrent l'intérêt de l'app, une par passage. */ points?: string[];
  /** Réglages du montage, plan par plan : vitesse des vidéos, hauteur du texte (0 = haut, 1 = bas), taille du texte. */
  vitesse?: number; texte_y?: number; texte_taille?: number;
  /** Copie fidèle d'une pub : masques et cadre du texte. */ copie?: CopiePlan;
  /** Comment ce plan arrive après le précédent (fondu par défaut). */ transition?: Transition;
  /** Démo « écran » : plusieurs passages de l'enregistrement (s), montés à la suite en coupes franches. */ sequences?: number[];
};
/** Une vidéo qu'on peut mettre dans un plan démo depuis l'éditeur : un enregistrement d'écran ou une démo filmée IRL. */
export type SourceDemo = { id: string; kind: "ecran" | "irl"; nom: string; url: string; secondes: number | null };
/** Le montage choisi à la main : la suite des plans, chacun repris d'un plan de base (index), avec ses réglages. */
/** Un plan de B-roll (vidéo commune taguée « b-roll »), ajouté dans un montage comme fond « asset:id ». */
export type Broll = { id: string; nom: string; categorie: string; secondes: number | null; url: string };
export type PlanMontage = { /** Écran verrouillé : l'image dans le widget (« asset:id »), le fond restant le même. */ vignette?: string; copie?: CopiePlan; /** Plan copié refait en écran de l'app (heure, date, widget) sur un nouveau fond, au lieu de l'image nue. */ ecran?: "lockscreen"; fond?: Fond; base: number; source?: string; duree?: number; debut?: number; vitesse?: number; texte?: string; y?: number; taille?: number; transition?: Transition };

/** Applique le montage aux plans de base (même calcul dans l'aperçu du QG et au rendu final). */
export function appliquerMontage(plans: Plan[], montage: PlanMontage[] | undefined, sources: SourceDemo[] = []): Plan[] {
  if (!montage?.length) return plans;
  const out: Plan[] = [];
  for (const m of montage) {
    // Plan ajouté dans l'éditeur sans équivalent dans la recette (ex. une démo sur un format statique).
    const b = m.base === -1 ? ({ style: "demo", fond: { type: "couleur", couleur: "#000" }, duree: 4, anim: "aucune", textes: {}, points: [] } as Plan) : plans[m.base];
    if (!b) continue;
    const p: Plan = { ...b, textes: { ...b.textes } };
    // Copie fidèle : un plan d'origine (ou notre démo, ou une image refaite) en plein écran, avec notre texte à la place du sien.
    if (m.copie && m.ecran === "lockscreen") {
      // Écran verrouillé refait : notre tableau derrière, l'heure, la date et le widget (1re ligne = le mot, la suite = sa définition).
      const [mot = "", ...reste] = (m.texte ?? "").split("\n");
      out.push({ style: "lockscreen", fond: m.fond ?? { type: "couleur", couleur: "#000" }, duree: Math.max(0.3, Math.min(60, m.duree ?? 2)), anim: "aucune", textes: { mot: mot.trim(), definition: reste.join(" ").trim() }, ...(m.vignette ? { vignette: m.vignette } : {}), ...(m.transition ? { transition: m.transition } : {}) });
      continue;
    }
    if (m.copie) {
      out.push({ style: "copie", fond: m.fond ?? { type: "couleur", couleur: "#000" }, duree: Math.max(0.3, Math.min(60, m.duree ?? 2)), anim: "aucune", textes: { texte: m.texte ?? "" }, copie: m.copie, debut: m.debut ?? 0, ...(m.transition ? { transition: m.transition } : {}) });
      continue;
    }
    const src = m.source ? sources.find((s) => s.id === m.source) : undefined;
    if (src && p.style === "demo") {
      if (src.kind === "irl") { p.variante = "filmee"; p.filmee = src.url; p.filmee_debut = m.debut ?? 0; p.video = p.video || src.url; }
      else { p.variante = "ecran"; p.video = src.url; p.fil = null; p.debut = m.debut ?? 0; }
    } else if (m.debut != null) {
      if (p.style === "demo") { if (p.variante === "filmee") p.filmee_debut = m.debut; else p.debut = m.debut; }
      else p.debut = m.debut;
    }
    if (m.duree != null) p.duree = Math.max(0.3, Math.min(60, m.duree));
    if (m.vitesse != null) p.vitesse = Math.max(0.25, Math.min(4, m.vitesse));
    if (m.y != null) p.texte_y = Math.max(0, Math.min(1, m.y));
    if (m.transition) p.transition = m.transition;
    if (m.taille != null) p.texte_taille = Math.max(0.5, Math.min(2, m.taille));
    if (m.texte != null) {
      if (p.style === "demo") p.points = m.texte.split("\n").map((x) => x.trim()).filter(Boolean);
      else { const k = Object.keys(p.textes).find((x) => x !== "pseudo" && x !== "sous") ?? "texte"; p.textes[k] = m.texte; }
    }
    out.push(p);
  }
  return out.length ? out : plans;
}
export type TexteStyle = "boite" | "classique" | "boite_blanche" | "contour";
export type RenderProps = { langue: string; date: string; heure: string; musique: string | null; /** Son d'origine d'une copie fidèle : gardé tel quel (pas de silence coupé), calé sur les plans. */ musique_brute?: boolean; /** Voix-off ElevenLabs, par-dessus la musique baissée. */ voix?: string | null; plans: Plan[]; /** Temps forts de la musique (s), calculés au rendu. */ beats?: number[]; /** Réglages du texte demandés par commande. */ texte?: Reglage };
/** Réglages modifiables à la main sur une créa (aperçu en direct dans le QG). */
export const POLICES = { classique: "Classique", moderne: "Moderne", fort: "Fort", machine: "Machine à écrire", editeur: "Éditeur", neon: "Néon" } as const;
export type Police = keyof typeof POLICES;
export type Reglage = { /** Police façon stories Instagram. */ police?: Police; /** Interligne (1 à 1,8). */ interligne?: number; /** Espacement des lettres, en part de la taille (-0,05 à 0,2). */ lettres?: number; taille?: number; position?: "haut" | "centre" | "bas"; style?: TexteStyle; /** Histoire : texte affiché d'un coup ou paragraphe par paragraphe. */ apparition?: "tout" | "progressif"; /** Histoire : part de la hauteur pour les images (0,2 à 0,6). */ image?: number; /** Couleur des mots surlignés. */ accent?: string; /** Histoire : secondes par image du défilé. */ rythme?: number; /** Réaction : voile noir sur la vidéo pour lire le texte (0 à 0,6). */ voile?: number; /** Couleur du texte et de son contour (style « contour » ou « classique »). */ couleur?: string; contour?: string; /** Défilé de photos : cadre des photos et couleur autour. */ photo?: PhotoCadre; fond_couleur?: string };
export type PhotoCadre = "plein" | "4:3" | "1:1" | "4:5" | "3:4";
export const PHOTO_CADRES: PhotoCadre[] = ["plein", "4:3", "1:1", "4:5", "3:4"];
export type Ratio = "9:16" | "1:1" | "4:5";
export const SIZES: Record<Ratio, { width: number; height: number }> = { "9:16": { width: 1080, height: 1920 }, "1:1": { width: 1080, height: 1080 }, "4:5": { width: 1080, height: 1350 } };
export const totalFrames = (p: RenderProps) => Math.max(1, Math.round(p.plans.reduce((s, x) => s + x.duree, 0) * FPS));

/** La recette stockée dans ads_formats.recette : les plans à remplir par le tirage. */
export type RecipePlan = { style: Style; fond: "tableau" | "oeuvre" | "capture" | "couleur" | "enregistrement" | "reaction"; duree: number; anim: Anim; textes?: Record<string, "accroche" | "mot" | "definition" | "cta" | "histoire" | "pseudo" | "texte2">; oeuvres?: number; look?: "nb" | "diapo" | "bandeau" | "pile" | "carte"; /** Liste : secondes par image du fond. */ rythme?: number; bulle?: boolean; position?: "haut" | "centre" | "bas"; optionnel?: boolean; /** Statique : tout est affiché dès la 1re image (conversation complète). */ statique?: boolean; /** Étiquette des vidéos de fond pour « reaction » (par défaut « reaction », ex. « doomscroll »). */ tag?: string };
export type Recipe = { duree_max?: number; son?: "musique" | null; plans: RecipePlan[]; /** false : pas de plan de fin ajouté. */ outro?: false; /** Réglage du texte par défaut des créas de ce format. */ texte?: Reglage };
