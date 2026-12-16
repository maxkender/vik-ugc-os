-- Ads OS — schéma Pubs, repris de la base réelle du QG (jvptwclrlxiyzahmqbbx) le 16/12/2026.
-- Les migrations du QG ne décrivent pas tout (ex. gen_creas.rendu_job / rendu_claim) : ce fichier suit la base en ligne.
-- Règles : RLS partout, policy « membres : tout » (Max et Adrien), temps réel comme dans le QG, bucket privé « creas ».

-- ----------------------------------------------------------------------- apps
create table public.apps (
  slug text not null,
  name text not null,
  revenuecat_project_id text,
  color text,
  sort_order double precision default 0 not null,
  active boolean default true not null,
  logo_url text,
  bundle_id text,
  os_application_id text,
  store_url text,
  repo_url text,
  notion_url text,
  slack_channel text,
  phase text default 'preparation'::text not null,
  launch_date date,
  pays_cibles text[] default '{}'::text[] not null,
  owner text default 'both'::text not null,
  created_at timestamp with time zone default now() not null,
  play_package text,
  asc_app_id text,
  constraint apps_pkey primary key (slug),
  constraint apps_key_check check ((slug ~ '^[a-z0-9_]+$'::text)),
  constraint apps_notion_url_check check (((notion_url is null) or (notion_url ~ '^https://'::text))),
  constraint apps_owner_check check ((owner = any (array['max'::text, 'adrien'::text, 'both'::text]))),
  constraint apps_phase_check check ((phase = any (array['preparation'::text, 'test'::text, 'validation'::text, 'croissance'::text]))),
  constraint apps_repo_url_check check (((repo_url is null) or (repo_url ~ '^https://'::text))),
  constraint apps_store_url_check check (((store_url is null) or (store_url ~ '^https://'::text)))
);

create table public.dev_app_settings (
  app_slug text not null,
  repo text,
  pitch text,
  locales text[] default '{}'::text[] not null,
  auto_fiche boolean default false not null,
  auto_rejets boolean default false not null,
  scan jsonb,
  scan_at timestamp with time zone,
  scan_error text,
  updated_at timestamp with time zone default now() not null,
  archived boolean default false not null,
  constraint dev_app_settings_pkey primary key (app_slug),
  constraint dev_app_settings_app_slug_fkey foreign key (app_slug) references public.apps(slug) on update cascade on delete cascade
);

-- ------------------------------------------------------------------ concurrents
create table public.competitors (
  id uuid default gen_random_uuid() not null,
  app_slug text,
  name text not null,
  store_id text,
  store_url text,
  icon_url text,
  store jsonb,
  marketing jsonb,
  sources jsonb default '[]'::jsonb not null,
  statut text default 'a_analyser'::text not null,
  erreur text,
  analysed_at timestamp with time zone,
  created_by text,
  created_at timestamp with time zone default now() not null,
  ads jsonb,
  ads_at timestamp with time zone,
  appllama jsonb,
  appllama_at timestamp with time zone,
  constraint competitors_app_slug_store_id_key unique (app_slug, store_id),
  constraint competitors_pkey primary key (id),
  constraint competitors_statut_check check ((statut = any (array['a_analyser'::text, 'analyse'::text, 'pret'::text, 'erreur'::text])))
);

create table public.ads_concurrents (
  id uuid default gen_random_uuid() not null,
  app_slug text not null,
  nom text not null,
  page_id text not null,
  created_by text,
  created_at timestamp with time zone default now() not null,
  logo text,
  likes integer,
  constraint ads_concurrents_app_slug_page_id_key unique (app_slug, page_id),
  constraint ads_concurrents_pkey primary key (id)
);

create table public.ads_veille (
  id text not null,
  page_id text,
  page_name text,
  texte text,
  titre text,
  debut date,
  fin date,
  jours integer,
  active boolean,
  plateformes text[],
  langues text[],
  portee bigint,
  variantes integer,
  fichier text,
  video_url text,
  statut text default 'a_recreer'::text not null,
  app_slug text,
  notes text,
  created_by text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  logo text,
  format_id text,
  media text,
  langue text,
  source text default 'recherche'::text not null,
  constraint ads_veille_pkey primary key (id),
  constraint ads_veille_statut_check check ((statut = any (array['nouveau'::text, 'a_recreer'::text, 'inspiration'::text, 'recree'::text])))
);

-- --------------------------------------------------------------- comptes Meta
create table public.ads_accounts (
  app_slug text not null,
  account_id text not null,
  devise text default 'EUR'::text not null,
  actif boolean default true not null,
  roas_cible numeric default 1.3 not null,
  updated_at timestamp with time zone default now() not null,
  acces_erreur text,
  constraint ads_accounts_pkey primary key (app_slug)
);

