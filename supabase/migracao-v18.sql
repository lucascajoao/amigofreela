-- v18: quem administra (tabela admins) troca de profissão sem limite, para testar os modos.
-- Para todas as outras contas nada muda: duas trocas livres; depois, uma a cada 15 dias.
-- O nome continua sem poder voltar a ficar vazio, para todo mundo.
-- Só troca o corpo da função do gatilho; nenhum dado é alterado.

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
    -- Só pergunta quem é aqui dentro, para não mexer nos outros updates.
    if not public.is_admin() then
      raise exception 'AMIGOFREELA_TROCA_PROFISSAO:%', to_char((old.profissao_trocada_em + interval '15 days') at time zone 'America/Sao_Paulo', 'YYYY-MM-DD');
    end if;
  end if;
  new.trocas_profissao := old.trocas_profissao + 1;
  new.profissao_trocada_em := now();
  return new;
end;
$$;
