-- v17: "Quanto vale a sua hora?" (modo opcional) e como o app fala com a pessoa.
-- Só acrescenta colunas. Nenhum dado existente é apagado ou alterado.
--
-- 1) profiles.tratamento: 'amigo', 'amiga' ou 'neutro' (null = não escolheu).
--    A pessoa escolhe no cadastro ou no Perfil; o app nunca deduz pelo nome.
-- 2) profiles.hora_c: respostas do questionário (custos, ganho, horas), se o modo está
--    ligado e se o convite já foi respondido. Cifrado no aparelho, como a meta.
-- 3) freelances.horas_c: quantas horas o trabalho levou, cifrado como o valor.
-- As regras de acesso por conta (RLS) das duas tabelas já valem para as colunas novas.

alter table public.profiles add column if not exists tratamento text;
alter table public.profiles drop constraint if exists profiles_tratamento_check;
alter table public.profiles add constraint profiles_tratamento_check
  check (tratamento is null or tratamento in ('amigo', 'amiga', 'neutro'));
grant update (tratamento) on public.profiles to authenticated;

alter table public.profiles add column if not exists hora_c text not null default '';
alter table public.profiles drop constraint if exists profiles_hora_c_check;
alter table public.profiles add constraint profiles_hora_c_check check (length(hora_c) <= 1000);
grant update (hora_c) on public.profiles to authenticated;

alter table public.freelances add column if not exists horas_c text not null default '';
alter table public.freelances drop constraint if exists freelances_horas_c_check;
alter table public.freelances add constraint freelances_horas_c_check check (length(horas_c) <= 200);