create table public.ads_ads (
  id text not null,
  app_slug text not null,
  account_id text not null,
  nom text not null,
  campagne_id text,
  campagne text,
  adset_id text,
  adset text,
  statut text,
  creative_id text,
  miniature text,
  titre text,
  texte text,
  updated_at timestamp with time zone default now() not null,
  constraint ads_ads_pkey primary key (id)
);

create table public.ads_daily (
  date date not null,
  ad_id text not null,
  app_slug text not null,
  spend numeric default 0 not null,
  impressions integer default 0 not null,
  clicks integer default 0 not null,
  installs integer default 0 not null,
  essais integer default 0 not null,
  achats integer default 0 not null,
  revenus numeric default 0 not null,
  updated_at timestamp with time zone default now() not null,
  constraint ads_daily_pkey primary key (date, ad_id)
);
create index ads_daily_app_date on public.ads_daily using btree (app_slug, date);

create table public.ads_setup (
  app_slug text not null,
  cle text not null,
  ok boolean default false not null,
  note text,
  updated_by text,
  updated_at timestamp with time zone default now() not null,
  constraint ads_setup_pkey primary key (app_slug, cle)
);

create table public.ads_plans (
  id text not null,
  app_slug text not null,
  nom text not null,
  objectif text default 'installs'::text not null,
  phase text default 'test'::text not null,
  pays text[] default '{}'::text[] not null,
  budget_jour numeric,
  formats text[] default '{}'::text[] not null,
  creas text[] default '{}'::text[] not null,
  etapes jsonb default '{}'::jsonb not null,
  notes text,
  statut text default 'brouillon'::text not null,
  created_by text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint ads_plans_pkey primary key (id),
  constraint ads_plans_phase_check check ((phase = any (array['test'::text, 'scale'::text]))),
  constraint ads_plans_statut_check check ((statut = any (array['brouillon'::text, 'prete'::text, 'lancee'::text, 'terminee'::text])))
);

create table public.ads_tests (
  id uuid default gen_random_uuid() not null,
  app_slug text not null,
  date date default current_date not null,
  hypothese text not null,
  resultat text,
  decision text,
  created_by text,
  created_at timestamp with time zone default now() not null,
  constraint ads_tests_pkey primary key (id),
  constraint ads_tests_decision_check check ((decision = any (array['garder'::text, 'couper'::text, 'doubler'::text])))
);

-- --------------------------------------------------------- créas, assets, formats
create table public.ads_creas (
  id uuid default gen_random_uuid() not null,
  app_slug text not null,
  titre text not null,
  fichier text,
  type text default 'image'::text not null,
  accroche text,
  angle text,
  format text,
  statut text default 'idee'::text not null,
  ad_id text,
  notes text,
  sort_order double precision default 0 not null,
  created_by text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  langue text,
  parent_id uuid,
  style text,
  constraint ads_creas_pkey primary key (id),
  constraint ads_creas_parent_id_fkey foreign key (parent_id) references public.ads_creas(id) on delete set null,
  constraint ads_creas_statut_check check ((statut = any (array['idee'::text, 'prete'::text, 'en_ligne'::text, 'coupee'::text]))),
  constraint ads_creas_type_check check ((type = any (array['image'::text, 'video'::text])))
);
create index ads_creas_parent_idx on public.ads_creas (parent_id);

create table public.ads_assets (
  id uuid default gen_random_uuid() not null,
  app_slug text,
  type text not null,
  nom text not null,
  fichier text not null,
  taille bigint,
  tags text[] default '{}'::text[] not null,
  created_by text,
  created_at timestamp with time zone default now() not null,
  formats text[] default '{}'::text[] not null,
  source text,
  licence text,
  meta jsonb,
  constraint ads_assets_pkey primary key (id),
  constraint ads_assets_type_check check ((type = any (array['image'::text, 'video'::text, 'son'::text])))
);
create unique index ads_assets_source_uniq on public.ads_assets using btree (source) where (source is not null);

create table public.ads_image_cats (
  id text not null,
  nom text not null,
  usage text default 'les-deux'::text not null,
  sort_order integer default 0 not null,
  created_by text,
  created_at timestamp with time zone default now() not null,
  description text,
  recherches text[] default '{}'::text[] not null,
  constraint ads_image_cats_pkey primary key (id),
  constraint ads_image_cats_usage_check check ((usage = any (array['ads'::text, 'montage'::text, 'les-deux'::text])))
);

create table public.ads_formats (
  id text not null,
  type text not null,
  nom text not null,
  description text,
  exemples text[] default '{}'::text[] not null,
  sort_order integer default 0 not null,
  created_by text,
  created_at timestamp with time zone default now() not null,
  recette jsonb,
  constraint ads_formats_pkey primary key (id),
  constraint ads_formats_type_check check ((type = any (array['statique'::text, 'video'::text])))
);

