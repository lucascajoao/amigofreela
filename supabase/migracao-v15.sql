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

-- ── E-mails para quem parou e pedido de feedback (editáveis no Painel) ──────
-- O Painel do beta cria, muda, liga/desliga e apaga estes e-mails. Quem manda é a
-- função "emails", no mesmo relógio dos outros e-mails, depois deles.
-- Regras fixas: só contas do beta com os lembretes ligados em Perfil → E-mails
-- (o "Parar de receber" desliga também); no máximo um e-mail do AmigoFreela por
-- dia; nunca dois destes em menos de 3 dias; só das 9h às 20h.
--   parado:   "dias" = dias sem abrir o app. No máximo 3 por pausa; se a pessoa
--             volta a usar, a contagem zera. A contagem começa em 23/12/2026,
--             quando o app passou a registrar o uso.
--   feedback: "dias" = dias de uso no total. Vai uma vez, só para quem ainda não
--             mandou feedback nem respondeu pesquisa e usou o app na última semana.
create table if not exists public.emails_auto (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 1 and 80),
  gatilho text not null check (gatilho in ('parado', 'feedback')),
  dias int not null check (dias between 1 and 120),
  assunto text not null check (length(trim(assunto)) between 1 and 150),
  corpo text not null check (length(trim(corpo)) between 1 and 4000),
  botao text not null default 'Abrir o AmigoFreela' check (length(trim(botao)) between 1 and 40),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.emails_auto enable row level security;
revoke all on public.emails_auto from anon, authenticated;
grant select, insert, update, delete on public.emails_auto to authenticated;
drop policy if exists "emails auto: admin" on public.emails_auto;
create policy "emails auto: admin" on public.emails_auto
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create table if not exists public.emails_auto_envios (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  email_id uuid references public.emails_auto (id) on delete set null,
  gatilho text not null,
  enviado_em timestamptz not null default now()
);
create index if not exists emails_auto_envios_user_idx on public.emails_auto_envios (user_id, enviado_em);
alter table public.emails_auto_envios enable row level security;
revoke all on public.emails_auto_envios from anon, authenticated;
grant select on public.emails_auto_envios to authenticated;
drop policy if exists "envios auto: admin lê" on public.emails_auto_envios;
create policy "envios auto: admin lê" on public.emails_auto_envios
  for select to authenticated using ((select public.is_admin()));

-- Textos iniciais (só se a tabela estiver vazia). {nome} vira o primeiro nome.
insert into public.emails_auto (nome, gatilho, dias, assunto, corpo, botao)
select * from (values
  ('Parou há 3 dias', 'parado', 3, 'Seus prazos estão te esperando',
   E'Faz uns dias que você não passa no AmigoFreela. Uma olhada rápida já mostra o que vence esta semana e quem ainda precisa pagar.\n\nO beta segue grátis até 31/01.\n\nUm abraço,\nLucas', 'Abrir o AmigoFreela'),
  ('Parou há 7 dias', 'parado', 7, 'Tudo certo por aí?',
   E'Faz uma semana que você não abre o app. Se alguma coisa travou ou ficou confusa, me conta pelo botão "Dar feedback" dentro do app, que eu quero saber.\n\nSe foi só correria, seus trabalhos continuam lá do jeito que você deixou. O beta segue grátis até 31/01.\n\nUm abraço,\nLucas', 'Abrir o AmigoFreela'),
  ('Parou há 14 dias', 'parado', 14, 'Posso te ajudar a voltar?',
   E'Já são duas semanas sem você no AmigoFreela, então este é o último lembrete por agora.\n\nSe o app não encaixou na sua rotina, me conta o motivo em uma linha pelo "Dar feedback"? Isso me ajuda muito nesta fase. E se quiser voltar, o beta continua grátis até 31/01.\n\nUm abraço,\nLucas', 'Abrir o AmigoFreela'),
  ('Pedido de feedback', 'feedback', 5, 'Me conta o que está achando?',
   E'Que bom ver o AmigoFreela entrando na sua rotina. Agora a sua opinião é o que mais me ajuda: o que funciona, o que falta e o que te atrapalhou.\n\nÉ só tocar em "Dar feedback", lá no topo do app. Leva um minuto.\n\nO beta segue grátis até 31/01.\n\nUm abraço,\nLucas', 'Dar meu feedback')
) as v(nome, gatilho, dias, assunto, corpo, botao)
where not exists (select 1 from public.emails_auto);

