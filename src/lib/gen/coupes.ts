/** Les coupes mesurées d'une pub (renderer/coupes.ts) : chaque plan, avec une ou plusieurs petites images (JPEG en base64). */
export type Coupes = { duree: number; plans: { debut: number; duree: number; images: { t: number; jpg: string }[]; /** Un flash à la coupe, mesuré. */ flash?: boolean }[] };

/** Où les coupes d'une pub de la veille sont gardées (stockage « creas »). */
export const cheminCoupes = (veille: string) => `veille/${veille}.coupes.json`;

/** Ce que renvoie le serveur de montage, vérifié avant d'être gardé. */
export function lireCoupes(brut: unknown): Coupes | null {
  const c = brut as Coupes | null;
  if (!c || typeof c.duree !== "number" || !(c.duree > 0) || !Array.isArray(c.plans) || !c.plans.length || c.plans.length > 60) return null;
  const plans = c.plans.map((p) => ({
    debut: Number(p.debut), duree: Number(p.duree), ...(p.flash === true ? { flash: true } : {}),
    images: (Array.isArray(p.images) ? p.images : []).filter((i) => typeof i?.jpg === "string" && /^[A-Za-z0-9+/=]+$/.test(i.jpg)).map((i) => ({ t: Number(i.t) || 0, jpg: i.jpg })),
  }));
  return plans.every((p) => Number.isFinite(p.debut) && p.duree > 0 && p.images.length) ? { duree: c.duree, plans } : null;
}