-- ---------------------------------------------------------- générateur et rendus
create table public.gen_hooks (
  id text not null,
  app_slug text not null,
  langue text not null,
  code text not null,
  texte text not null,
  actif boolean default true not null,
  created_by text,
  created_at timestamp with time zone default now() not null,
  constraint gen_hooks_app_slug_code_key unique (app_slug, code),
  constraint gen_hooks_pkey primary key (id)
);

create table public.gen_creas (
  id text not null,
  app_slug text not null,
  format_id text not null,
  nom text not null,
  langue text not null,
  hook_id text,
  hook_texte text,
  mot text,
  mot_def text,
  tableaux text[] default '{}'::text[] not null,
  musique text,
  props jsonb default '{}'::jsonb not null,
  statut text default 'en_attente'::text not null,
  fichier text,
  apercu text,
  asset_id text,
  erreur text,
  lot text,
  created_by text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  rendu_job uuid,
  rendu_claim timestamp with time zone,
  constraint gen_creas_pkey primary key (id),
  constraint gen_creas_statut_check check ((statut = any (array['en_attente'::text, 'rendu'::text, 'gardee'::text, 'jetee'::text, 'erreur'::text])))
);
create unique index gen_creas_nom_uniq on public.gen_creas using btree (nom);
create unique index gen_creas_mot_uniq on public.gen_creas using btree (app_slug, langue, mot) where ((mot is not null) and (statut <> 'jetee'::text));

-- Travaux longs (rendus, enregistrements) : jeton à usage unique haché, jamais en clair.
create table public.ads_jobs (
  id uuid default gen_random_uuid() not null,
  kind text not null,
  app_slug text,
  langues text[] default '{}'::text[] not null,
  statut text default 'lance'::text not null,
  token_hash text not null,
  expires_at timestamp with time zone default (now() + '03:00:00'::interval) not null,
  resultat jsonb,
  erreur text,
  created_by text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint ads_jobs_pkey primary key (id),
  constraint ads_jobs_statut_check check ((statut = any (array['file'::text, 'lance'::text, 'en_cours'::text, 'fini'::text, 'erreur'::text])))
);

-- Opérations vidéo (Veo) en cours.
create table public.ads_video_ops (
  name text not null,
  categorie text not null,
  prompt text default ''::text not null,
  app_slug text,
  created_by text,
  created_at timestamp with time zone default now() not null,
  constraint ads_video_ops_pkey primary key (name)
);

-- ------------------------------------------------------------------------ RLS
do $$
declare t text;
begin
  foreach t in array array[
    'apps', 'dev_app_settings', 'competitors', 'ads_concurrents', 'ads_veille',
    'ads_accounts', 'ads_ads', 'ads_daily', 'ads_setup', 'ads_plans', 'ads_tests',
    'ads_creas', 'ads_assets', 'ads_image_cats', 'ads_formats',
    'gen_hooks', 'gen_creas', 'ads_jobs', 'ads_video_ops'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format(
      'create policy "membres : tout" on public.%I for all to authenticated using ((select private.is_member())) with check ((select private.is_member()))',
      t);
  end loop;
end $$;

-- ------------------------------------------------------------------ Realtime
-- Comme dans le QG (ads_video_ops n'y est pas).
alter publication supabase_realtime add table
  public.apps, public.dev_app_settings, public.competitors, public.ads_concurrents, public.ads_veille,
  public.ads_accounts, public.ads_ads, public.ads_daily, public.ads_setup, public.ads_plans, public.ads_tests,
  public.ads_creas, public.ads_assets, public.ads_image_cats, public.ads_formats,
  public.gen_hooks, public.gen_creas, public.ads_jobs;

-- ------------------------------------------------------------------- Stockage
-- Bucket privé de toutes les créas (gen/, assets/, veille/, formats/, <app>/), sans limite de taille propre.
insert into storage.buckets (id, name, public) values ('creas', 'creas', false)
  on conflict (id) do nothing;

create policy "os creas : lire" on storage.objects for select to authenticated
  using ((bucket_id = 'creas') and (select private.is_member()));
create policy "os creas : ajouter" on storage.objects for insert to authenticated
  with check ((bucket_id = 'creas') and (select private.is_member()));
-- Remplacer un fichier (envoi par morceaux avec x-upsert).
create policy "os creas : remplacer" on storage.objects for update to authenticated
  using ((bucket_id = 'creas') and (select private.is_member()))
  with check ((bucket_id = 'creas') and (select private.is_member()));
create policy "os creas : supprimer" on storage.objects for delete to authenticated
  using ((bucket_id = 'creas') and (select private.is_member()));
