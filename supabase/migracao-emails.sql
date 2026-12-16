-- AmigoFreela — e-mails automáticos.
-- Rodar depois das outras migrações (SQL Editor → New query → colar tudo → Run).
-- Pode rodar de novo sem estragar nada. Sozinha ela não manda e-mail nenhum:
-- quem manda é a função "emails", chamada pelo relógio de agendar-emails.sql.
--
-- Tipos de e-mail:
--   Para quem usa o app (cada um liga e desliga no Perfil; todos começam ligados):
--   - resumo:     a cada 2 ou 3 dias, num horário sorteado dentro da faixa da pessoa;
--   - prazo:      quando um prazo cai hoje ou amanhã (cada prazo avisa uma vez só),
--                 logo no começo da faixa;
--   - lancamento: lembrete simpático quando a pessoa passa 7 dias sem lançar nada
--                 (ou 3 dias depois de criar a conta sem nada lançado); vai no lugar
--                 do resumo, no máximo uma vez por semana.
--   No máximo UM desses por dia. Se um prazo cai no dia do resumo, o resumo sai
--   mais cedo e já fala do prazo.
--
--   Para quem pediu o beta:
--   - aprovado:   sai sozinho até 15 minutos depois do "Aprovar" no Painel (9h às 20h);
--   - entrar:     para quem foi aprovado e ainda não criou a conta: 3 dias depois do
--                 convite e, se ainda não entrou, mais uma vez 4 dias depois. Só isso.
--
-- O servidor não lê nomes, valores nem observações (chegam cifrados), então os
-- e-mails falam só de quantidades e datas.

-- ── Preferências de cada pessoa ─────────────────────────────────────────────
create table if not exists public.email_avisos (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  resumo boolean not null default true,
  prazos boolean not null default true,
  lancamentos boolean not null default true,
  janela_inicio smallint not null default 8 check (janela_inicio between 6 and 21),
  janela_fim smallint not null default 20 check (janela_fim between 7 and 22),
  proximo_envio timestamptz,      -- próximo resumo (ou lembrete de lançar)
  ultimo_envio timestamptz,       -- último resumo ou lembrete de lançar
  ultimo_lembrete timestamptz,    -- último lembrete de lançar
  ultimo_dia date,                -- dia (São Paulo) do último e-mail de qualquer tipo
  token_sair uuid not null default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  constraint email_avisos_janela check (janela_fim > janela_inicio)
);

alter table public.email_avisos enable row level security;

drop policy if exists "emails: ler o próprio" on public.email_avisos;
create policy "emails: ler o próprio" on public.email_avisos
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "emails: criar o próprio" on public.email_avisos;
create policy "emails: criar o próprio" on public.email_avisos
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "emails: editar o próprio" on public.email_avisos;
create policy "emails: editar o próprio" on public.email_avisos
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- A pessoa só mexe nas três chaves e na faixa de horário. O resto é do servidor.
revoke all on public.email_avisos from anon, authenticated;
grant select (resumo, prazos, lancamentos, janela_inicio, janela_fim) on public.email_avisos to authenticated;
grant insert (resumo, prazos, lancamentos, janela_inicio, janela_fim) on public.email_avisos to authenticated;
grant update (resumo, prazos, lancamentos, janela_inicio, janela_fim) on public.email_avisos to authenticated;

-- Prazos já avisados (um aviso por prazo; se o prazo mudar, avisa de novo).
create table if not exists public.email_prazos_avisados (
  freelance_id uuid not null references public.freelances (id) on delete cascade,
  prazo date not null,
  avisado_em timestamptz not null default now(),
  primary key (freelance_id, prazo)
);
alter table public.email_prazos_avisados enable row level security;
revoke all on public.email_prazos_avisados from anon, authenticated;

-- Um horário ao acaso dentro da faixa, no dia pedido, no fuso de São Paulo.
create or replace function public.sortear_horario(p_inicio int, p_fim int, p_dia date)
returns timestamptz
language sql
volatile
set search_path = ''
as $$
  select ((p_dia::timestamp
           + make_interval(hours => p_inicio)
           + make_interval(mins => floor(random() * (p_fim - p_inicio) * 60)::int))
          at time zone 'America/Sao_Paulo');
$$;

-- Ao criar, ligar ou mudar a faixa: sorteia o próximo resumo para daqui a 1 ou 2 dias.
create or replace function public.email_avisos_ajustar()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not (new.resumo or new.lancamentos) then
    new.proximo_envio := null;
    return new;
  end if;
  if tg_op = 'UPDATE' and new.proximo_envio is not null
     and new.janela_inicio = old.janela_inicio and new.janela_fim = old.janela_fim then
    return new;
  end if;
  new.proximo_envio := public.sortear_horario(new.janela_inicio, new.janela_fim, hoje + 1 + floor(random() * 2)::int);
  return new;
end;
$$;

drop trigger if exists email_avisos_ajustar on public.email_avisos;
create trigger email_avisos_ajustar
  before insert or update of resumo, lancamentos, janela_inicio, janela_fim on public.email_avisos
  for each row execute procedure public.email_avisos_ajustar();

