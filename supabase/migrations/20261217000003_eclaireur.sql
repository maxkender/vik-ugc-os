-- Éclaireur de formats : pubs qui marchent (Facebook, TikTok, via Apify), analysées par Gemini, lancé à la demande.
create table if not exists public.ads_eclaireur (
  id text primary key,
  source text not null,
  annonceur text,
  texte text,
  lien text,
  media text,
  media_url text,
  cover_url text,
  fichier text,
  signaux jsonb not null default '{}'::jsonb,
  score numeric not null default 0,
  recherche text,
  statut text not null default 'a_analyser',
  fiche jsonb,
  format_id text,
  erreur text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ads_eclaireur_statut on public.ads_eclaireur (statut, score desc);

alter table public.ads_eclaireur enable row level security;
revoke all on public.ads_eclaireur from anon;
grant select, insert, update, delete on public.ads_eclaireur to authenticated;
create policy "membres : tout" on public.ads_eclaireur for all to authenticated
  using ((select private.is_member())) with check ((select private.is_member()));
alter publication supabase_realtime add table public.ads_eclaireur;
