-- v13: regime fiscal (MEI ou outro), dados guardados por profissão e limite de trocas.
--
-- 1) profiles.regime: 'mei', 'simples', 'autonomo' ou 'outro' (null = ainda não respondeu).
-- 2) clients, freelances e notas ganham a coluna profissao. Cada linha pertence à
--    profissão em que foi criada; o app mostra só as da profissão atual, e as outras
--    ficam guardadas para quando a pessoa voltar. Um gatilho preenche a coluna na
--    inserção, então versões antigas do app continuam funcionando.
-- 3) Troca de profissão: as duas primeiras são livres; depois, uma a cada 15 dias.
--    O banco recusa a troca fora do prazo com AMIGOFREELA_TROCA_PROFISSAO.
--    A escolha do cadastro (quando o nome ainda está vazio) não conta; por isso o nome,
--    depois de preenchido, não pode voltar a ficar vazio (AMIGOFREELA_NOME_VAZIO).
-- 4) Os e-mails passam a olhar só os itens da profissão atual.
-- 5) profiles.meta_c: meta de recebimento do mês, cifrada no aparelho como os valores.

alter table public.profiles
  add column if not exists regime text,
  add column if not exists trocas_profissao smallint not null default 0,
  add column if not exists profissao_trocada_em timestamptz;
alter table public.profiles drop constraint if exists profiles_regime_check;
alter table public.profiles add constraint profiles_regime_check
  check (regime is null or regime in ('mei', 'simples', 'autonomo', 'outro'));
grant update (regime) on public.profiles to authenticated;

alter table public.profiles add column if not exists meta_c text not null default '';
alter table public.profiles drop constraint if exists profiles_meta_c_check;
alter table public.profiles add constraint profiles_meta_c_check check (length(meta_c) <= 500);
grant update (meta_c) on public.profiles to authenticated;

create or replace function public.controlar_troca_profissao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Sem esta regra, apagar o nome faria a próxima troca passar por "cadastro".
  if coalesce(old.nome, '') <> '' and coalesce(btrim(new.nome), '') = '' then
    raise exception 'AMIGOFREELA_NOME_VAZIO';
  end if;
  if new.profissao is not distinct from old.profissao then
    return new;
  end if;
  -- Primeira escolha (no cadastro, antes de ter nome) não conta como troca.
  if coalesce(old.nome, '') = '' then
    return new;
  end if;
  if old.trocas_profissao >= 2 and old.profissao_trocada_em > now() - interval '15 days' then
    raise exception 'AMIGOFREELA_TROCA_PROFISSAO:%', to_char((old.profissao_trocada_em + interval '15 days') at time zone 'America/Sao_Paulo', 'YYYY-MM-DD');
  end if;
  new.trocas_profissao := old.trocas_profissao + 1;
  new.profissao_trocada_em := now();
  return new;
end;
$$;

drop trigger if exists controlar_troca_profissao on public.profiles;
create trigger controlar_troca_profissao
  before update of profissao, nome on public.profiles
  for each row execute function public.controlar_troca_profissao();

alter table public.clients add column if not exists profissao text;
alter table public.freelances add column if not exists profissao text;
alter table public.notas add column if not exists profissao text;

-- O que já existe fica na profissão atual da pessoa.
update public.clients c set profissao = coalesce(p.profissao, 'freela')
  from public.profiles p where p.id = c.user_id and c.profissao is null;
update public.freelances f set profissao = coalesce(p.profissao, 'freela')
  from public.profiles p where p.id = f.user_id and f.profissao is null;
update public.notas n set profissao = coalesce(p.profissao, 'freela')
  from public.profiles p where p.id = n.user_id and n.profissao is null;

create or replace function public.profissao_da_linha()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.profissao is null then
    select coalesce(p.profissao, 'freela') into new.profissao from public.profiles p where p.id = new.user_id;
  end if;
  return new;
end;
$$;
revoke execute on function public.profissao_da_linha() from public, anon, authenticated;

drop trigger if exists profissao_da_linha on public.clients;
create trigger profissao_da_linha before insert on public.clients
  for each row execute function public.profissao_da_linha();
drop trigger if exists profissao_da_linha on public.freelances;
create trigger profissao_da_linha before insert on public.freelances
  for each row execute function public.profissao_da_linha();
drop trigger if exists profissao_da_linha on public.notas;
create trigger profissao_da_linha before insert on public.notas
  for each row execute function public.profissao_da_linha();

-- E-mails: só os itens da profissão atual.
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
        and (f.profissao is null or f.profissao = (select coalesce(pp.profissao, 'freela') from public.profiles pp where pp.id = r.user_id))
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
      from public.freelances f where f.user_id = r.user_id
        and (f.profissao is null or f.profissao = (select coalesce(pp.profissao, 'freela') from public.profiles pp where pp.id = r.user_id));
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
