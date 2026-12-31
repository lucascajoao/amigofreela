-- v21: agenda no calendário do celular (assinatura no Calendário do iPhone, no Google Agenda etc.).
-- Só cria uma tabela e duas funções. Nenhum dado existente é apagado ou alterado.
--
-- Cada pessoa liga no Perfil e recebe um endereço secreto. Quem abre esse endereço (o
-- calendário dela) recebe só dias, horários e uma palavra genérica ("Aula", "Ocupado").
-- Nome, cliente, valor e observações são cifrados no aparelho e nunca saem por aqui.
-- Sem linha nesta tabela = desligado, que é como todo mundo começa.
-- Desligar apaga a linha; trocar o endereço apaga e cria outra. O endereço antigo morre na hora.
-- Não depende da v20 em diante. Rodar ANTES de publicar a função "agenda" e o app novo.

create table if not exists public.agenda_assinaturas (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- 64 caracteres sorteados pelo banco (244 bits de acaso); o app não escolhe.
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  -- true: tudo aparece como "Ocupado". null: a pessoa não escolheu (vale "Ocupado" só para a saúde).
  discreta boolean,
  -- O app não guarda quanto dura cada horário: vale esta duração para todos.
  duracao smallint not null default 60 check (duracao between 15 and 240),
  -- Fuso do aparelho em que foi ligada: o horário anotado no app é o do relógio da pessoa.
  fuso text not null default 'America/Sao_Paulo' check (length(fuso) <= 60),
  criada_em timestamptz not null default now()
);

alter table public.agenda_assinaturas enable row level security;

drop policy if exists "agenda: ler a própria" on public.agenda_assinaturas;
create policy "agenda: ler a própria" on public.agenda_assinaturas
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "agenda: ligar a própria" on public.agenda_assinaturas;
create policy "agenda: ligar a própria" on public.agenda_assinaturas
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "agenda: ajustar a própria" on public.agenda_assinaturas;
create policy "agenda: ajustar a própria" on public.agenda_assinaturas
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "agenda: desligar a própria" on public.agenda_assinaturas;
create policy "agenda: desligar a própria" on public.agenda_assinaturas
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.agenda_assinaturas from anon, authenticated;
grant select (user_id, token, discreta, duracao, fuso) on public.agenda_assinaturas to authenticated;
grant insert (discreta, duracao, fuso) on public.agenda_assinaturas to authenticated;
grant update (discreta, duracao) on public.agenda_assinaturas to authenticated;
grant delete on public.agenda_assinaturas to authenticated;

-- Fuso que o banco não conhece vira o de São Paulo, para a agenda nunca quebrar.
create or replace function public.agenda_conferir_fuso()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new.fuso) then
    new.fuso := 'America/Sao_Paulo';
  end if;
  return new;
end;
$$;
revoke execute on function public.agenda_conferir_fuso() from public, anon, authenticated;
drop trigger if exists agenda_conferir_fuso on public.agenda_assinaturas;
create trigger agenda_conferir_fuso
  before insert on public.agenda_assinaturas
  for each row execute function public.agenda_conferir_fuso();

-- O que o calendário recebe. Usada só pela função "agenda" (chave service_role).
-- Devolve null quando o endereço não existe, foi trocado ou desligado.
-- Entra: o que é da profissão atual, de 60 dias atrás até um ano à frente.
-- Fica de fora: sem data; em Validação (com o cliente, prazo suspenso);
-- pacote mensal e parcelas; entrega já feita
-- (freelancer) e o que foi concluído antes do dia.
create or replace function public.agenda_do_endereco(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.agenda_assinaturas;
  v_prof text;
  v_termos jsonb;
  hoje date;
  v_itens jsonb;
begin
  select * into a from public.agenda_assinaturas x where x.token = p_token;
  if not found then
    return null;
  end if;
  select case when p.profissao = 'psicologia' then 'saude' else coalesce(p.profissao, 'freela') end, p.termos
    into v_prof, v_termos
    from public.profiles p where p.id = a.user_id;
  v_prof := coalesce(v_prof, 'freela');
  hoje := (now() at time zone a.fuso)::date;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', i.id,
      'dia', to_char(i.dia, 'YYYYMMDD'),
      'inicio', to_char(((i.dia + i.hora) at time zone a.fuso) at time zone 'UTC', 'YYYYMMDD"T"HH24MISS"Z"'),
      'status', i.status,
      'mudou', to_char(i.updated_at at time zone 'UTC', 'YYYYMMDD"T"HH24MISS"Z"')
    ) order by i.dia, i.hora nulls first, i.id), '[]'::jsonb)
    into v_itens
  from (
    select f.id, f.status, f.hora, f.updated_at,
           coalesce(case when f.status = 'Ajustes' then f.prazo_ajuste end, f.prazo) as dia
    from public.freelances f
    where f.user_id = a.user_id
      and (f.profissao is null or f.profissao = v_prof or (v_prof = 'saude' and f.profissao = 'psicologia'))
      and f.status <> 'Validação'
      -- Mês do pacote e parcela são só pagamentos, não horários nem entregas.
      and not coalesce(f.serie_regra ? 'pacote' or f.serie_regra ? 'parcela', false)
  ) i
  where i.dia between hoje - 60 and hoje + 366
    and not (i.status = 'Finalizado' and (v_prof = 'freela' or i.dia > hoje));

  return jsonb_build_object(
    'profissao', v_prof,
    'discreta', coalesce(a.discreta, v_prof = 'saude'),
    'duracao', a.duracao,
    'nomes', coalesce(v_termos -> v_prof -> 'nomes', '{}'::jsonb),
    'itens', v_itens);
end;
$$;
revoke execute on function public.agenda_do_endereco(text) from public, anon, authenticated;
grant execute on function public.agenda_do_endereco(text) to service_role;