-- Toda conta nova já começa recebendo (dá para desligar no Perfil ou no link do e-mail).
create or replace function public.email_avisos_conta_nova()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.email_avisos (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;
drop trigger if exists email_avisos_conta_nova on public.profiles;
create trigger email_avisos_conta_nova
  after insert on public.profiles
  for each row execute procedure public.email_avisos_conta_nova();

-- Quem já tem conta também começa ligado.
insert into public.email_avisos (user_id)
select p.id from public.profiles p
where exists (select 1 from auth.users u where u.id = p.id)
on conflict (user_id) do nothing;

-- ── Escolhe quem recebe agora (usada só pela função emails, chave service_role) ──
-- Já marca como enviado antes de mandar: duas rodadas cruzadas nunca repetem e-mail.
create or replace function public.pegar_emails_do_momento(p_limite int default 50)
returns table (user_id uuid, email text, nome text, profissao text, token_sair uuid, tipo text, conta_nova boolean)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  agora_sp timestamp := now() at time zone 'America/Sao_Paulo';
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  hora int := extract(hour from (now() at time zone 'America/Sao_Paulo'))::int;
  r record;
  v_tipo text;
  v_prazos uuid[];
  v_ultimo timestamptz;
  v_conta timestamptz;
  v_parado boolean;
  n int := 0;
begin
  delete from public.email_prazos_avisados where prazo < hoje - 7;

  for r in
    select a.*
    from public.email_avisos a
    where (a.resumo or a.prazos or a.lancamentos)
      and (a.ultimo_dia is null or a.ultimo_dia < hoje)
      and hora >= a.janela_inicio and hora < a.janela_fim
    order by a.proximo_envio nulls last
    for update skip locked
  loop
    exit when n >= p_limite;
    v_tipo := null;
    v_prazos := '{}';

    -- Prazos de hoje e de amanhã ainda não avisados. Em Validação o projeto está
    -- com o cliente e o prazo não corre (igual ao app); em Ajustes vale o prazo do ajuste.
    if r.prazos then
      select coalesce(array_agg(f.id), '{}') into v_prazos
      from public.freelances f
      where f.user_id = r.user_id
        and f.status not in ('Finalizado', 'Validação')
        and coalesce(case when f.status = 'Ajustes' then f.prazo_ajuste end, f.prazo) between hoje and hoje + 1
        and not exists (
          select 1 from public.email_prazos_avisados p
          where p.freelance_id = f.id
            and p.prazo = coalesce(case when f.status = 'Ajustes' then f.prazo_ajuste end, f.prazo)
        );
    end if;

    if cardinality(v_prazos) > 0 then
      -- Se o resumo era para hoje, ele sai agora e já conta o prazo.
      v_tipo := case
        when r.resumo and r.proximo_envio is not null
             and (r.proximo_envio at time zone 'America/Sao_Paulo')::date <= hoje then 'resumo'
        else 'prazo' end;
    elsif r.proximo_envio is not null and r.proximo_envio <= now() then
      select max(greatest(f.created_at, f.updated_at)) into v_ultimo
      from public.freelances f where f.user_id = r.user_id;
      select u.created_at into v_conta from auth.users u where u.id = r.user_id;
      v_parado := case
        when v_ultimo is null then coalesce(v_conta, r.criado_em) < now() - interval '3 days'
        else v_ultimo < now() - interval '7 days' end;
      if r.lancamentos and v_parado
         and (r.ultimo_lembrete is null or r.ultimo_lembrete < now() - interval '7 days') then
        v_tipo := 'lancamento';
      elsif r.resumo then
        v_tipo := 'resumo';
      else
        -- Nada a mandar desta vez: só sorteia a próxima.
        update public.email_avisos a
           set proximo_envio = public.sortear_horario(a.janela_inicio, a.janela_fim, hoje + 2 + floor(random() * 2)::int)
         where a.user_id = r.user_id;
        continue;
      end if;
    else
      continue;
    end if;

    update public.email_avisos a
       set ultimo_dia = hoje,
           ultimo_envio = case when v_tipo in ('resumo', 'lancamento') then now() else a.ultimo_envio end,
           ultimo_lembrete = case when v_tipo = 'lancamento' then now() else a.ultimo_lembrete end,
           proximo_envio = case when v_tipo in ('resumo', 'lancamento')
             then public.sortear_horario(a.janela_inicio, a.janela_fim, hoje + 2 + floor(random() * 2)::int)
             else a.proximo_envio end
     where a.user_id = r.user_id;

    if v_tipo in ('prazo', 'resumo') and cardinality(v_prazos) > 0 then
      insert into public.email_prazos_avisados (freelance_id, prazo)
      select f.id, coalesce(case when f.status = 'Ajustes' then f.prazo_ajuste end, f.prazo)
      from public.freelances f where f.id = any (v_prazos)
      on conflict do nothing;
    end if;

    return query
      select r.user_id, u.email::text, coalesce(p.nome, ''), coalesce(p.profissao, 'freela'), r.token_sair, v_tipo,
             (v_tipo = 'lancamento' and v_ultimo is null)
      from auth.users u
      left join public.profiles p on p.id = u.id
      where u.id = r.user_id and u.email is not null;
    n := n + 1;
  end loop;
end;
$$;

-- ── Beta: e-mail de aprovado e lembrete para quem ainda não entrou ──────────
alter table public.beta_pedidos
  add column if not exists lembretes_entrar smallint not null default 0,
  add column if not exists ultimo_lembrete_entrar timestamptz,
  add column if not exists sem_emails boolean not null default false,
  add column if not exists token_sair uuid not null default gen_random_uuid();

-- Quem já foi aprovado antes desta migração já recebeu o convite pelo WhatsApp:
-- conta como avisado na data da aprovação (só na primeira vez que a coluna nasce).
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'beta_pedidos' and column_name = 'email_aprovado_em'
  ) then
    alter table public.beta_pedidos add column email_aprovado_em timestamptz;
    update public.beta_pedidos set email_aprovado_em = coalesce(decidido_em, created_at) where status = 'aprovado';
  end if;
