-- Réglages simples de l'OS (clé → valeur), par ex. le dernier signe de vie du monteur Claude Code sur Railway.
create table if not exists public.ads_reglages (
  cle text primary key,
  valeur jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.ads_reglages enable row level security;
revoke all on public.ads_reglages from anon;
grant select, insert, update, delete on public.ads_reglages to authenticated;
create policy "membres : tout" on public.ads_reglages for all to authenticated
  using ((select private.is_member())) with check ((select private.is_member()));
