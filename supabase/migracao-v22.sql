-- v22: e-mail de novidades por profissão, enviado pelo Painel do beta.
-- (A v21 está reservada para a agenda no calendário do celular, ainda não publicada.)
-- Nenhum dado existente é apagado. Sozinha ela não manda e-mail nenhum: o envio só
-- começa quando quem administra aperta o botão em Painel → E-mails.
-- Ordem para publicar: 1) esta migração; 2) a função emails; 3) o app.
--
-- Cada texto tem um público (profissão, ou a área dentro da saúde) e uma versão para
-- quem está usando e outra para quem está com a conta parada (mais de 7 dias sem abrir,
-- a mesma régua de "Usando" no Painel). Regras do envio:
--   - só contas do beta com "Novidades" ligado em Perfil → E-mails (o "Parar de receber"
--     desliga também), e uma vez por edição para cada pessoa;
--   - no máximo um e-mail do AmigoFreela por dia, das 9h às 20h e na faixa da pessoa;
--   - o resumo espera 3 dias, e os lembretes de conta parada também.

-- ── Preferência da pessoa ────────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'email_avisos' and column_name = 'novidades') then
    alter table public.email_avisos add column novidades boolean not null default true;
    -- Quem já tinha desligado tudo continua sem receber nada.
    update public.email_avisos set novidades = false where not (resumo or prazos or lancamentos);
  end if;
end;
$$;
grant select (novidades), insert (novidades), update (novidades) on public.email_avisos to authenticated;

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
  update public.email_avisos set resumo = false, prazos = false, lancamentos = false, novidades = false where token_sair = p_token;
  get diagnostics n = row_count;
  update public.beta_pedidos set sem_emails = true where token_sair = p_token;
  get diagnostics m = row_count;
  return n + m > 0;
end;
$$;
revoke execute on function public.sair_dos_emails(uuid) from public, anon, authenticated;
grant execute on function public.sair_dos_emails(uuid) to service_role;

-- ── Textos (editáveis no Painel) ─────────────────────────────────────────────
create table if not exists public.novidades (
  id uuid primary key default gen_random_uuid(),
  edicao text not null check (edicao ~ '^\d{4}-\d{2}$'),
  publico text not null check (publico in ('freela', 'servicos', 'aulas', 'saude', 'psicologia', 'medicina', 'odontologia', 'nutricao', 'fisioterapia', 'fonoaudiologia')),
  parada boolean not null,
  assunto text not null check (length(trim(assunto)) between 1 and 150),
  corpo text not null check (length(trim(corpo)) between 1 and 4000),
  botao text not null default 'Abrir o AmigoFreela' check (length(trim(botao)) between 1 and 40),
  atualizado_em timestamptz not null default now(),
  unique (edicao, publico, parada)
);
alter table public.novidades enable row level security;
revoke all on public.novidades from anon, authenticated;
grant select on public.novidades to authenticated;
grant update (assunto, corpo, botao, atualizado_em) on public.novidades to authenticated;
drop policy if exists "novidades: admin lê" on public.novidades;
create policy "novidades: admin lê" on public.novidades
  for select to authenticated using ((select public.is_admin()));
drop policy if exists "novidades: admin edita" on public.novidades;
create policy "novidades: admin edita" on public.novidades
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Fila e registro. O texto é copiado na hora do botão: o que foi revisado é o que sai.
create table if not exists public.novidades_envios (
  id bigint generated always as identity primary key,
  edicao text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  teste boolean not null default false,
  assunto text not null,
  corpo text not null,
  botao text not null,
  pedido_em timestamptz not null default now(),
  enviado_em timestamptz,
  falhou boolean not null default false
);
create unique index if not exists novidades_envios_uma_vez on public.novidades_envios (edicao, user_id) where not teste;
create index if not exists novidades_envios_user_idx on public.novidades_envios (user_id);
alter table public.novidades_envios enable row level security;
revoke all on public.novidades_envios from anon, authenticated;

