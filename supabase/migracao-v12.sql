-- AmigoFreela v12 — a chave de cada conta fica no Supabase Vault e abre com o login.
-- Rodar depois da migracao-v11.sql (SQL Editor → New query → colar tudo → Run).
-- Pode rodar de novo sem estragar nada.
--
-- Os dados sensíveis continuam chegando já cifrados pelo aparelho ("c1:…").
-- A chave de cada conta (256 bits, sorteada no aparelho) é guardada no Vault,
-- que cifra os segredos com uma chave raiz mantida pelo Supabase fora do banco.
-- Só a própria conta, logada, recebe a sua chave (por estas funções).

-- Devolve a chave da conta logada (ou nada, se ainda não existe).
create or replace function public.minha_chave()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select s.decrypted_secret
  from vault.decrypted_secrets s
  where (select auth.uid()) is not null
    and s.name = 'amigofreela_conta_' || (select auth.uid())::text
  limit 1;
$$;

-- Guarda a chave da conta logada, só se ainda não houver uma (nunca troca).
-- Devolve a chave que vale (a nova, ou a que já existia).
create or replace function public.guardar_minha_chave(p_chave text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  existente text;
begin
  if uid is null then
    raise exception 'sem login' using errcode = '42501';
  end if;
  if p_chave is null or p_chave !~ '^[A-Za-z0-9+/]{43}=$' then
    raise exception 'chave inválida' using errcode = '22023';
  end if;
  select s.decrypted_secret into existente from vault.decrypted_secrets s
    where s.name = 'amigofreela_conta_' || uid::text limit 1;
  if existente is not null then
    return existente;
  end if;
  perform vault.create_secret(p_chave, 'amigofreela_conta_' || uid::text, 'Chave de dados de uma conta do AmigoFreela');
  return p_chave;
end;
$$;

revoke execute on function public.minha_chave() from public, anon;
revoke execute on function public.guardar_minha_chave(text) from public, anon;
grant execute on function public.minha_chave() to authenticated;
grant execute on function public.guardar_minha_chave(text) to authenticated;

-- Conta excluída: a chave some junto.
create or replace function public.apagar_chave_da_conta()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from vault.secrets where name = 'amigofreela_conta_' || old.id::text;
  return old;
end;
$$;
revoke execute on function public.apagar_chave_da_conta() from public, anon, authenticated;
drop trigger if exists apagar_chave_da_conta on auth.users;
create trigger apagar_chave_da_conta after delete on auth.users
  for each row execute procedure public.apagar_chave_da_conta();
