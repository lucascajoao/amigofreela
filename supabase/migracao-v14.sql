-- v14: nomes personalizados no app (Perfil → Nomes no app).
-- profiles.termos guarda, por profissão, a função na produção (autor, editor,
-- revisor, cotejo) e os nomes que a pessoa trocou. Ex.:
--   {"freela": {"funcao": "revisor", "nomes": {"cliente": "editora"}, "dispensou": true}}
-- Só muda como as coisas aparecem. Nenhum dado existente é alterado.
alter table public.profiles add column if not exists termos jsonb not null default '{}'::jsonb;
alter table public.profiles drop constraint if exists profiles_termos_check;
alter table public.profiles add constraint profiles_termos_check
  check (jsonb_typeof(termos) = 'object' and length(termos::text) <= 4000);
grant update (termos) on public.profiles to authenticated;
