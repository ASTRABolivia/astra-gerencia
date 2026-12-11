-- =====================================================================
-- V3.5 (11 dic 2026)
--   1. Tareas: "Marcar como recibida". Quien recibe una tarea (responsable o participante)
--      confirma desde el correo o desde el portal; a quien la asignó le llega un aviso.
--   2. Eventos: todo el equipo los ve (y recibe un correo al crearse uno).
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

create table if not exists public.tarea_recibidos (
  tarea_id    uuid not null references public.tareas(id) on delete cascade,
  perfil_id   uuid not null references public.perfiles(id) on delete cascade,
  recibido_en timestamptz not null default now(),
  primary key (tarea_id, perfil_id)
);
create index if not exists tarea_recibidos_perfil_idx on public.tarea_recibidos (perfil_id);

alter table public.tarea_recibidos enable row level security;

-- Lo ve quien ve la tarea; cada persona marca solo lo suyo (el enlace del correo lo marca el servidor).
drop policy if exists tarea_recibidos_ver on public.tarea_recibidos;
create policy tarea_recibidos_ver on public.tarea_recibidos for select to authenticated using (puede_ver_tarea(tarea_id));
drop policy if exists tarea_recibidos_crear on public.tarea_recibidos;
create policy tarea_recibidos_crear on public.tarea_recibidos for insert to authenticated
  with check (perfil_id = auth.uid() and es_activo() and puede_ver_tarea(tarea_id));

grant select, insert on public.tarea_recibidos to authenticated;
grant all on public.tarea_recibidos to service_role;

-- 2. Eventos visibles para todo el equipo activo (solo lectura; editar y borrar no cambia).
drop policy if exists eventos_ver on public.eventos;
create policy eventos_ver on public.eventos for select to authenticated using (es_activo());

-- Comprobación: debe devolver 1 y true.
select
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'tarea_recibidos') as tabla_creada,
  (select qual like '%es_activo%' from pg_policies where tablename = 'eventos' and policyname = 'eventos_ver') as eventos_para_todos;
