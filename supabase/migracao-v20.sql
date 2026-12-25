-- v20: etapas próprias para quem presta serviços.
-- Só passa a aceitar duas etapas novas em freelances.status ('Orçamento' e 'Marcado') e deixa
-- os avisos por e-mail de fora dos orçamentos. Nenhum dado existente é apagado ou alterado:
-- quem já tinha serviços continua na etapa em que estava.
-- As respostas de quem é da saúde ficam em profiles.termos (v14) e não precisam de migração.
-- Rodar ANTES de publicar o app novo; o app antigo não usa as etapas novas.

alter table public.freelances drop constraint if exists freelances_status_check;
alter table public.freelances add constraint freelances_status_check
  check (status in ('Orçamento', 'Marcado', 'Em processo', 'Validação', 'Ajustes', 'Finalizado'));

-- Igual à da v13, com 'Orçamento' entre as etapas sem prazo correndo.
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
