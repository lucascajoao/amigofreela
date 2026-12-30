-- Liga o relógio da DM do beta. Rodar UMA vez, depois da migracao-v24.sql, dos segredos
-- INSTAGRAM_TOKEN e INSTAGRAM_APP_SECRET e da função dm publicada.
-- O relógio sozinho não manda DM: o envio continua desligado até alguém ligar no Painel.
select vault.create_secret('https://jpgrtvdwxphmwxzqvpqb.supabase.co/functions/v1/dm', 'dm_url', 'Endereço da função dm')
where not exists (select 1 from vault.secrets where name = 'dm_url');

select cron.unschedule('dm') where exists (select 1 from cron.job where jobname = 'dm');
select cron.schedule('dm', '*/2 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'dm_url'),
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-agendador', (select decrypted_secret from vault.decrypted_secrets where name = 'dm_senha')),
    body := '{}'::jsonb,
    timeout_milliseconds := 110000
  );
$$);
-- Para desligar tudo: select cron.unschedule('dm');
