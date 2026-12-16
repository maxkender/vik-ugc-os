-- Historique des synchros (Meta pour l'instant) et revenus RevenueCat par jour, utilisés par les écrans Pubs.
-- Repris du QG à l'identique.

create table public.sync_runs (
  id uuid default gen_random_uuid() not null,
  source text not null,
  started_at timestamp with time zone default now() not null,
  finished_at timestamp with time zone,
  ok boolean,
  rows integer default 0 not null,
  error text,
  trigger text default 'manuel'::text not null,
  constraint sync_runs_pkey primary key (id),
  constraint sync_runs_source_check check ((source = any (array['revenuecat'::text, 'meta'::text])))
);
create index sync_runs_source_idx on public.sync_runs using btree (source, started_at desc);

create table public.rc_daily (
  date date not null,
  app text not null,
  revenue numeric(14,2),
  new_subs integer,
  trials integer,
  trial_conversions integer,
  refunds numeric(14,2),
  refund_count integer,
  actives integer,
  mrr numeric(14,2),
  updated_at timestamp with time zone default now() not null,
  new_customers integer,
  proceeds numeric(14,2),
  constraint rc_daily_pkey primary key (date, app)
);

do $$
declare t text;
begin
  foreach t in array array['sync_runs', 'rc_daily'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format(
      'create policy "membres : tout" on public.%I for all to authenticated using ((select private.is_member())) with check ((select private.is_member()))',
      t);
  end loop;
end $$;

alter publication supabase_realtime add table public.sync_runs, public.rc_daily;
