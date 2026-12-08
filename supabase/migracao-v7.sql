-- AmigoFreela v7 — rodar UMA vez no projeto que já tem o schema.sql da v6
-- (SQL Editor → New query → colar tudo → Run). Pode rodar de novo sem estragar nada.
-- Acrescenta: profissão e foto no perfil, e notas fiscais/recibos agrupando projetos.

-- ── Perfil: profissão e foto ─────────────────────────────────────────────────
alter table public.profiles
  add column if not exists profissao text not null default 'freela',
  add column if not exists foto text not null default '';

alter table public.profiles drop constraint if exists profiles_profissao_check;
alter table public.profiles add constraint profiles_profissao_check
  check (profissao in ('freela', 'servicos', 'psicologia', 'aulas'));

-- Foto pequena (256 px, JPEG) guardada como texto data:image/jpeg;base64,…
alter table public.profiles drop constraint if exists profiles_foto_check;
alter table public.profiles add constraint profiles_foto_check
  check (foto = '' or (foto like 'data:image/jpeg;base64,%' and length(foto) <= 200000));

revoke update on public.profiles from authenticated;
grant update (nome, whatsapp, profissao, foto) on public.profiles to authenticated;

-- ── Notas fiscais e recibos ──────────────────────────────────────────────────
create table if not exists public.notas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo text not null default 'NFS-e' check (tipo in ('NFS-e', 'Receita Saúde', 'Recibo', 'Outro')),
  numero text not null default '' check (length(numero) <= 60),
  emitida_em date not null default current_date,
  client_id uuid references public.clients (id) on delete set null,
  obs text not null default '' check (length(obs) <= 2000),
  created_at timestamptz not null default now()
);

create index if not exists notas_user_id_idx on public.notas (user_id);
alter table public.notas enable row level security;

drop policy if exists "notas: ler as próprias" on public.notas;
create policy "notas: ler as próprias" on public.notas
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "notas: apagar as próprias" on public.notas;
create policy "notas: apagar as próprias" on public.notas
  for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "notas: criar as próprias" on public.notas;
create policy "notas: criar as próprias" on public.notas
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (client_id is null or exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid())))
  );

drop policy if exists "notas: editar as próprias" on public.notas;
create policy "notas: editar as próprias" on public.notas
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (client_id is null or exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid())))
  );

revoke all on public.notas from anon;

drop trigger if exists notas_limite on public.notas;
create trigger notas_limite before insert on public.notas
  for each row execute procedure public.limite_por_conta();

-- Cada projeto pode estar em uma nota.
alter table public.freelances
  add column if not exists nota_id uuid references public.notas (id) on delete set null;
create index if not exists freelances_nota_id_idx on public.freelances (nota_id);

-- Ao criar ou editar um projeto, o cliente e a nota vinculados também precisam ser do mesmo usuário.
drop policy if exists "projetos: criar os próprios" on public.freelances;
create policy "projetos: criar os próprios" on public.freelances
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (client_id is null or exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid())))
    and (nota_id is null or exists (select 1 from public.notas n where n.id = nota_id and n.user_id = (select auth.uid())))
  );

drop policy if exists "projetos: editar os próprios" on public.freelances;
create policy "projetos: editar os próprios" on public.freelances
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (client_id is null or exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid())))
    and (nota_id is null or exists (select 1 from public.notas n where n.id = nota_id and n.user_id = (select auth.uid())))
  );
