-- AmigoFreela — liga o relógio dos e-mails automáticos. Rodar UMA vez, depois de:
--   1. rodar migracao-emails.sql;
--   2. cadastrar RESEND_API_KEY nos segredos das Edge Functions;
--   3. publicar a função emails.
-- Não precisa trocar nada: a senha do relógio já está no cofre (criada pela migração).

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Endereço da função (o mesmo projeto do app).
select vault.create_secret('https://jpgrtvdwxphmwxzqvpqb.supabase.co/functions/v1/emails', 'emails_url', 'Endereço da função emails')
where not exists (select 1 from vault.secrets where name = 'emails_url');

-- A cada 15 minutos: a função manda o que estiver na hora.
select cron.unschedule('emails') where exists (select 1 from cron.job where jobname = 'emails');
select cron.schedule('emails', '*/15 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'emails_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-agendador', (select decrypted_secret from vault.decrypted_secrets where name = 'emails_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$$);

-- Para desligar tudo: select cron.unschedule('emails');
--
-- Para receber um exemplo de cada e-mail no e-mail de quem administra (não precisa do relógio,
-- só da extensão pg_net, da migração, do segredo e da função publicada):
--   select net.http_post(
--     url := (select decrypted_secret from vault.decrypted_secrets where name = 'emails_url'),
--     headers := jsonb_build_object('Content-Type', 'application/json',
--       'x-agendador', (select decrypted_secret from vault.decrypted_secrets where name = 'emails_token')),
--     body := '{"exemplos": true}'::jsonb,
--     timeout_milliseconds := 120000);