create or replace function public.pegar_emails_auto(p_limite int default 30)
returns table (user_id uuid, email text, nome text, token_sair uuid, assunto text, corpo text, botao text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  hora int := extract(hour from (now() at time zone 'America/Sao_Paulo'))::int;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_inicio constant date := date '2026-12-23';
  r record;
  v_id uuid;
  v_assunto text;
  v_corpo text;
  v_botao text;
  v_gatilho text;
  n int := 0;
begin
  if hora < 9 or hora >= 20 then
    return;
  end if;
  for r in
    select p.id, coalesce(p.nome, '') as nome, a.token_sair, u.email::text as email,
      greatest(
        v_inicio,
        (select max(d.dia) from public.uso_dias d where d.user_id = p.id),
        (u.last_sign_in_at at time zone 'America/Sao_Paulo')::date,
        (select (max(greatest(f.created_at, f.updated_at)) at time zone 'America/Sao_Paulo')::date
           from public.freelances f where f.user_id = p.id)
      ) as ultimo,
      (select count(*) from public.uso_dias d where d.user_id = p.id) as dias_uso,
      (exists (select 1 from public.feedbacks f where f.user_id = p.id)
        or exists (select 1 from public.pesquisas q where q.user_id = p.id)) as deu_feedback,
      (select max(e.enviado_em) from public.emails_auto_envios e where e.user_id = p.id) as ultimo_auto
    from public.profiles p
    join auth.users u on u.id = p.id
    join public.email_avisos a on a.user_id = p.id
    where p.beta_desde is not null
      and a.lancamentos
      and (a.ultimo_dia is null or a.ultimo_dia < hoje)
      and u.email is not null
  loop
    exit when n >= p_limite;
    continue when r.ultimo_auto is not null and r.ultimo_auto > now() - interval '3 days';
    v_id := null;
    if hoje - r.ultimo >= 3 then
      if (select count(*) from public.emails_auto_envios x
          where x.user_id = r.id and x.gatilho = 'parado'
            and (x.enviado_em at time zone 'America/Sao_Paulo')::date >= r.ultimo) < 3 then
        select e.id, e.assunto, e.corpo, e.botao, e.gatilho into v_id, v_assunto, v_corpo, v_botao, v_gatilho
        from public.emails_auto e
        where e.ativo and e.gatilho = 'parado' and e.dias <= hoje - r.ultimo
          and not exists (select 1 from public.emails_auto_envios x
                          where x.user_id = r.id and x.email_id = e.id
                            and (x.enviado_em at time zone 'America/Sao_Paulo')::date >= r.ultimo)
        order by e.dias
        limit 1;
      end if;
    elsif hoje - r.ultimo <= 6 and not r.deu_feedback then
      select e.id, e.assunto, e.corpo, e.botao, e.gatilho into v_id, v_assunto, v_corpo, v_botao, v_gatilho
      from public.emails_auto e
      where e.ativo and e.gatilho = 'feedback' and e.dias <= r.dias_uso
        and not exists (select 1 from public.emails_auto_envios x where x.user_id = r.id and x.email_id = e.id)
      order by e.dias
      limit 1;
    end if;
    continue when v_id is null;

    insert into public.emails_auto_envios (user_id, email_id, gatilho) values (r.id, v_id, v_gatilho);
    update public.email_avisos a set ultimo_dia = hoje where a.user_id = r.id;
    return query select r.id, r.email, r.nome, r.token_sair, v_assunto, v_corpo, v_botao;
    n := n + 1;
  end loop;
end;
$$;
revoke execute on function public.pegar_emails_auto(int) from public, anon, authenticated;
grant execute on function public.pegar_emails_auto(int) to service_role;
