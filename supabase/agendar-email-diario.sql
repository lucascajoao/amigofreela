-- AmigoFreela — liga o relógio do e-mail diário (rodar UMA vez, depois de:
--   1. rodar migracao-email-diario.sql;
--   2. publicar a função email-diario;
--   3. cadastrar os segredos da função (ver README, "E-mail diário").
--
-- Troque os dois valores entre <> antes de rodar. O token tem que ser o mesmo
-- cadastrado na função como EMAIL_DIARIO_TOKEN.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('https://<ID-DO-PROJETO>.supabase.co/functions/v1/email-diario', 'email_diario_url', 'Endereço da função do e-mail diário');
select vault.create_secret('<TOKEN-DO-AGENDADOR>', 'email_diario_token', 'Senha que o agendador manda para a função');

-- A cada 15 minutos: a função manda o e-mail de quem já passou do horário sorteado.
select cron.unschedule('email-diario') where exists (select 1 from cron.job where jobname = 'email-diario');
select cron.schedule('email-diario', '*/15 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'email_diario_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-agendador', (select decrypted_secret from vault.decrypted_secrets where name = 'email_diario_token')
    ),
    body := '{}'::jsonb
  );
$$);

-- Para desligar tudo: select cron.unschedule('email-diario');
