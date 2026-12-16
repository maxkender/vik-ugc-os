import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { HISTORY_START, daysAgo, getJson, isoDay, upsertChunks } from "@/lib/sync/admin";

/**
 * RevenueCat → rc_daily (les apps sans clé REVENUECAT_KEY_<APP> sont ignorées). LECTURE SEULE (GET sur l'API v2 Charts).
 * Une clé secrète en lecture par projet : REVENUECAT_KEY_<APP> (ex. REVENUECAT_KEY_SOPHIA).
 */
type Chart = {
  values: { cohort: number; measure: number; segment?: number; value: number }[];
  measures?: { display_name: string }[] | null;
  segments?: { display_name: string; is_total?: boolean; is_other?: boolean }[] | null;
};
type App = { key: string; rc_project_id: string | null };

// Nettoyée : une valeur collée dans Vercel a parfois un espace ou un retour à la ligne en trop.
export const rcKey = (app: string) => (process.env[`REVENUECAT_KEY_${app.toUpperCase()}`] ?? "").trim() || undefined;

/** Forme d'une clé, sans jamais la montrer : pour comprendre un refus de RevenueCat. */
export function rcHint(app: string) {
  const raw = process.env[`REVENUECAT_KEY_${app.toUpperCase()}`] ?? "";
  const k = raw.trim();
  const prefix = k.match(/^[a-z]+_/i)?.[0] ?? "(aucun)";
  return {
    longueur: k.length,
    // Le préfixe dit le type de clé : « sk_ » = clé secrète (la bonne), « appl_ » / « goog_ » = clé publique de l'app (la mauvaise).
    prefixe: ["sk_", "appl_", "goog_", "amzn_", "strp_", "rcb_", "atk_"].includes(prefix) ? prefix : k ? "(autre)" : "(vide)",
    espaces_en_trop: raw !== k,
    contient_des_espaces: /\s/.test(k),
  };
}

// Graphique → (mesure RevenueCat → colonne de rc_daily)
const DAILY: { chart: string; map: Record<string, string> }[] = [
  { chart: "revenue", map: { Revenue: "revenue" } },
  { chart: "actives_new", map: { "Total Paid Subscriptions": "new_subs", "Trial Conversions": "trial_conversions" } },
  { chart: "trials_new", map: { "New Trials": "trials" } },
  { chart: "refunds", map: { "Refunded Revenue": "refunds", "Refunded Transactions": "refund_count" } },
  { chart: "actives", map: { Actives: "actives" } },
  { chart: "mrr", map: { MRR: "mrr" } },
  { chart: "customers_new", map: { "New Customers": "new_customers" } },
];
const INTEGER = new Set(["new_customers", "new_subs", "trial_conversions", "trials", "refund_count", "actives"]);

async function chart(app: App, key: string, name: string, params: Record<string, string>): Promise<Chart> {
  const qs = new URLSearchParams({ currency: "EUR", ...params });
  return getJson<Chart>(`https://api.revenuecat.com/v2/projects/${app.rc_project_id}/charts/${name}?${qs}`, { Authorization: `Bearer ${key}` }, `RevenueCat ${app.key}/${name}`);
}

// Nom anglais du pays → code ISO (RevenueCat renvoie « Germany », « Türkiye »…).
const EN = new Intl.DisplayNames(["en"], { type: "region" });
const flat = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, "and").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
// Quelques noms que RevenueCat écrit autrement que la norme.
const BY_NAME = new Map<string, string>([
  ["turkey", "TR"], ["turkiye", "TR"], ["czech republic", "CZ"], ["usa", "US"], ["uk", "GB"], ["south korea", "KR"], ["russian federation", "RU"],
  ["kosovo", "XK"], ["macao", "MO"], ["hong kong", "HK"], ["myanmar", "MM"], ["saint pierre and miquelon", "PM"], ["palestine state of", "PS"], ["congo", "CG"], ["congo the democratic republic of the", "CD"],
  ["brunei darussalam", "BN"], ["cabo verde", "CV"], ["virgin islands british", "VG"], ["virgin islands u s", "VI"],
  ["saint martin french part", "MF"], ["bonaire sint eustatius and saba", "BQ"], ["korea republic of", "KR"], ["viet nam", "VN"],
  ["iran islamic republic of", "IR"], ["moldova republic of", "MD"], ["tanzania united republic of", "TZ"], ["taiwan province of china", "TW"],
  ["bolivia plurinational state of", "BO"], ["venezuela bolivarian republic of", "VE"], ["lao people s democratic republic", "LA"], ["syrian arab republic", "SY"],
]);
// Tous les codes à deux lettres que le navigateur ou le serveur sait nommer.
for (let a = 65; a <= 90; a++) {
  for (let b = 65; b <= 90; b++) {
    const code = String.fromCharCode(a, b);
    try {
      // On écarte les anciens codes (DD, BU, YU…) : la norme les ramène à un code actuel différent.
      if (new Intl.Locale(`und-${code}`).region !== code) continue;
      const n = EN.of(code);
      if (n && n !== code && !BY_NAME.has(flat(n))) BY_NAME.set(flat(n), code);
    } catch {}
  }
}
export const countryCode = (name: string) => (/^[A-Z]{2}$/.test(name) ? name : (BY_NAME.get(flat(name)) ?? name));