end;
$$;

create or replace function public.pegar_avisos_beta(p_limite int default 20)
returns table (pedido uuid, email text, nome text, profissao text, token_sair uuid, tipo text, vez int)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  hora int := extract(hour from (now() at time zone 'America/Sao_Paulo'))::int;
begin
  if hora < 9 or hora >= 20 then
    return;
  end if;

  return query
  with aprovar as (
    update public.beta_pedidos b
       set email_aprovado_em = now()
     where b.id in (
       select b2.id from public.beta_pedidos b2
       where b2.status = 'aprovado' and b2.email_aprovado_em is null and not b2.sem_emails
       order by b2.decidido_em
       limit p_limite
       for update skip locked)
    returning b.id, b.email, b.nome, b.profissao, b.token_sair, 'aprovado'::text, 0
  ), lembrar as (
    update public.beta_pedidos b
       set lembretes_entrar = b.lembretes_entrar + 1,
           ultimo_lembrete_entrar = now()
     where b.id in (
       select b2.id from public.beta_pedidos b2
       where b2.status = 'aprovado'
         and b2.email_aprovado_em is not null
         and not b2.sem_emails
         and b2.lembretes_entrar < 2
         and coalesce(b2.ultimo_lembrete_entrar, b2.email_aprovado_em)
             <= now() - case when b2.lembretes_entrar = 0 then interval '3 days' else interval '4 days' end
         and not exists (select 1 from auth.users u where lower(u.email) = b2.email)
       limit p_limite
       for update skip locked)
    returning b.id, b.email, b.nome, b.profissao, b.token_sair, 'entrar'::text, b.lembretes_entrar::int
  )
  select * from aprovar
  union all
  select * from lembrar;
end;
$$;

-- ── Link "Parar de receber" (sem login: vale o token de cada pessoa) ────────
create or replace function public.sair_dos_emails(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
  m int;
begin
  update public.email_avisos set resumo = false, prazos = false, lancamentos = false where token_sair = p_token;
  get diagnostics n = row_count;
  update public.beta_pedidos set sem_emails = true where token_sair = p_token;
  get diagnostics m = row_count;
  return n + m > 0;
end;
$$;

-- ── Senha do relógio ───────────────────────────────────────────────────────
-- Inventada aqui dentro e guardada no cofre do Supabase: ninguém precisa ver nem copiar.
-- O relógio (agendar-emails.sql) manda essa senha, e a função confere com token_dos_emails().
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'emails_token') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'emails_token',
      'Senha que o relógio manda para a função emails');
  end if;
end;
$$;

create or replace function public.token_dos_emails()
returns text
language sql
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'emails_token';
$$;

-- E-mail de quem administra (para onde vão os exemplos).
create or replace function public.emails_dos_admins()
returns table (email text, nome text)
language sql
security definer
set search_path = ''
as $$
  select u.email::text, coalesce(p.nome, '')
  from public.admins a
  join auth.users u on u.id = a.user_id
  left join public.profiles p on p.id = a.user_id
  where u.email is not null;
$$;

revoke execute on function public.pegar_emails_do_momento(int) from public, anon, authenticated;
revoke execute on function public.pegar_avisos_beta(int) from public, anon, authenticated;
revoke execute on function public.sair_dos_emails(uuid) from public, anon, authenticated;
revoke execute on function public.token_dos_emails() from public, anon, authenticated;
revoke execute on function public.emails_dos_admins() from public, anon, authenticated;
revoke execute on function public.email_avisos_conta_nova() from public, anon, authenticated;
grant execute on function public.pegar_emails_do_momento(int) to service_role;
grant execute on function public.pegar_avisos_beta(int) to service_role;
grant execute on function public.sair_dos_emails(uuid) to service_role;
grant execute on function public.token_dos_emails() to service_role;
grant execute on function public.emails_dos_admins() to service_role;