insert into public.novidades (edicao, publico, parada, assunto, corpo, botao)
select '2026-12', v.publico, s.parada,
  case when s.parada then 'O AmigoFreela está melhor para quem ' || v.alvo
       else 'Novidades do AmigoFreela para quem ' || v.alvo end,
  case when s.parada then 'O AmigoFreela está melhor! Para você que ' || v.alvo || ', estas são as mudanças que mais ajudam:'
       else 'O AmigoFreela ganhou novidades em dezembro. Para você que ' || v.alvo || ', estas são as que mais ajudam:' end
  || E'\n\n' || v.destaques || E'\n\n'
  || case when s.parada then 'Volte para conhecer: ' || v.acao || E' Leva um minuto.\n\nO beta segue grátis até 31/01. Se alguma coisa travou antes, me conta em "Dar feedback", dentro do app.'
          else E'Testa e me conta o que achou em "Dar feedback", dentro do app. Sua opinião me ajuda a decidir o que vem depois.\n\nO beta segue grátis até 31/01.' end
  || E'\n\nUm abraço,\nLucas',
  case when s.parada then 'Conhecer as novidades' else 'Abrir o AmigoFreela' end
from (values
  ('freela', 'é freela',
   E'• Prazos na tela inicial: a semana aparece assim que você abre o app, e o mês inteiro fica a um toque.\n• Cobrança com mensagem pronta: você revisa e manda por WhatsApp ou e-mail.\n• Quanto vale a sua hora: responda três perguntas e veja o valor mínimo da sua hora e quanto cada projeto pagou por hora.',
   'cadastre um projeto com prazo e ele já aparece na sua semana.'),
  ('servicos', 'presta serviços',
   E'• Orçamento separado: o valor só entra em "a receber" depois que o cliente aprova.\n• Agenda na tela inicial: você abre o app e já vê a semana e os serviços de hoje, com o horário de cada um.\n• Cobrança com mensagem pronta: terminou o serviço e não caiu o pagamento? Você revisa a mensagem e manda por WhatsApp ou e-mail.',
   'cadastre um orçamento ou um serviço marcado e o app acompanha até o pagamento.'),
  ('aulas', 'dá aulas',
   E'• Agenda na tela inicial: você abre o app e já vê a semana e as aulas de hoje.\n• Aula fixa marcada uma vez só: "toda terça às 14h" se repete sozinha na agenda.\n• Mudou o horário? Você escolhe se muda só uma aula ou aquela e as próximas.',
   'marque uma aula e ela já aparece na agenda.'),
  ('saude', 'atende na área da saúde',
   E'• Agenda na tela inicial: você abre o app e já vê a semana e os atendimentos de hoje.\n• Horário fixo marcado uma vez só: toda semana, a cada 15 dias ou todo mês, e a agenda se repete sozinha.\n• O app fala do seu jeito: conte a sua área e ele passa a dizer consulta ou sessão, paciente ou cliente.',
   'marque um atendimento e ele já aparece na agenda.'),
  ('psicologia', 'trabalha com psicologia',
   E'• Agenda na tela inicial: você abre o app e já vê a semana e as sessões de hoje.\n• Horário fixo marcado uma vez só: toda semana ou a cada 15 dias, e as sessões se repetem sozinhas na agenda.\n• O app fala do seu jeito: conte que a sua área é psicologia e ele passa a dizer sessão, e paciente ou cliente, como você preferir.',
   'marque uma sessão e ela já aparece na agenda.'),
  ('medicina', 'trabalha com medicina',
   E'• Agenda na tela inicial: você abre o app e já vê a semana e as consultas de hoje.\n• O app fala do seu jeito: ao entrar, conte que a sua área é medicina e ele passa a falar em consulta.\n• Retorno em um toque: com a área escolhida, cada consulta realizada ganha o botão "Marcar retorno", com ou sem cobrança.',
   'marque uma consulta e ela já aparece na agenda.'),
  ('odontologia', 'é dentista',
   E'• Agenda na tela inicial: você abre o app e já vê a semana e as consultas de hoje.\n• O app fala do seu jeito: ao entrar, conte que a sua área é odontologia e ele passa a falar em consulta.\n• Retorno em um toque: com a área escolhida, cada consulta realizada ganha o botão "Marcar retorno", com ou sem cobrança.',
   'marque uma consulta e ela já aparece na agenda.')
) as v(publico, alvo, destaques, acao)
cross join (values (false), (true)) as s(parada)
on conflict (edicao, publico, parada) do nothing;

