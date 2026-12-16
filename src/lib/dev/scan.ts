import "server-only";

/**
 * Repris du QG (lib/dev/scan.ts), réduit à ce qu'utilise le générateur de pubs : lire le dépôt GitHub d'une app
 * (GITHUB_TOKEN, lecture seule) et le type de l'analyse rangée dans dev_app_settings.scan.
 */
export type Check = { ok: boolean | null; detail: string };
export type AscLocale = { locale: string; nom: string | null; sous_titre: string | null; description: number; mots_cles: number; promo: number; captures: number; support_url: string | null };
export type Scan = {
  checks: Record<string, Check>;
  code?: { repo: string; fichiers: number; erreur?: string };
  asc?: { app_id: string; version: string | null; etat: string | null; versions: { version: string; etat: string; date: string }[]; locales: AscLocale[]; privacy_url: string | null; erreur?: string };
};


export async function gh<T>(path: string, raw = false): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, { cache: "no-store", headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: raw ? "application/vnd.github.raw" : "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" } });
  const repo = /^\/repos\/([^/]+\/[^/]+)/.exec(path)?.[1];
  if (repo && res.status === 404) throw new Error(`L'OS n'a pas accès au dépôt ${repo} : il est privé et le compte GitHub de l'OS n'y est pas invité, ou il a été renommé. Ajoute-le comme collaborateur sur GitHub, ou change le dépôt dans Réglages.`);
  if (!res.ok) throw new Error(`GitHub : réponse ${res.status} (${(await res.text()).slice(0, 120)})`);
  return (raw ? await res.text() : await res.json()) as T;
}
export const repoOf = (v: string | null | undefined) => (v ? /github\.com[/:]([^/]+\/[^/.#?]+)/.exec(v)?.[1] ?? (/^[\w.-]+\/[\w.-]+$/.test(v) ? v : null) : null);
