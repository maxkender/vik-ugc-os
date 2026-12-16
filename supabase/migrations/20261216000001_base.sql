-- Ads OS Vik Studios — base : les 2 membres, la liste blanche, la connexion par mot de passe.
-- Repris du QG (migrations 0001 profils, 0004 liste blanche, 0005 mot de passe, 0015 avatar).
-- Règles : RLS partout, seuls Max et Adrien (table profiles) lisent et écrivent. Aucun secret en base.

create schema if not exists private;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  short text not null unique check (short in ('max', 'adrien')),
  color text not null,
  created_at timestamptz not null default now()
);
comment on table public.profiles is 'Max et Adrien. Créés côté serveur uniquement (liste blanche ALLOWED_EMAILS).';

-- Vrai si la personne connectée est un des 2 membres.
create function private.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p where p.id = (select auth.uid())
  );
$$;

revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
revoke all on function private.is_member() from public, anon;
grant execute on function private.is_member() to authenticated;

create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

alter table public.profiles add column avatar text
  check (avatar is null or (avatar ~ '^data:image/(jpeg|png|webp);base64,' and length(avatar) < 80000));

alter table public.profiles enable row level security;
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
grant select on public.profiles to authenticated;
grant update (avatar) on public.profiles to authenticated;
create policy "membres : lire les profils" on public.profiles
  for select to authenticated using ((select private.is_member()));
create policy "membres : changer sa photo" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
alter publication supabase_realtime add table public.profiles;

-- Liste blanche au niveau de la base : seuls ces emails peuvent avoir un compte.
-- Remplie depuis la variable ALLOWED_EMAILS par `pnpm membres`. Aucun accès depuis l'app.
create table public.allowed_emails (
  email text primary key check (email = lower(email)),
  short text not null unique check (short in ('max', 'adrien')),
  name text not null,
  color text not null
);
alter table public.allowed_emails enable row level security;
revoke all on public.allowed_emails from anon, authenticated;
comment on table public.allowed_emails is 'Liste blanche des 2 membres. Lisible et modifiable côté serveur uniquement (aucune policy).';

-- Refuse toute création de compte (ou changement d'email) hors liste blanche.
create function private.guard_member_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null or not exists (
    select 1 from public.allowed_emails a where a.email = lower(new.email)
  ) then
    raise exception 'Accès réservé à Max et Adrien';
  end if;
  return new;
end;
$$;

-- Crée le profil du membre à la création de son compte.
create function private.create_member_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, short, color)
  select new.id, a.name, a.short, a.color
  from public.allowed_emails a
  where a.email = lower(new.email)
  on conflict do nothing;
  return new;
end;
$$;

revoke all on function private.guard_member_email() from public, anon, authenticated;
revoke all on function private.create_member_profile() from public, anon, authenticated;

create trigger qg_guard_member_email
  before insert or update of email on auth.users
  for each row execute function private.guard_member_email();

create trigger qg_create_member_profile
  after insert on auth.users
  for each row execute function private.create_member_profile();

-- Connexion sans email : chaque membre a un compte pré-créé et choisit son mot de passe
-- à la première connexion. Le mot de passe est haché par Postgres (bcrypt), jamais stocké en clair.
alter table public.allowed_emails add column claimed_at timestamptz;
comment on column public.allowed_emails.claimed_at is 'Quand le membre a choisi son mot de passe (null = pas encore fait).';

-- Crée le compte (déjà confirmé, sans mot de passe) de chaque membre de la liste blanche.
-- Réservé au serveur : appelé par `pnpm membres`.
create function public.qg_ensure_accounts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  uid uuid;
  created integer := 0;
begin
  for a in select * from public.allowed_emails loop
    if not exists (select 1 from auth.users u where u.email = a.email) then
      uid := gen_random_uuid();
      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change
      ) values (
        '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
        a.email, '', now(),
        '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('name', a.name),
        now(), now(), '', '', '', ''
      );
      insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (
        uid::text, uid,
        jsonb_build_object('sub', uid::text, 'email', a.email, 'email_verified', true, 'phone_verified', false),
        'email', now(), now(), now()
      );
      created := created + 1;
    end if;
  end loop;
  return created;
end;
$$;
revoke all on function public.qg_ensure_accounts() from public, anon, authenticated;
grant execute on function public.qg_ensure_accounts() to service_role;

-- Où en est ce compte ? 'inconnu' | 'nouveau' (mot de passe à choisir) | 'pret'
create function public.qg_login_state(p_email text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select case when a.claimed_at is null then 'nouveau' else 'pret' end
     from public.allowed_emails a
     join auth.users u on u.email = a.email
     where a.email = lower(p_email)),
    'inconnu');
$$;

-- Première connexion : le membre choisit son mot de passe. Une seule fois par compte.
create function public.qg_claim(p_email text, p_password text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if length(p_password) < 10 then
    return 'court';
  end if;
  update public.allowed_emails
     set claimed_at = now()
   where email = lower(p_email) and claimed_at is null;
  if not found then
    return case when exists (select 1 from public.allowed_emails where email = lower(p_email))
                then 'deja' else 'inconnu' end;
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)),
         updated_at = now()
   where email = lower(p_email);
  if not found then
    raise exception 'Compte introuvable';
  end if;
  return 'ok';
end;
$$;

-- Appelées par le serveur de l’OS (clé publique). Les identifiants ne sont connus que du serveur.
revoke all on function public.qg_login_state(text) from public;
revoke all on function public.qg_claim(text, text) from public;
grant execute on function public.qg_login_state(text) to anon, authenticated, service_role;
grant execute on function public.qg_claim(text, text) to anon, authenticated, service_role;