-- ── Quem recebe qual texto ───────────────────────────────────────────────────
-- A área da saúde vem do que a pessoa respondeu no app ou, se ainda não respondeu,
-- do que escreveu no pedido do beta. Sem texto para a área, vale o geral da saúde.
create or replace function public.novidades_publico(p_edicao text)
returns table (user_id uuid, nome text, email text, publico text, parada boolean, dias int, recebe boolean, ultimo_dia date, token_sair uuid)
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select p.id, coalesce(p.nome, '') as nome, u.email::text as email,
      case when p.profissao = 'psicologia' then 'saude' else coalesce(p.profissao, 'freela') end as prof,
      case when p.profissao in ('saude', 'psicologia') then coalesce(
        p.termos->'saude'->>'espec',
        (select case
            when b.profissao_detalhe ~* 'psic[oó]log' then 'psicologia'
            when b.profissao_detalhe ~* '(odonto|dentista)' then 'odontologia'
            when b.profissao_detalhe ~* '(nutri[cç]|nutricionista)' then 'nutricao'
            when b.profissao_detalhe ~* 'fisiot' then 'fisioterapia'
            when b.profissao_detalhe ~* 'fono' then 'fonoaudiologia'
            when b.profissao_detalhe ~* '(medicina|m[eé]dic[oa])' then 'medicina' end
          from public.beta_pedidos b where lower(b.email) = lower(u.email) limit 1),
        case when p.profissao = 'psicologia' then 'psicologia' end) end as area,
      (now() at time zone 'America/Sao_Paulo')::date - greatest(
        (select max(d.dia) from public.uso_dias d where d.user_id = p.id),
        (u.last_sign_in_at at time zone 'America/Sao_Paulo')::date,
        (select (max(greatest(f.created_at, f.updated_at)) at time zone 'America/Sao_Paulo')::date
           from public.freelances f where f.user_id = p.id)) as dias,
      coalesce(a.novidades, false) as recebe, a.ultimo_dia, a.token_sair
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.email_avisos a on a.user_id = p.id
    where p.beta_desde is not null and u.email is not null
      and not exists (select 1 from public.admins x where x.user_id = p.id)
  )
  select b.id, b.nome, b.email,
    case when exists (select 1 from public.novidades n where n.edicao = p_edicao and n.publico = b.area) then b.area else b.prof end,
    coalesce(b.dias, 999) > 7, b.dias, b.recebe, b.ultimo_dia, b.token_sair
  from base b;
$$;
revoke execute on function public.novidades_publico(text) from public, anon, authenticated;

create or replace function public.novidades_painel()
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_edicao text := (select max(edicao) from public.novidades);
begin
  if not public.is_admin() then
    raise exception 'Só para administradores.';
  end if;
  return json_build_object(
    'edicao', v_edicao,
    'textos', (select coalesce(json_agg(n order by n.publico, n.parada), '[]'::json) from public.novidades n where n.edicao = v_edicao),
    'pessoas', (
      select coalesce(json_agg(json_build_object(
        'id', d.user_id, 'nome', d.nome, 'email', d.email, 'publico', d.publico, 'parada', d.parada, 'dias', d.dias, 'recebe', d.recebe,
        'situacao', case when e.id is null then '' when e.falhou then 'falhou' when e.enviado_em is null then 'fila' else 'enviado' end,
        'enviado_em', e.enviado_em) order by d.nome), '[]'::json)
      from public.novidades_publico(v_edicao) d
      left join public.novidades_envios e on e.edicao = v_edicao and e.user_id = d.user_id and not e.teste));
end;
$$;
revoke execute on function public.novidades_painel() from public, anon;
grant execute on function public.novidades_painel() to authenticated;

