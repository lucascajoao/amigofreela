-- AmigoFreela v11 — cofre: criptografia de ponta a ponta.
-- Rodar depois da migracao-v10.sql (SQL Editor → New query → colar tudo → Run).
-- Pode rodar de novo sem estragar nada.
--
-- Os dados sensíveis passam a chegar aqui já cifrados pelo aparelho ("c1:…").
-- Este banco guarda só a chave de cada pessoa TRANCADA pela senha do cofre e pelo
-- código de recuperação: sem um dos dois, ninguém abre (nem quem administra).

create table if not exists public.cofres (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  salt_senha text not null check (length(salt_senha) <= 100),
  chave_senha text not null check (length(chave_senha) <= 200),
  salt_codigo text not null check (length(salt_codigo) <= 100),
  chave_codigo text not null check (length(chave_codigo) <= 200),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.cofres enable row level security;
revoke all on public.cofres from anon, authenticated;
grant select, insert on public.cofres to authenticated;
grant update (salt_senha, chave_senha, salt_codigo, chave_codigo, atualizado_em) on public.cofres to authenticated;
drop policy if exists "cofre: ler o próprio" on public.cofres;
create policy "cofre: ler o próprio" on public.cofres for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "cofre: criar o próprio" on public.cofres;
create policy "cofre: criar o próprio" on public.cofres for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "cofre: trocar o próprio" on public.cofres;
create policy "cofre: trocar o próprio" on public.cofres for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Texto cifrado é maior que o original: limites folgados para caber.
alter table public.clients drop constraint if exists clients_nome_check;
alter table public.clients add constraint clients_nome_check check (length(trim(nome)) between 1 and 1200);
alter table public.clients drop constraint if exists clients_obs_check;
alter table public.clients add constraint clients_obs_check check (length(obs) <= 6000);

alter table public.freelances drop constraint if exists freelances_projeto_check;
alter table public.freelances add constraint freelances_projeto_check check (length(trim(projeto)) between 1 and 2000);
alter table public.freelances drop constraint if exists freelances_obs_check;
alter table public.freelances add constraint freelances_obs_check check (length(obs) <= 30000);
alter table public.freelances add column if not exists valor_c text not null default '';
alter table public.freelances drop constraint if exists freelances_valor_c_check;
alter table public.freelances add constraint freelances_valor_c_check check (length(valor_c) <= 200);

alter table public.notas drop constraint if exists notas_numero_check;
alter table public.notas add constraint notas_numero_check check (length(numero) <= 400);
alter table public.notas drop constraint if exists notas_obs_check;
alter table public.notas add constraint notas_obs_check check (length(obs) <= 12000);

-- Quando a pessoa aceitou a política de privacidade (ao criar o cofre).
alter table public.profiles add column if not exists aceite_privacidade_em timestamptz;
grant update (aceite_privacidade_em) on public.profiles to authenticated;
