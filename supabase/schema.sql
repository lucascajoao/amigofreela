-- AmigoFreela — estrutura do banco (rodar UMA vez num projeto Supabase novo:
-- SQL Editor → New query → colar tudo → Run).

-- ── Perfis ────────────────────────────────────────────────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null default '',
  whatsapp text not null default '',
  plano text not null default 'trial'
    check (plano in ('trial', 'ativo', 'cancelado', 'vencido')),
  trial_ends_at timestamptz not null default (now() + interval '15 days'),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "perfil: ler o próprio" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

create policy "perfil: editar o próprio" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- O usuário só pode alterar nome e WhatsApp. Plano e fim do trial
-- são alterados apenas pelo servidor (webhook de pagamento, fase 3).
revoke update on public.profiles from authenticated;
grant update (nome, whatsapp) on public.profiles to authenticated;

-- Cria o perfil automaticamente no cadastro.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, nome)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ── Clientes (cada usuário cadastra os seus) ─────────────────────────────────
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  cor text not null default '#E8A44A',
  created_at timestamptz not null default now(),
  unique (user_id, nome)
);

create index clients_user_id_idx on public.clients (user_id);
alter table public.clients enable row level security;

create policy "clientes: só os próprios" on public.clients
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ── Projetos freelance ───────────────────────────────────────────────────────
create table public.freelances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid references public.clients (id) on delete set null,
  projeto text not null check (length(trim(projeto)) > 0),
  inicio date,
  prazo date,
  prazo_ajuste date,
  valor numeric(10, 2) not null default 0 check (valor >= 0),
  status text not null default 'Em processo'
    check (status in ('Em processo', 'Validação', 'Ajustes', 'Finalizado')),
  pago boolean not null default false,
  pago_em date,                                   -- dia em que o pagamento caiu
  status_desde date not null default current_date, -- desde quando está no status atual
  nf text not null default '',
  obs text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index freelances_user_id_idx on public.freelances (user_id);
create index freelances_client_id_idx on public.freelances (client_id);
alter table public.freelances enable row level security;

create policy "projetos: ler os próprios" on public.freelances
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "projetos: apagar os próprios" on public.freelances
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Ao criar ou editar, o cliente vinculado também precisa ser do mesmo usuário.
create policy "projetos: criar os próprios" on public.freelances
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (client_id is null or exists (
      select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid())
    ))
  );

create policy "projetos: editar os próprios" on public.freelances
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (client_id is null or exists (
      select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid())
    ))
  );

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger freelances_updated_at
  before update on public.freelances
  for each row execute procedure public.touch_updated_at();