-- ── O botão "Enviar" ─────────────────────────────────────────────────────────
-- Põe na fila só quem estava na tela (p_para). O relógio da função emails manda.
create or replace function public.enviar_novidades(p_edicao text, p_para uuid[])
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  if not public.is_admin() then
    raise exception 'Só para administradores.';
  end if;
  with novos as (
    insert into public.novidades_envios as e (edicao, user_id, assunto, corpo, botao)
    select p_edicao, d.user_id, t.assunto, t.corpo, t.botao
    from public.novidades_publico(p_edicao) d
    join public.novidades t on t.edicao = p_edicao and t.publico = d.publico and t.parada = d.parada
    where d.user_id = any (p_para) and d.recebe
    on conflict (edicao, user_id) where not teste do update
      set assunto = excluded.assunto, corpo = excluded.corpo, botao = excluded.botao,
          pedido_em = now(), enviado_em = null, falhou = false
      where e.falhou
    returning e.user_id
  ), adiar as (
    -- O resumo de rotina espera, para não chegar colado nas novidades. Avisos de prazo seguem.
    update public.email_avisos a
       set proximo_envio = greatest(a.proximo_envio,
         public.sortear_horario(a.janela_inicio, a.janela_fim, (now() at time zone 'America/Sao_Paulo')::date + 3))
      from novos where a.user_id = novos.user_id and a.proximo_envio is not null
    returning 1
  )
  select count(*) into n from novos;
  return n;
end;
$$;
revoke execute on function public.enviar_novidades(text, uuid[]) from public, anon;
grant execute on function public.enviar_novidades(text, uuid[]) to authenticated;

-- Tira da fila quem ainda não recebeu.
create or replace function public.cancelar_novidades(p_edicao text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  if not public.is_admin() then
    raise exception 'Só para administradores.';
  end if;
  delete from public.novidades_envios where edicao = p_edicao and not teste and enviado_em is null;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.cancelar_novidades(text) from public, anon;
grant execute on function public.cancelar_novidades(text) to authenticated;

-- Manda um texto só para quem apertou, para ver como chega.
create or replace function public.testar_novidade(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Só para administradores.';
  end if;
  insert into public.novidades_envios (edicao, user_id, teste, assunto, corpo, botao)
  select t.edicao, auth.uid(), true, left('[Teste] ' || t.assunto, 150), t.corpo, t.botao
  from public.novidades t where t.id = p_id;
end;
$$;
revoke execute on function public.testar_novidade(uuid) from public, anon;
grant execute on function public.testar_novidade(uuid) to authenticated;

-- ── A função emails pega o que está na hora ──────────────────────────────────
-- Marca antes de mandar: duas rodadas cruzadas nunca repetem o e-mail.
create or replace function public.pegar_novidades(p_limite int default 30)
returns table (envio bigint, user_id uuid, email text, nome text, token_sair uuid, assunto text, corpo text, botao text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  hora int := extract(hour from (now() at time zone 'America/Sao_Paulo'))::int;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  r record;
begin
  for r in
    select e.id, e.user_id, e.teste, e.assunto, e.corpo, e.botao, u.email::text as email, coalesce(p.nome, '') as nome, a.token_sair
    from public.novidades_envios e
    join auth.users u on u.id = e.user_id
    join public.profiles p on p.id = e.user_id
    join public.email_avisos a on a.user_id = e.user_id
    where e.enviado_em is null and u.email is not null
      and (e.teste or (
        a.novidades
        and hora >= greatest(9, a.janela_inicio) and hora < least(20, a.janela_fim)
        and (a.ultimo_dia is null or a.ultimo_dia < hoje)))
    order by e.id
    limit p_limite
    for update of e skip locked
  loop
    update public.novidades_envios e set enviado_em = now() where e.id = r.id;
    if not r.teste then
      update public.email_avisos a set ultimo_dia = hoje where a.user_id = r.user_id;
      -- Entra na conta dos e-mails do Painel: o próximo lembrete de conta parada espera 3 dias.
      insert into public.emails_auto_envios (user_id, email_id, gatilho) values (r.user_id, null, 'novidades');
    end if;
    return query select r.id, r.user_id, r.email, r.nome, r.token_sair, r.assunto, r.corpo, r.botao;
  end loop;
end;
$$;
revoke execute on function public.pegar_novidades(int) from public, anon, authenticated;
grant execute on function public.pegar_novidades(int) to service_role;

create or replace function public.novidade_falhou(p_envio bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.novidades_envios set falhou = true where id = p_envio;
$$;
revoke execute on function public.novidade_falhou(bigint) from public, anon, authenticated;
grant execute on function public.novidade_falhou(bigint) to service_role;
