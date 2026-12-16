-- Idées et briefs de pubs, par app ; et la façon dont chaque créa du générateur a été créée.
alter table public.gen_creas add column if not exists origine text
  check (origine in ('nouveau', 'format', 'exemple', 'fidele', 'iterer', 'traduire', 'idee'));

create table if not exists public.ads_idees (
  id uuid primary key default gen_random_uuid(),
  app_slug text not null,
  titre text not null default '',
  texte text not null default '',
  type text,
  statut text not null default 'idee' check (statut in ('idee', 'brief', 'lancee', 'abandonnee')),
  sort_order integer not null default 0,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ads_idees_app on public.ads_idees (app_slug, statut);

alter table public.ads_idees enable row level security;
revoke all on public.ads_idees from anon;
grant select, insert, update, delete on public.ads_idees to authenticated;
create policy "membres : tout" on public.ads_idees for all to authenticated
  using ((select private.is_member())) with check ((select private.is_member()));
alter publication supabase_realtime add table public.ads_idees;
