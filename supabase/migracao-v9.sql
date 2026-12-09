-- AmigoFreela v9 — vagas por leva no beta.
-- Rodar depois da migracao-v8.sql (SQL Editor → New query → colar tudo → Run).
-- Pode rodar de novo sem estragar nada.
--
-- O site mostra "Leva de <nome>: restam X de Y vagas". As vagas só diminuem
-- quando o administrador aprova alguém no painel, depois que a leva abriu.
-- Abrir uma leva nova ou mudar o número de vagas é feito pelo próprio painel.

create table if not exists public.levas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 1 and 40),
  vagas integer not null check (vagas between 1 and 1000),
  aberta_em timestamptz not null default now()
);
alter table public.levas enable row level security;
-- Ninguém mexe direto na tabela: só pelas funções abaixo.
revoke all on public.levas from anon, authenticated;

-- Primeira leva (só se ainda não existir nenhuma): conta quem foi aprovado desde 1º de dezembro.
insert into public.levas (nome, vagas, aberta_em)
select 'dezembro', 30, '2026-12-01 00:00:00-03' where not exists (select 1 from public.levas);

-- Leva atual, para o site (qualquer visitante). Só devolve números, nunca nomes ou emails.
create or replace function public.leva_atual()
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select json_build_object(
    'nome', l.nome,
    'vagas', l.vagas,
    'aprovados', (select count(*) from public.beta_pedidos b
                  where b.status = 'aprovado' and b.decidido_em >= l.aberta_em)
  )
  from public.levas l
  order by l.aberta_em desc
  limit 1;
$$;
revoke execute on function public.leva_atual() from public;
grant execute on function public.leva_atual() to anon, authenticated;

-- Só administradores: muda a leva atual ou abre uma nova (que começa com todas as vagas livres).
create or replace function public.salvar_leva(p_nome text, p_vagas integer, p_nova boolean)
returns json
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Só para administradores.';
  end if;
  if p_nova or not exists (select 1 from public.levas) then
    insert into public.levas (nome, vagas) values (trim(p_nome), p_vagas);
  else
    update public.levas set nome = trim(p_nome), vagas = p_vagas
    where id = (select id from public.levas order by aberta_em desc limit 1);
  end if;
  return public.leva_atual();
end;
$$;
revoke execute on function public.salvar_leva(text, integer, boolean) from public, anon;
grant execute on function public.salvar_leva(text, integer, boolean) to authenticated;
