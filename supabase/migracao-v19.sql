-- v19: horários que se repetem (aulas e atendimentos).
-- Só acrescenta três colunas, um índice e duas conferências. Nenhum dado existente é apagado ou alterado.
--
-- Cada aula continua sendo uma linha em freelances. Estas colunas ligam as que se repetem:
-- 1) serie_id: o horário fixo ("toda terça às 14h"). null = não se repete.
-- 2) serie_dia: o dia em que cairia pela regra, mesmo que tenha sido remarcada.
-- 3) serie_regra: de quanto em quanto tempo, até quando e a hora combinada. São datas e
--    horários, que já ficam sem cifrar (prazo e hora). Nome, valor e observações seguem cifrados.
-- As regras de acesso por conta (RLS) já valem para as colunas novas.
-- Rodar ANTES de publicar o app novo; o app antigo ignora as colunas.

alter table public.freelances add column if not exists serie_id uuid;
alter table public.freelances add column if not exists serie_dia date;
alter table public.freelances add column if not exists serie_regra jsonb;

alter table public.freelances drop constraint if exists freelances_serie_check;
alter table public.freelances add constraint freelances_serie_check
  check (serie_id is null or (serie_dia is not null and serie_regra is not null));
alter table public.freelances drop constraint if exists freelances_serie_regra_check;
alter table public.freelances add constraint freelances_serie_regra_check
  check (serie_regra is null or (
    jsonb_typeof(serie_regra) = 'object'
    and coalesce(serie_regra ->> 'cada', '') in ('semana', 'quinzena', 'mes')
    and length(serie_regra::text) <= 300
  ));

create index if not exists freelances_serie_idx on public.freelances (user_id, serie_id) where serie_id is not null;
