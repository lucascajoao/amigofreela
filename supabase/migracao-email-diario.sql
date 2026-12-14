-- AmigoFreela — e-mail diário: um resumo por dia, cada dia num horário sorteado.
-- Rodar depois das outras migrações (SQL Editor → New query → colar tudo → Run).
-- Pode rodar de novo sem estragar nada.
--
-- Como funciona:
-- - Cada pessoa liga o e-mail no Perfil e escolhe uma janela (ex.: 8h às 20h).
-- - O banco sorteia um horário dentro da janela, no fuso de São Paulo.
-- - A função email-diario roda a cada 15 minutos (ver agendar-email-diario.sql),
--   pega quem já passou do horário, manda o e-mail e sorteia o horário de amanhã.

create table if not exists public.email_diario (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  ativo boolean not null default true,
  janela_inicio smallint not null default 8 check (janela_inicio between 6 and 21),
  janela_fim smallint not null default 20 check (janela_fim between 7 and 22),
  proximo_envio timestamptz,
  ultimo_envio timestamptz,
  token_sair uuid not null default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  constraint email_diario_janela check (janela_fim > janela_inicio)
);

alter table public.email_diario enable row level security;

drop policy if exists "email diário: ler o próprio" on public.email_diario;
create policy "email diário: ler o próprio" on public.email_diario
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "email diário: criar o próprio" on public.email_diario;
create policy "email diário: criar o próprio" on public.email_diario
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "email diário: editar o próprio" on public.email_diario;
create policy "email diário: editar o próprio" on public.email_diario
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- A pessoa só mexe no liga/desliga e na janela. Horários e token são do servidor.
revoke insert, update on public.email_diario from authenticated;
grant insert (ativo, janela_inicio, janela_fim) on public.email_diario to authenticated;
grant update (ativo, janela_inicio, janela_fim) on public.email_diario to authenticated;
revoke all on public.email_diario from anon;

-- Um horário ao acaso dentro da janela, no dia pedido, no fuso de São Paulo.
create or replace function public.sortear_email_diario(p_inicio int, p_fim int, p_dia date)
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

-- Ao ligar ou mudar a janela: sorteia o próximo envio (hoje, se ainda der; senão amanhã).
create or replace function public.email_diario_ajustar()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  candidato timestamptz;
begin
  if not new.ativo then
    new.proximo_envio := null;
    return new;
  end if;
  if new.ultimo_envio is null or (new.ultimo_envio at time zone 'America/Sao_Paulo')::date < hoje then
    candidato := public.sortear_email_diario(new.janela_inicio, new.janela_fim, hoje);
    if candidato > now() then
      new.proximo_envio := candidato;
      return new;
    end if;
  end if;
  new.proximo_envio := public.sortear_email_diario(new.janela_inicio, new.janela_fim, hoje + 1);
  return new;
end;
$$;

drop trigger if exists email_diario_ajustar on public.email_diario;
create trigger email_diario_ajustar
  before insert or update of ativo, janela_inicio, janela_fim on public.email_diario
  for each row execute procedure public.email_diario_ajustar();

-- Usada só pela função email-diario (chave service_role): separa quem está na hora,
-- já marca como enviado e sorteia o horário de amanhã. Marcar antes de enviar evita
-- e-mail repetido se duas rodadas se cruzarem.
create or replace function public.pegar_emails_do_momento(p_limite int default 50)
returns table (user_id uuid, email text, nome text, profissao text, token_sair uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  return query
  with da_vez as (
    select e.user_id
    from public.email_diario e
    where e.ativo
      and e.proximo_envio <= now()
      and (e.ultimo_envio is null or (e.ultimo_envio at time zone 'America/Sao_Paulo')::date < hoje)
    order by e.proximo_envio
    limit p_limite
    for update skip locked
  ), marcados as (
    update public.email_diario e
       set ultimo_envio = now(),
           proximo_envio = public.sortear_email_diario(e.janela_inicio, e.janela_fim, hoje + 1)
      from da_vez
     where e.user_id = da_vez.user_id
    returning e.user_id, e.token_sair
  )
  select m.user_id, u.email::text, coalesce(p.nome, ''), coalesce(p.profissao, 'freela'), m.token_sair
  from marcados m
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.id = m.user_id
  where u.email is not null;
end;
$$;

-- Link "Parar de receber" do e-mail (sem login: vale o token de cada pessoa).
create or replace function public.sair_do_email_diario(p_token uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with feito as (
    update public.email_diario set ativo = false where token_sair = p_token returning 1
  )
  select exists (select 1 from feito);
$$;

revoke execute on function public.pegar_emails_do_momento(int) from public, anon, authenticated;
revoke execute on function public.sair_do_email_diario(uuid) from public, anon, authenticated;
grant execute on function public.pegar_emails_do_momento(int) to service_role;
grant execute on function public.sair_do_email_diario(uuid) to service_role;
