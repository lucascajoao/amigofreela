-- v24: DM do beta. Quem comenta a palavra-chave num post do Instagram recebe o link do convite.
-- Só cria coisas novas: não altera nem apaga nada do que existe. Pode rodar de novo.
-- Sozinha não manda nada: o envio nasce desligado e só começa quando quem administra liga em
-- Painel → DM do beta. Ordem: 1) esta migração; 2) a função dm; 3) o app; 4) agendar-dm.sql.
--
-- O que se guarda de quem comentou: o número do comentário, o post, a hora e um código que
-- não revela a pessoa (serve para não mandar duas DMs no mesmo post). Sem @, sem nome e sem
-- o texto do comentário. Tudo é apagado depois de 90 dias.

create table if not exists public.dm_ajustes (
  id boolean primary key default true check (id),
  ligado boolean not null default false,
  desde timestamptz,
  palavra text not null default 'BETA' check (palavra ~ '^[[:alnum:]]{2,20}$'),
  dm text not null check (length(trim(dm)) >= 1 and octet_length(dm) <= 1000),
  respostas text[] not null default '{}' check (cardinality(respostas) <= 5),
  ate date,
  conta text not null default '',
  conferido_em timestamptz,
  erro text not null default '',
  token_vence timestamptz
);
create table if not exists public.dm_posts (
  id text primary key,
  link text not null default '',
  titulo text not null default '',
  comentarios int not null default 0,
  visto_em timestamptz not null default now()
);
create table if not exists public.dm_envios (
  comentario text primary key,
  post text not null references public.dm_posts (id) on delete cascade,
  pessoa text not null,
  comentado_em timestamptz not null,
  situacao text not null default 'fila' check (situacao in ('fila', 'enviando', 'enviada', 'falhou', 'incerto')),
  tentativas int not null default 0,
  erro text not null default '',
  mudou_em timestamptz not null default now(),
  respondido_em timestamptz,
  unique (post, pessoa) -- uma DM por pessoa em cada post, mesmo que ela comente de novo
);
create index if not exists dm_envios_fila on public.dm_envios (comentado_em) where situacao in ('fila', 'enviando');

alter table public.dm_ajustes enable row level security;
alter table public.dm_posts enable row level security;
alter table public.dm_envios enable row level security;
revoke all on public.dm_ajustes, public.dm_posts, public.dm_envios from public, anon, authenticated;
-- Sem nenhuma regra de acesso: o app só chega aqui pelas funções abaixo, que conferem is_admin().

insert into public.dm_ajustes (dm, respostas, ate) values (
  E'Oi! Obrigado pelo interesse no AmigoFreela, o app que junta prazos, clientes e pagamentos de quem trabalha por conta própria.\n\nO beta é grátis até 31/01. Para pedir seu convite, é só preencher este formulário, leva 1 minuto:\nhttps://www.amigofreela.com.br/?ref=dm#beta\n\nAs vagas são limitadas e a gente libera aos poucos, com aviso por e-mail ou WhatsApp.\n\nE me conta por aqui: com o que você trabalha?',
  array[
    'Oi! O link para pedir seu convite do beta já está na sua DM. Se não aparecer, olha na pasta Solicitações.',
    'Mandamos na sua DM o link do beta. Se você ainda não segue a gente, a mensagem pode cair em Solicitações.',
    'Obrigado pelo interesse no AmigoFreela! Confere sua DM, o link para pedir o convite já está lá. Vale olhar também em Solicitações.'
  ],
  date '2027-01-31'
) on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'dm_senha') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'dm_senha', 'Senha que o relógio manda para a função dm');
  end if;
end;
$$;

-- ── Só o servidor (service_role) ─────────────────────────────────────────────
create or replace function public.dm_senha() returns text
language sql security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'dm_senha';
$$;

create or replace function public.dm_token() returns jsonb
language sql security definer set search_path = '' as $$
  select decrypted_secret::jsonb from vault.decrypted_secrets where name = 'dm_instagram';
$$;

create or replace function public.dm_guardar_token(p_token jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from vault.secrets where name = 'dm_instagram';
  if v_id is null then
    perform vault.create_secret(p_token::text, 'dm_instagram', 'Acesso ao Instagram, renovado pela função dm');
  else
    perform vault.update_secret(v_id, p_token::text);
  end if;
end;
$$;

-- Vale "ligado" só até o fim do dia combinado, no horário de São Paulo.
create or replace function public.dm_valendo() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select ligado and desde is not null
    and (ate is null or (now() at time zone 'America/Sao_Paulo')::date <= ate) from public.dm_ajustes), false);
