-- AmigoFreela — estrutura do banco (rodar UMA vez num projeto Supabase novo:
-- SQL Editor → New query → colar tudo → Run).
-- Depois, rode também migracao-v7.sql (profissão, foto e notas fiscais)
-- e migracao-v8.sql (beta fechado, feedbacks, pesquisas e erros).

-- ── Perfis ────────────────────────────────────────────────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null default '' check (length(nome) <= 120),
  -- só dígitos: DDD + número, com ou sem 55 na frente (ou vazio)
  whatsapp text not null default ''
    check (whatsapp = '' or whatsapp ~ '^(55)?[1-9][0-9]9?[0-9]{8}$'),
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

-- Cria o perfil automaticamente no cadastro. O nome fica vazio de propósito:
-- assim todo mundo (inclusive quem entra pelo Google) passa pelos primeiros passos.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id)
  values (new.id)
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
  nome text not null check (length(trim(nome)) between 1 and 120),
  cor text not null default '#F5A03A' check (cor ~ '^#[0-9A-Fa-f]{6}$'),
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
  projeto text not null check (length(trim(projeto)) between 1 and 300),
  inicio date,
  prazo date,
  prazo_ajuste date,
  valor numeric(12, 2) not null default 0 check (valor >= 0 and valor <= 10000000),
  status text not null default 'Em processo'
    check (status in ('Orçamento', 'Marcado', 'Em processo', 'Validação', 'Ajustes', 'Finalizado')),
  pago boolean not null default false,
  pago_em date,                                   -- dia em que o pagamento caiu
  status_desde date not null default current_date, -- desde quando está no status atual
  nf text not null default ''
    check (nf in ('', 'A emitir', 'Emitida', 'Não se aplica')),
  obs text not null default '' check (length(obs) <= 5000),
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

-- ── Proteções extras ─────────────────────────────────────────────────────────

-- Visitante sem login (chave "anon") não toca em nenhuma tabela.
revoke all on public.profiles, public.clients, public.freelances from anon;

-- Teto por conta, contra robôs que tentem encher o banco.
-- (Folgado para uso real: 500 clientes e 10 mil projetos.)
create or replace function public.limite_por_conta()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  total int;
  teto int := case tg_table_name when 'clients' then 500 else 10000 end;
begin
  execute format('select count(*) from public.%I where user_id = $1', tg_table_name)
    into total using new.user_id;
  if total >= teto then
    raise exception 'Limite de % registros por conta atingido.', teto;
  end if;
  return new;
end;
$$;

create trigger clients_limite before insert on public.clients
  for each row execute procedure public.limite_por_conta();
create trigger freelances_limite before insert on public.freelances
  for each row execute procedure public.limite_por_conta();

-- Excluir a própria conta (LGPD). Apaga o login; perfil, clientes e
-- projetos vão junto (on delete cascade). Só funciona para quem está logado
-- e só apaga a própria conta.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Não autenticado.';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
