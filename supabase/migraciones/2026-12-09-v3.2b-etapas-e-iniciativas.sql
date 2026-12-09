-- =====================================================================
-- V3.2 · Parte 2 (9 dic 2026):
--  · Las tareas de un proyecto de ARL se asignan a una de sus 5 etapas.
--  · Campañas (Marketing) y talleres o cursos (Academy): "iniciativas"
--    de cada área, a las que se vinculan sus tareas.
-- Se ejecuta UNA vez en Supabase → SQL Editor. Se puede repetir.
-- Es compatible con la versión publicada.
-- =====================================================================

-- ---------- 1. Etapa de la tarea dentro de su proyecto de ARL ----------
alter table public.tareas add column if not exists fase text;
alter table public.tareas drop constraint if exists tareas_fase_check;
alter table public.tareas add constraint tareas_fase_check
  check (fase is null or fase in ('investigar', 'disenar', 'construir', 'experimentar', 'innovar'));

-- ---------- 2. Iniciativas: campañas, talleres y cursos de cada área ----------
create table if not exists public.iniciativas (
  id           uuid primary key default gen_random_uuid(),
  area_id      uuid not null references public.areas(id) on delete cascade,
  tipo         text not null default 'campana' check (tipo in ('campana', 'taller', 'curso', 'otro')),
  nombre       text not null check (char_length(trim(nombre)) between 2 and 120),
  descripcion  text,
  estado       text not null default 'activa' check (estado in ('activa', 'terminada')),
  fecha_inicio date,
  fecha_fin    date,
  creado_por   uuid references public.perfiles(id) on delete set null,
  creado_en    timestamptz not null default now(),
  check (fecha_fin is null or fecha_inicio is null or fecha_fin >= fecha_inicio)
);
create index if not exists iniciativas_area_idx on public.iniciativas (area_id, estado);

alter table public.tareas add column if not exists iniciativa_id uuid references public.iniciativas(id) on delete set null;
create index if not exists tareas_iniciativa_idx on public.tareas (iniciativa_id);

-- Reglas de la tarea: el proyecto solo en ARL; sin proyecto no hay etapa;
-- la iniciativa debe ser de la misma área que la tarea.
create or replace function public.tarea_proyecto_arl() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.proyecto_id is not null and new.area_id is distinct from area_por_clave('arl') then
    raise exception 'Solo las tareas de ARL Investigación se pueden vincular a un proyecto.';
  end if;
  if new.proyecto_id is null then new.fase := null; end if;
  if new.iniciativa_id is not null
     and not exists (select 1 from iniciativas where id = new.iniciativa_id and area_id = new.area_id) then
    raise exception 'La campaña, taller o curso debe ser del área de la tarea.';
  end if;
  return new;
end $$;
drop trigger if exists tarea_proyecto_arl on public.tareas;
create trigger tarea_proyecto_arl before insert or update of proyecto_id, area_id, fase, iniciativa_id on public.tareas
  for each row execute function public.tarea_proyecto_arl();

-- Quien no es admin ni jefe del área solo puede cambiar estado y avance.
create or replace function public.proteger_tarea() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.actualizado_en := now();
  if auth.uid() is not null and not jefe_de(old.area_id) then
    if new.titulo is distinct from old.titulo
       or new.descripcion is distinct from old.descripcion
       or new.area_id is distinct from old.area_id
       or new.responsable_id is distinct from old.responsable_id
       or new.creado_por is distinct from old.creado_por
       or new.fecha_inicio is distinct from old.fecha_inicio
       or new.fecha_entrega is distinct from old.fecha_entrega
       or new.prioridad is distinct from old.prioridad
       or new.proyecto_id is distinct from old.proyecto_id
       or new.fase is distinct from old.fase
       or new.iniciativa_id is distinct from old.iniciativa_id then
      raise exception 'Solo puedes actualizar el estado y el avance de esta tarea.';
    end if;
  end if;
  return new;
end $$;

-- Las iniciativas las ve todo el área; las crea, edita y borra el jefe del área (o el admin).
alter table public.iniciativas enable row level security;
drop policy if exists iniciativas_ver on public.iniciativas;
create policy iniciativas_ver on public.iniciativas for select to authenticated using (en_area(area_id));
drop policy if exists iniciativas_crear on public.iniciativas;
create policy iniciativas_crear on public.iniciativas for insert to authenticated with check (jefe_de(area_id) and creado_por = auth.uid());
drop policy if exists iniciativas_editar on public.iniciativas;
create policy iniciativas_editar on public.iniciativas for update to authenticated using (jefe_de(area_id)) with check (jefe_de(area_id));
drop policy if exists iniciativas_borrar on public.iniciativas;
create policy iniciativas_borrar on public.iniciativas for delete to authenticated using (jefe_de(area_id));

grant select, insert, update, delete on public.iniciativas to authenticated;
grant all on public.iniciativas to service_role;

select
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'tareas'
     and column_name in ('fase', 'iniciativa_id')) as columnas_nuevas_en_tareas,
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'iniciativas') as tabla_iniciativas;
