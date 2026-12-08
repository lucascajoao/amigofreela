-- AmigoFreela v8 — beta fechado, feedbacks, pesquisas e erros.
-- Rodar depois da migracao-v7.sql (SQL Editor → New query → colar tudo → Run).
-- Pode rodar de novo sem estragar nada.
--
-- Depois de rodar, para virar administrador (ver o painel do beta), rode uma vez:
--   insert into public.admins (user_id) select id from auth.users where email = 'SEU_EMAIL';
--
-- Para abrir o cadastro para todo mundo no fim do beta:
--   update public.ajustes set valor = 'nao' where chave = 'beta_fechado';

-- ── Administradores ──────────────────────────────────────────────────────────
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;
drop policy if exists "admins: ver a si mesmo" on public.admins;
create policy "admins: ver a si mesmo" on public.admins
  for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ── Ajustes gerais (só o servidor lê) ────────────────────────────────────────
create table if not exists public.ajustes (
  chave text primary key,
  valor text not null
);
alter table public.ajustes enable row level security;
revoke all on public.ajustes from anon, authenticated;
insert into public.ajustes (chave, valor) values ('beta_fechado', 'sim') on conflict (chave) do nothing;

-- ── Plano "beta" ─────────────────────────────────────────────────────────────
alter table public.profiles drop constraint if exists profiles_plano_check;
alter table public.profiles add constraint profiles_plano_check
  check (plano in ('trial', 'beta', 'ativo', 'cancelado', 'vencido'));
-- Quem já tem conta hoje está no beta.
update public.profiles set plano = 'beta' where plano = 'trial';

-- ── Lista de espera do beta (formulário do site) ─────────────────────────────
create table if not exists public.beta_pedidos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 120),
  email text not null check (length(email) <= 200 and email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  whatsapp text not null default '' check (whatsapp = '' or whatsapp ~ '^(55)?[1-9][0-9]9?[0-9]{8}$'),
  profissao text not null check (profissao in ('freela', 'servicos', 'psicologia', 'aulas', 'outra')),
  profissao_detalhe text not null default '' check (length(profissao_detalhe) <= 120),
  como_organiza text not null default '' check (length(como_organiza) <= 300),
  maior_dor text not null default '' check (length(maior_dor) <= 1500),
  origem text not null default '' check (length(origem) <= 200),
  aceite boolean not null check (aceite),
  status text not null default 'pendente' check (status in ('pendente', 'aprovado', 'recusado')),
  created_at timestamptz not null default now(),
  decidido_em timestamptz
);
create unique index if not exists beta_pedidos_email_idx on public.beta_pedidos (lower(email));
alter table public.beta_pedidos enable row level security;

-- O visitante só consegue ENVIAR o formulário (sempre como "pendente"); não lê nada.
revoke all on public.beta_pedidos from anon, authenticated;
grant insert (nome, email, whatsapp, profissao, profissao_detalhe, como_organiza, maior_dor, origem, aceite)
  on public.beta_pedidos to anon, authenticated;
grant select, update (status, decidido_em) on public.beta_pedidos to authenticated;

drop policy if exists "beta: enviar pedido" on public.beta_pedidos;
create policy "beta: enviar pedido" on public.beta_pedidos
  for insert to anon, authenticated with check (status = 'pendente' and decidido_em is null);
drop policy if exists "beta: admin lê" on public.beta_pedidos;
create policy "beta: admin lê" on public.beta_pedidos
  for select to authenticated using ((select public.is_admin()));
drop policy if exists "beta: admin decide" on public.beta_pedidos;
create policy "beta: admin decide" on public.beta_pedidos
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Freio contra robôs: no máximo 40 pedidos a cada 10 minutos no total.
create or replace function public.beta_freio()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.beta_pedidos where created_at > now() - interval '10 minutes') >= 40 then
    raise exception 'Muitos pedidos agora. Tente de novo em alguns minutos.';
  end if;
  new.email := lower(trim(new.email));
  return new;
end;
$$;
drop trigger if exists beta_pedidos_freio on public.beta_pedidos;
create trigger beta_pedidos_freio before insert on public.beta_pedidos
  for each row execute procedure public.beta_freio();

-- ── Beta fechado: só cria conta quem foi aprovado ────────────────────────────
-- Vale para email/senha e para Google. Quem já tem conta continua entrando.
create or replace function public.so_beta_aprovado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce((select valor from public.ajustes where chave = 'beta_fechado'), 'sim') = 'sim'
     and not exists (
       select 1 from public.beta_pedidos b
       where b.email = lower(new.email) and b.status = 'aprovado'
     ) then
    raise exception 'AMIGOFREELA_BETA: email sem convite';
  end if;
  return new;
end;
$$;
drop trigger if exists antes_de_criar_usuario on auth.users;
create trigger antes_de_criar_usuario before insert on auth.users
  for each row execute procedure public.so_beta_aprovado();

