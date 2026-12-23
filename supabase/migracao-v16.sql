-- v16: lembretes para quem parou com 3, 7, 10, 13, 16 e 19 dias sem abrir o app.
-- Cada e-mail ligado vai uma vez por pausa (antes eram no máximo 3); o resto da
-- regra fica igual: nunca dois em menos de 3 dias, 9h às 20h, zera quando a pessoa volta.

-- Textos: o de 14 dias vira 13, e entram 10, 16 e 19 (o "último lembrete" passa para o de 19).
update public.emails_auto set nome = 'Parou há 13 dias', dias = 13, assunto = 'Seus trabalhos continuam guardados',
  corpo = E'Só passando para lembrar que está tudo lá no AmigoFreela do jeito que você deixou: prazos, clientes e o que falta receber.\n\nSe quiser retomar, uma atualização rápida já deixa tudo em dia. O beta segue grátis até 31/01.\n\nUm abraço,\nLucas',
  atualizado_em = now()
where gatilho = 'parado' and dias = 14 and nome = 'Parou há 14 dias';

insert into public.emails_auto (nome, gatilho, dias, assunto, corpo, botao)
select v.* from (values
  ('Parou há 10 dias', 'parado', 10, 'Um minuto para pôr os prazos em dia?',
   E'Às vezes a semana aperta e o app fica para depois, eu sei como é.\n\nSe entrou trabalho novo ou algum pagamento caiu, vale abrir o AmigoFreela e atualizar. Assim os avisos voltam a funcionar para você.\n\nUm abraço,\nLucas', 'Atualizar agora'),
  ('Parou há 16 dias', 'parado', 16, 'O que faria o AmigoFreela funcionar para você?',
   E'Estou construindo o AmigoFreela junto com quem está no beta, e a sua opinião conta muito.\n\nSe alguma coisa faltou ou atrapalhou, me conta pelo "Dar feedback" dentro do app. Leio tudo.\n\nUm abraço,\nLucas', 'Abrir o AmigoFreela'),
  ('Parou há 19 dias', 'parado', 19, 'Último lembrete por agora',
   E'Este é o último lembrete por agora, prometo.\n\nSe o app não encaixou na sua rotina, tudo bem. Se quiser voltar, ele continua aqui, e o beta segue grátis até 31/01.\n\nUm abraço,\nLucas', 'Abrir o AmigoFreela')
) as v(nome, gatilho, dias, assunto, corpo, botao)
where not exists (select 1 from public.emails_auto e where e.gatilho = 'parado' and e.dias = v.dias);

-- Função: sem o limite de 3 por pausa (cada e-mail ligado vai uma vez; teto de segurança de 10).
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