/** Mesure → valeur, par date (et par segment si le graphique est segmenté). */
export function readChart(data: Chart): { date: string; measure: string; segment: string | null; isTotal: boolean; value: number }[] {
  return data.values.map((v) => {
    const seg = v.segment !== undefined ? data.segments?.[v.segment] : undefined;
    return {
      date: isoDay(new Date(v.cohort * 1000)),
      measure: data.measures?.[v.measure]?.display_name ?? String(v.measure),
      segment: seg ? (seg.is_other ? "Autres" : seg.display_name) : null,
      isTotal: Boolean(seg?.is_total),
      value: v.value,
    };
  });
}

/** Début du suivi propre à une app, quand il diffère du début général. */
const APP_START: Record<string, string> = { nutria: "2026-12-01" };

export async function syncRevenueCat(db: SupabaseClient): Promise<number> {
  const { data: apps, error } = await db.from("apps").select("key:slug, rc_project_id:revenuecat_project_id").eq("active", true);
  if (error) throw new Error(error.message);
  const ready = (apps ?? []).filter((a) => a.rc_project_id && rcKey(a.key));
  if (!ready.length) throw new Error("Aucune clé RevenueCat (REVENUECAT_KEY_<APP>)");

  const today = isoDay(new Date());
  // Les apps en parallèle (une clé par projet), les graphiques d'une app à la suite.
  const settled = await Promise.allSettled(
    ready.map(async (app) => {
      const key = rcKey(app.key)!;
      const { count } = await db.from("rc_daily").select("date", { count: "exact", head: true }).eq("app", app.key);
      // Première fois : tout depuis le 1er septembre. Ensuite : les 10 derniers jours.
      // (Et une fois tout l'historique pour une colonne ajoutée après coup : les nouveaux clients.)
      const { count: withCustomers } = await db.from("rc_daily").select("date", { count: "exact", head: true }).eq("app", app.key).not("new_customers", "is", null);
      const { count: withProceeds } = await db.from("rc_daily").select("date", { count: "exact", head: true }).eq("app", app.key).not("proceeds", "is", null);
      // Calyra (fiche « nutria ») n'est suivie qu'à partir de décembre 2026 : avant, ce n'était pas une app du studio.
      const since = APP_START[app.key] ?? HISTORY_START;
      const start = count && withCustomers && withProceeds ? (daysAgo(10) > since ? daysAgo(10) : since) : since;
      // Les « Proceeds » : le même graphique de revenus, réglé sur ce que les stores reversent.
      // (L'API accepte le réglage sous l'une de ces deux formes selon la version : on essaie les deux.)
      const proceeds = async (params: Record<string, string>) => {
        for (const extra of [{ selectors: JSON.stringify({ revenue_type: "proceeds" }) }, { revenue_type: "proceeds" }] as Record<string, string>[]) {
          const rows = readChart(await chart(app, key, "revenue", { ...params, ...extra }).catch(() => ({ values: [] }))).filter((r) => r.measure === "Proceeds");
          if (rows.length) return rows;
        }
        return [];
      };

      const daily = new Map<string, Record<string, unknown>>();
      for (const { chart: name, map } of DAILY) {
        const rows = readChart(await chart(app, key, name, { start_date: start, end_date: today, resolution: "0" }));
        rows.filter((r) => r.segment === null && map[r.measure]).forEach((r) => {
          const row: Record<string, unknown> = daily.get(r.date) ?? { date: r.date, app: app.key };
          const col = map[r.measure];
          row[col] = INTEGER.has(col) ? Math.round(r.value) : r.value;
          daily.set(r.date, row);
        });
      }
      (await proceeds({ start_date: start, end_date: today, resolution: "0" })).filter((r) => r.segment === null).forEach((r) => {
        const row: Record<string, unknown> = daily.get(r.date) ?? { date: r.date, app: app.key };
        row.proceeds = Math.round(r.value * 100) / 100;
        daily.set(r.date, row);
      });
      const dailyRows = [...daily.values()].map((r) => ({ ...r, updated_at: new Date().toISOString() }));
      await upsertChunks(db, "rc_daily", dailyRows, "date,app");

      return dailyRows.length;
    }),
  );
  // Une app en échec (clé refusée…) ne fait pas perdre les autres.
  const rows = settled.reduce((a, r) => a + (r.status === "fulfilled" ? r.value : 0), 0);
  const problems = [
    ...settled.flatMap((r, i) => (r.status === "rejected" ? [`${ready[i].key} : ${(r.reason as Error).message.replace(/\s+/g, " ").slice(0, 160)}`] : [])),
  ];
  if (problems.length) throw new PartialSync(rows, problems.join(" · "));
  return rows;
}

/** Une partie a été synchronisée, mais il manque quelque chose : on le dit sans perdre le reste. */
export class PartialSync extends Error {
  constructor(readonly rows: number, message: string) {
    super(message);
  }
}