$$;

create or replace function public.dm_config() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ligado', public.dm_valendo(), 'desde', desde, 'palavra', palavra) from public.dm_ajustes;
$$;

create or replace function public.dm_posts_vistos() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(id, comentarios), '{}'::jsonb) from public.dm_posts
  where visto_em > now() - interval '1 hour'; -- de hora em hora relê tudo, por garantia
$$;

create or replace function public.dm_registrar(p_post jsonb, p_pedidos jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into public.dm_posts (id, link, titulo, comentarios)
  values (p_post->>'id', coalesce(p_post->>'link', ''), coalesce(p_post->>'titulo', ''), (p_post->>'comentarios')::int)
  on conflict (id) do update set link = excluded.link, titulo = excluded.titulo, comentarios = excluded.comentarios, visto_em = now();
  insert into public.dm_envios (comentario, post, pessoa, comentado_em)
  select u.comentario, p_post->>'id', u.pessoa, u.quando
  from (select distinct on (x->>'pessoa') x->>'comentario' as comentario, x->>'pessoa' as pessoa, (x->>'quando')::timestamptz as quando
        from jsonb_array_elements(p_pedidos) x order by x->>'pessoa', (x->>'quando')::timestamptz desc) u
  where not exists (select 1 from public.dm_envios e where e.comentario = u.comentario)
  -- Quem já recebeu não recebe de novo. Se a DM anterior foi recusada pela Meta (não saiu), um
  -- comentário novo da pessoa vale como outra tentativa.
  on conflict (post, pessoa) do update set comentario = excluded.comentario, comentado_em = excluded.comentado_em,
    situacao = 'fila', tentativas = 0, erro = '', mudou_em = now()
    where dm_envios.situacao = 'falhou';
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Marca como "enviando" ANTES de mandar. O que ficar assim por mais de 10 minutos (a função
-- caiu no meio) vira "incerto" e não é mandado de novo: melhor faltar uma DM do que repetir.
create or replace function public.dm_reservar(p_limite int default 20)
returns table (comentario text, dm text, resposta text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  delete from public.dm_envios where comentado_em < now() - interval '90 days';
  delete from public.dm_posts p where p.visto_em < now() - interval '90 days'
    and not exists (select 1 from public.dm_envios e where e.post = p.id);
  update public.dm_envios set situacao = 'incerto', erro = 'O envio parou no meio', mudou_em = now()
    where situacao = 'enviando' and mudou_em < now() - interval '10 minutes';
  update public.dm_envios set situacao = 'falhou', erro = 'Passou dos 7 dias que a Meta permite', mudou_em = now()
    where situacao = 'fila' and comentado_em < now() - interval '7 days';
  if not public.dm_valendo() then return; end if;
  return query
  with vez as (
    select e.comentario from public.dm_envios e where e.situacao = 'fila'
    order by e.comentado_em limit p_limite for update skip locked
  ), marcados as (
    update public.dm_envios e set situacao = 'enviando', tentativas = e.tentativas + 1, mudou_em = now()
    from vez where e.comentario = vez.comentario
    returning e.comentario
  )
  select m.comentario, a.dm,
    case when cardinality(a.respostas) > 0
      then a.respostas[1 + (abs(hashtext(m.comentario)::bigint) % cardinality(a.respostas))::int] end
  from marcados m cross join public.dm_ajustes a;
end;
$$;

-- 'esperar': a Meta recusou por limite ou por acesso vencido, então nada saiu e dá para
-- tentar de novo, no máximo 5 vezes.
create or replace function public.dm_resultado(p_comentario text, p_situacao text, p_erro text default '') returns void
language sql security definer set search_path = '' as $$
  update public.dm_envios set
    situacao = case when p_situacao <> 'esperar' then p_situacao when tentativas < 5 then 'fila' else 'falhou' end,
    erro = left(coalesce(p_erro, ''), 300), mudou_em = now()
  where comentario = p_comentario and situacao = 'enviando';
$$;

create or replace function public.dm_respondido(p_comentario text) returns void
language sql security definer set search_path = '' as $$
  update public.dm_envios set respondido_em = now() where comentario = p_comentario;
$$;

create or replace function public.dm_estado(p_conta text, p_erro text, p_vence timestamptz) returns void
language sql security definer set search_path = '' as $$
  update public.dm_ajustes set conferido_em = now(), erro = left(coalesce(p_erro, ''), 300),
    conta = coalesce(nullif(p_conta, ''), conta), token_vence = coalesce(p_vence, token_vence) where id; -- o Supabase recusa update sem where
$$;

-- ── Painel (só quem administra) ──────────────────────────────────────────────
create or replace function public.dm_painel() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Só para administradores.'; end if;
  return (select jsonb_build_object(
    'ligado', a.ligado, 'valendo', public.dm_valendo(), 'desde', a.desde, 'palavra', a.palavra, 'dm', a.dm,
    'respostas', a.respostas, 'ate', a.ate, 'conta', a.conta, 'conferido_em', a.conferido_em, 'erro', a.erro, 'token_vence', a.token_vence,
    'cliques', (select coalesce(sum(total), 0) from public.site_eventos where origem = 'dm' and evento = 'visita'),
    'pedidos_beta', (select coalesce(sum(total), 0) from public.site_eventos where origem = 'dm' and evento = 'enviou'),
    'posts', (select coalesce(jsonb_agg(x order by x.ultimo desc), '[]'::jsonb) from (
      select p.id, p.link, p.titulo, max(e.comentado_em) as ultimo, count(*) as pedidos,
        count(*) filter (where e.situacao = 'enviada') as enviadas,
        count(*) filter (where e.situacao in ('fila', 'enviando')) as na_fila,
        count(*) filter (where e.situacao in ('falhou', 'incerto')) as falhas
      from public.dm_posts p join public.dm_envios e on e.post = p.id group by p.id) x),
    'falhas', (select coalesce(jsonb_agg(f), '[]'::jsonb) from (
      select e.comentario, e.situacao, e.erro, e.mudou_em, p.link, p.titulo from public.dm_envios e join public.dm_posts p on p.id = e.post
      where e.situacao in ('falhou', 'incerto') order by e.mudou_em desc limit 20) f)
  ) from public.dm_ajustes a);
end;
$$;

create or replace function public.dm_salvar(p_palavra text, p_dm text, p_respostas text[], p_ate date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Só para administradores.'; end if;
  update public.dm_ajustes set palavra = trim(p_palavra), dm = trim(p_dm), ate = p_ate,
    respostas = coalesce((select array_agg(trim(r) order by i) from unnest(p_respostas) with ordinality as t(r, i) where trim(r) <> ''), '{}')
  where id;
end;
$$;

-- Ao ligar, só valem os comentários dali em diante: quem comentou antes não recebe do nada.
-- A lista de posts vistos zera, para reler cada um na primeira rodada.
create or replace function public.dm_ligar(p_ligado boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Só para administradores.'; end if;
  update public.dm_ajustes set desde = case when p_ligado and not ligado then now() else desde end, ligado = p_ligado where id;
  update public.dm_posts set comentarios = 0 where comentarios <> 0;
  if not p_ligado then
    delete from public.dm_envios where situacao = 'fila';
  end if;
end;
$$;

-- Quando a Meta manda parar (limite ou acesso vencido), o resto do lote ainda não saiu: volta para a fila.
create or replace function public.dm_devolver(p_comentarios text[]) returns void
language sql security definer set search_path = '' as $$
  update public.dm_envios set situacao = 'fila', tentativas = greatest(tentativas - 1, 0), mudou_em = now()
  where situacao = 'enviando' and comentario = any (p_comentarios);
$$;

do $$
declare f text;
begin
  foreach f in array array['dm_senha()', 'dm_token()', 'dm_guardar_token(jsonb)', 'dm_valendo()', 'dm_config()', 'dm_posts_vistos()',
    'dm_registrar(jsonb, jsonb)', 'dm_reservar(int)', 'dm_resultado(text, text, text)', 'dm_respondido(text)', 'dm_estado(text, text, timestamptz)', 'dm_devolver(text[])'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
  foreach f in array array['dm_painel()', 'dm_salvar(text, text, text[], date)', 'dm_ligar(boolean)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
