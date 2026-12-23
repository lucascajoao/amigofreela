-- v15: contas do beta marcadas e dias de uso guardados no servidor.
-- Prepara a cobrança: quem entrou no beta fica marcado para sempre (beta_desde),
-- mesmo depois que o plano mudar, e o Painel do beta mostra feedbacks e
-- semanas seguidas de cada conta (50% e 70% de desconto no lançamento).
-- Nenhum dado existente é apagado. Rodar uma vez no SQL Editor do Supabase.

-- ── Marca do beta ────────────────────────────────────────────────────────────
alter table public.profiles add column if not exists beta_desde timestamptz;
update public.profiles set beta_desde = created_at where plano = 'beta' and beta_desde is null;

-- Grava a data quando a conta entra no beta e nunca deixa apagar ou trocar.
create or replace function public.marcar_conta_beta()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.beta_desde is not null then
    new.beta_desde := old.beta_desde;
  elsif new.plano = 'beta' and new.beta_desde is null then
    new.beta_desde := coalesce(new.created_at, now());
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_marcar_beta on public.profiles;
create trigger profiles_marcar_beta before insert or update on public.profiles
  for each row execute procedure public.marcar_conta_beta();

-- ── Dias de uso ──────────────────────────────────────────────────────────────
-- Uma linha por dia em que a pessoa abriu o app (horário de Brasília). Daí saem
-- o último uso, os dias de uso por semana e as semanas seguidas.
create table if not exists public.uso_dias (
  user_id uuid not null references auth.users (id) on delete cascade,
  dia date not null,
  primary key (user_id, dia)
);
alter table public.uso_dias enable row level security;
revoke all on public.uso_dias from anon, authenticated;
grant select on public.uso_dias to authenticated;
drop policy if exists "uso: ler o próprio ou admin" on public.uso_dias;
create policy "uso: ler o próprio ou admin" on public.uso_dias
  for select to authenticated using ((select auth.uid()) = user_id or (select public.is_admin()));

-- O app chama ao abrir. O dia vem do relógio do servidor. As semanas que o
-- aparelho já tinha contado (a contagem começou em 14/12/2026) entram uma vez,
-- como a segunda-feira de cada semana, só dentro desse intervalo.
-- Devolve as semanas (segundas-feiras) em que a conta usou o app.
create or replace function public.registrar_uso(p_anteriores date[] default '{}')
returns date[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if v_uid is null then
    raise exception 'Entre na sua conta.';
  end if;
  insert into public.uso_dias (user_id, dia) values (v_uid, v_hoje)
  on conflict do nothing;
  if not exists (select 1 from public.uso_dias where user_id = v_uid and dia < date_trunc('week', v_hoje)::date) then
    insert into public.uso_dias (user_id, dia)
    select v_uid, date_trunc('week', d)::date
    from unnest(coalesce(p_anteriores, '{}')) as d
    where d between date '2026-12-14' and v_hoje
    limit 20
    on conflict do nothing;
  end if;
  return (select coalesce(array_agg(distinct date_trunc('week', dia)::date), '{}')
          from public.uso_dias where user_id = v_uid);
end;
$$;
revoke execute on function public.registrar_uso(date[]) from public, anon;
grant execute on function public.registrar_uso(date[]) to authenticated;

-- ── Contas do beta (Painel, só administradores) ──────────────────────────────
create or replace function public.contas_beta()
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
  return (
    select coalesce(json_agg(c order by c.beta_desde), '[]'::json)
    from (
      select p.id, p.nome, u.email, p.plano, p.profissao, p.created_at, p.beta_desde,
        (select count(*) from public.feedbacks f where f.user_id = p.id) as feedbacks,
        (select count(*) from public.pesquisas q where q.user_id = p.id) as pesquisas,
        (select coalesce(array_agg(d.dia order by d.dia), '{}') from public.uso_dias d where d.user_id = p.id) as dias,
        (select count(*) from public.freelances x where x.user_id = p.id) as trabalhos,
        (select count(*) from public.clients x where x.user_id = p.id) as clientes,
        (select count(*) from public.notas x where x.user_id = p.id) as notas,
        (select max(greatest(x.created_at, x.updated_at)) from public.freelances x where x.user_id = p.id) as ultimo_trabalho,
        u.last_sign_in_at as ultimo_login
      from public.profiles p
      join auth.users u on u.id = p.id
      where p.beta_desde is not null
    ) c
  );
end;
$$;
revoke execute on function public.contas_beta() from public, anon;
grant execute on function public.contas_beta() to authenticated;
