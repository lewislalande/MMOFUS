-- Table des comptes, à exécuter une fois dans Supabase.
create table public.mmofus_accounts (
  id uuid primary key,
  name text not null,
  name_key text not null unique,
  password_hash text not null,
  token_hash text unique,
  hero jsonb not null,
  x real not null,
  y real not null,
  auto_join boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Aucune règle d'accès : seule la clé secrète du serveur peut lire ou écrire.
alter table public.mmofus_accounts enable row level security;
revoke all on public.mmofus_accounts from anon, authenticated;
grant select, insert, update on public.mmofus_accounts to service_role;
