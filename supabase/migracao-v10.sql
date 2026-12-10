-- AmigoFreela v10 — profissional da saúde, observação do cliente, horário e números do site.
-- Rodar depois da migracao-v9.sql (SQL Editor → New query → colar tudo → Run).
-- Pode rodar de novo sem estragar nada.

-- ── "Psicologia" vira "Profissional da saúde" (psicologia, medicina, odontologia, nutrição…) ──
alter table public.profiles drop constraint if exists profiles_profissao_check;
update public.profiles set profissao = 'saude' where profissao = 'psicologia';
alter table public.profiles add constraint profiles_profissao_check
  check (profissao in ('freela', 'servicos', 'saude', 'aulas'));

alter table public.beta_pedidos drop constraint if exists beta_pedidos_profissao_check;
update public.beta_pedidos
  set profissao = 'saude', profissao_detalhe = case when profissao_detalhe = '' then 'Psicologia' else profissao_detalhe end
  where profissao = 'psicologia';
alter table public.beta_pedidos add constraint beta_pedidos_profissao_check
  check (profissao in ('freela', 'servicos', 'saude', 'aulas', 'outra'));

-- ── Observação de cada cliente/paciente (só administrativa) ──────────────────
alter table public.clients add column if not exists obs text not null default '';
alter table public.clients drop constraint if exists clients_obs_check;
alter table public.clients add constraint clients_obs_check check (length(obs) <= 1000);

-- ── Horário do atendimento/aula (opcional), para a agenda da semana ──────────
alter table public.freelances add column if not exists hora time;

-- ── Números do site: quantas pessoas visitam, clicam e enviam o formulário ───
-- Só contagens por dia. Sem cookies, sem IP, sem nada que identifique alguém.
create table if not exists public.site_eventos (
  dia date not null default (now() at time zone 'America/Sao_Paulo')::date,
  evento text not null check (evento in ('visita', 'clicou_participar', 'comecou_form', 'enviou')),
  origem text not null default '' check (length(origem) <= 40),
  total integer not null default 0,
  primary key (dia, evento, origem)
);
alter table public.site_eventos enable row level security;
revoke all on public.site_eventos from anon, authenticated;
grant select on public.site_eventos to authenticated;
drop policy if exists "site: admin lê" on public.site_eventos;
create policy "site: admin lê" on public.site_eventos
  for select to authenticated using ((select public.is_admin()));

-- O site chama esta função; ela só soma 1 no contador do dia.
create or replace function public.registrar_evento(p_evento text, p_origem text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o text := lower(regexp_replace(coalesce(p_origem, ''), '[^a-zA-Z0-9_-]', '', 'g'));
begin
  if p_evento not in ('visita', 'clicou_participar', 'comecou_form', 'enviou') then
    return;
  end if;
  o := left(o, 40);
  insert into public.site_eventos (evento, origem, total) values (p_evento, o, 1)
  on conflict (dia, evento, origem) do update
    set total = public.site_eventos.total + 1
    where public.site_eventos.total < 100000; -- freio contra robô
end;
$$;
revoke execute on function public.registrar_evento(text, text) from public;
grant execute on function public.registrar_evento(text, text) to anon, authenticated;