-- Quem entra pelo convite já começa no plano "beta".
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, plano)
  values (
    new.id,
    case when exists (select 1 from public.beta_pedidos b where b.email = lower(new.email) and b.status = 'aprovado')
      then 'beta' else 'trial' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- ── Feedbacks (botão "Dar feedback" no app) ──────────────────────────────────
create table if not exists public.feedbacks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  email text not null default coalesce(auth.jwt() ->> 'email', ''),
  tipo text not null check (tipo in ('problema', 'ideia', 'duvida', 'elogio')),
  texto text not null check (length(trim(texto)) between 1 and 4000),
  tela text not null default '' check (length(tela) <= 200),
  versao text not null default '' check (length(versao) <= 40),
  aparelho text not null default '' check (length(aparelho) <= 300),
  status text not null default 'novo' check (status in ('novo', 'lido', 'resolvido')),
  created_at timestamptz not null default now()
);
create index if not exists feedbacks_user_id_idx on public.feedbacks (user_id);
alter table public.feedbacks enable row level security;
revoke all on public.feedbacks from anon, authenticated;
grant select on public.feedbacks to authenticated;
grant insert (tipo, texto, tela, versao, aparelho) on public.feedbacks to authenticated;
grant update (status) on public.feedbacks to authenticated;

drop policy if exists "feedback: enviar" on public.feedbacks;
create policy "feedback: enviar" on public.feedbacks
  for insert to authenticated with check ((select auth.uid()) = user_id and status = 'novo');
drop policy if exists "feedback: ler os próprios ou admin" on public.feedbacks;
create policy "feedback: ler os próprios ou admin" on public.feedbacks
  for select to authenticated using ((select auth.uid()) = user_id or (select public.is_admin()));
drop policy if exists "feedback: admin muda status" on public.feedbacks;
create policy "feedback: admin muda status" on public.feedbacks
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop trigger if exists feedbacks_limite on public.feedbacks;
create trigger feedbacks_limite before insert on public.feedbacks
  for each row execute procedure public.limite_por_conta();

-- ── Pesquisa curta (7 e 21 dias de uso) ──────────────────────────────────────
create table if not exists public.pesquisas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  email text not null default coalesce(auth.jwt() ->> 'email', ''),
  rodada text not null check (rodada in ('d7', 'd21')),
  desapontado text not null check (desapontado in ('muito', 'pouco', 'nada')),
  beneficio text not null default '' check (length(beneficio) <= 1500),
  melhorar text not null default '' check (length(melhorar) <= 1500),
  recomenda smallint check (recomenda between 0 and 10),
  pagaria text not null default '' check (pagaria in ('', 'sim', 'talvez', 'nao')),
  created_at timestamptz not null default now(),
  unique (user_id, rodada)
);
alter table public.pesquisas enable row level security;
revoke all on public.pesquisas from anon, authenticated;
grant select on public.pesquisas to authenticated;
grant insert (rodada, desapontado, beneficio, melhorar, recomenda, pagaria) on public.pesquisas to authenticated;

drop policy if exists "pesquisa: responder" on public.pesquisas;
create policy "pesquisa: responder" on public.pesquisas
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "pesquisa: ler as próprias ou admin" on public.pesquisas;
create policy "pesquisa: ler as próprias ou admin" on public.pesquisas
  for select to authenticated using ((select auth.uid()) = user_id or (select public.is_admin()));

-- ── Erros do app (enviados sozinhos quando algo quebra) ──────────────────────
create table if not exists public.erros (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mensagem text not null check (length(mensagem) between 1 and 500),
  detalhe text not null default '' check (length(detalhe) <= 4000),
  tela text not null default '' check (length(tela) <= 200),
  versao text not null default '' check (length(versao) <= 40),
  aparelho text not null default '' check (length(aparelho) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists erros_created_at_idx on public.erros (created_at desc);
alter table public.erros enable row level security;
revoke all on public.erros from anon, authenticated;
grant insert (mensagem, detalhe, tela, versao, aparelho) on public.erros to authenticated;
grant select, delete on public.erros to authenticated;

drop policy if exists "erro: enviar" on public.erros;
create policy "erro: enviar" on public.erros
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "erro: admin lê" on public.erros;
create policy "erro: admin lê" on public.erros
  for select to authenticated using ((select public.is_admin()));
drop policy if exists "erro: admin apaga" on public.erros;
create policy "erro: admin apaga" on public.erros
  for delete to authenticated using ((select public.is_admin()));

-- No máximo 30 erros por pessoa por hora (um erro em loop não enche o banco).
create or replace function public.erros_freio()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.erros where user_id = new.user_id and created_at > now() - interval '1 hour') >= 30 then
    return null; -- descarta em silêncio
  end if;
  return new;
end;
$$;
drop trigger if exists erros_freio on public.erros;
create trigger erros_freio before insert on public.erros
  for each row execute procedure public.erros_freio();

-- ── Números do beta para o painel (só administradores) ───────────────────────
create or replace function public.resumo_beta()
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Só para administradores.';
  end if;
  return json_build_object(
    'contas', (select count(*) from public.profiles),
    'com_projeto', (select count(distinct user_id) from public.freelances),
    'ativos_7d', (select count(distinct user_id) from public.freelances
                  where updated_at > now() - interval '7 days' or created_at > now() - interval '7 days'),
    'por_profissao', (select coalesce(json_object_agg(profissao, n), '{}'::json)
                      from (select profissao, count(*) n from public.profiles group by profissao) x),
    'emails_com_conta', (select coalesce(json_agg(b.email), '[]'::json)
                         from public.beta_pedidos b join auth.users u on lower(u.email) = b.email)
  );
end;
$$;
revoke execute on function public.resumo_beta() from public, anon;
grant execute on function public.resumo_beta() to authenticated;
