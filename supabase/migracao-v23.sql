-- v23: pelo menos 3 dias entre um e-mail automático e outro para a mesma pessoa.
-- (A v21 está reservada para a agenda no calendário do celular, ainda não publicada.)
-- Vale para resumo, lembrete de lançar, conta parada e pedido de feedback. O aviso de prazo
-- continua sem espera, e os lembretes para criar a conta do beta não mudam.
-- Só troca duas funções: não apaga nem altera dado nenhum e não manda e-mail. Pode rodar de novo.
-- Já aplicada no Supabase em 28/12/2026, com o nome intervalo_minimo_emails_3_dias.
-- Atenção: rodar de novo a v13, a v15, a v16, a v20 ou a migracao-emails.sql desfaz esta regra.
-- Se precisar rodar alguma delas, rode esta depois.

-- Igual à da v16, com 3 dias desde o último e-mail (antes bastava não ter recebido nada hoje).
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
      and (a.ultimo_dia is null or a.ultimo_dia <= hoje - 3)
      and u.email is not null
  loop
    exit when n >= p_limite;
    continue when r.ultimo_auto is not null and r.ultimo_auto > now() - interval '3 days';
    v_id := null;
    if hoje - r.ultimo >= 3 then
      if (select count(*) from public.emails_auto_envios x
          where x.user_id = r.id and x.gatilho = 'parado'
            and (x.enviado_em at time zone 'America/Sao_Paulo')::date >= r.ultimo) < 10 then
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

-- Igual à da v20, com 3 dias desde o último e-mail para o resumo e o lembrete de lançar.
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
    -- Orçamento o cliente ainda não aprovou: a visita não gera aviso.
    if r.prazos then
      select coalesce(array_agg(f.id), '{}') into v_prazos
      from public.freelances f
      where f.user_id = r.user_id
        and (f.profissao is null or f.profissao = (select coalesce(pp.profissao, 'freela') from public.profiles pp where pp.id = r.user_id))
        and f.status not in ('Finalizado', 'Validação', 'Orçamento')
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
    elsif r.proximo_envio is not null and r.proximo_envio <= now()
      and (r.ultimo_dia is null or r.ultimo_dia <= hoje - 3) then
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
revoke execute on function public.pegar_emails_do_momento(int) from public, anon, authenticated;
grant execute on function public.pegar_emails_do_momento(int) to service_role;
