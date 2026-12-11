-- =====================================================================
--  Portal de Gerencia · ASTRA Bolivia
--  Base de datos y permisos para Supabase.
--  Cómo usarlo: Supabase → SQL Editor → New query → pegar todo → Run.
-- =====================================================================

-- ---------- Tipos ----------
create type public.rol as enum ('admin', 'jefe', 'miembro');
create type public.estado_tarea as enum ('pendiente', 'en_progreso', 'en_revision', 'completada', 'bloqueada');
create type public.prioridad as enum ('baja', 'media', 'alta');

-- ---------- Tablas ----------
create table public.areas (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null unique check (char_length(trim(nombre)) between 2 and 60),
  descripcion text,
  creado_por  uuid references auth.users(id) on delete set null,
  creado_en   timestamptz not null default now()
);

create table public.perfiles (
  id        uuid primary key references auth.users(id) on delete cascade,
  email     text not null,
  nombre    text not null default '',
  rol       public.rol not null default 'miembro',
  area_id   uuid references public.areas(id) on delete set null,
  -- Las cuentas nacen desactivadas: solo se activan al invitarlas desde el portal.
  activo    boolean not null default false,
  -- Obliga a cambiar la contraseña temporal en el primer ingreso.
  debe_cambiar_clave boolean not null default true,
  creado_en timestamptz not null default now()
);

create table public.ajustes (
  id int primary key default 1 check (id = 1),
  miembros_pueden_crear_areas boolean not null default false
);
insert into public.ajustes (id) values (1);

create table public.tareas (
  id             uuid primary key default gen_random_uuid(),
  titulo         text not null check (char_length(trim(titulo)) between 2 and 160),
  descripcion    text,
  area_id        uuid not null references public.areas(id) on delete restrict,
  responsable_id uuid references public.perfiles(id) on delete set null,
  creado_por     uuid references public.perfiles(id) on delete set null,
  fecha_inicio   date,
  fecha_entrega  date,
  estado         public.estado_tarea not null default 'pendiente',
  prioridad      public.prioridad not null default 'media',
  avance         int not null default 0 check (avance between 0 and 100),
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint fechas_validas check (fecha_entrega is null or fecha_inicio is null or fecha_entrega >= fecha_inicio)
);

create table public.notas (
  id        uuid primary key default gen_random_uuid(),
  tarea_id  uuid not null references public.tareas(id) on delete cascade,
  autor_id  uuid references public.perfiles(id) on delete set null,
  texto     text not null check (char_length(trim(texto)) between 1 and 4000),
  creado_en timestamptz not null default now()
);

create index tareas_area_idx        on public.tareas (area_id);
create index tareas_responsable_idx on public.tareas (responsable_id);
create index tareas_entrega_idx     on public.tareas (fecha_entrega);
create index notas_tarea_idx        on public.notas (tarea_id, creado_en);

-- ---------- Funciones de apoyo ----------
create or replace function public.mi_rol() returns public.rol
language sql stable security definer set search_path = public as $$
  select rol from perfiles where id = auth.uid() and activo
$$;

create or replace function public.mi_area() returns uuid
language sql stable security definer set search_path = public as $$
  select area_id from perfiles where id = auth.uid() and activo
$$;

create or replace function public.es_activo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and activo)
$$;

create or replace function public.puede_ver_tarea(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from tareas t
    where t.id = tid
      and (
        mi_rol() = 'admin'
        or t.responsable_id = auth.uid()
        or (mi_rol() = 'jefe' and t.area_id = mi_area())
      )
  )
$$;

-- Crea el perfil automáticamente cuando se agrega a alguien.
create or replace function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into perfiles (id, email, nombre)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'nombre', ''));
  return new;
end $$;

create trigger al_crear_usuario
  after insert on auth.users
  for each row execute function public.crear_perfil();

-- Solo un admin puede cambiar rol, área, estado activo o correo de un perfil.
-- (Las acciones del servidor y el SQL Editor no tienen usuario y pasan.)
create or replace function public.proteger_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and mi_rol() is distinct from 'admin' then
    if new.rol is distinct from old.rol
       or new.area_id is distinct from old.area_id
       or new.activo is distinct from old.activo
       or new.email is distinct from old.email
       or new.debe_cambiar_clave is distinct from old.debe_cambiar_clave then
      raise exception 'Solo un administrador puede cambiar rol, área o acceso.';
    end if;
  end if;
  return new;
end $$;

create trigger proteger_perfil
  before update on public.perfiles
  for each row execute function public.proteger_perfil();

-- Quien no es admin ni jefe del área solo puede cambiar estado y avance.
create or replace function public.proteger_tarea() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.actualizado_en := now();
  if auth.uid() is not null
     and not (mi_rol() = 'admin' or (mi_rol() = 'jefe' and old.area_id = mi_area())) then
    if new.titulo is distinct from old.titulo
       or new.descripcion is distinct from old.descripcion
       or new.area_id is distinct from old.area_id
       or new.responsable_id is distinct from old.responsable_id
       or new.creado_por is distinct from old.creado_por
       or new.fecha_inicio is distinct from old.fecha_inicio
       or new.fecha_entrega is distinct from old.fecha_entrega
       or new.prioridad is distinct from old.prioridad then
      raise exception 'Solo puedes actualizar el estado y el avance de esta tarea.';
    end if;
  end if;
  return new;
end $$;

create trigger proteger_tarea
  before update on public.tareas
  for each row execute function public.proteger_tarea();

-- ---------- Seguridad por filas (RLS) ----------
alter table public.areas    enable row level security;
alter table public.perfiles enable row level security;
alter table public.ajustes  enable row level security;
alter table public.tareas   enable row level security;
alter table public.notas    enable row level security;

-- Permisos de tabla. Los proyectos nuevos de Supabase ya no los dan solos:
-- sin esto el portal no puede leer el perfil y manda a "cuenta inactiva".
-- Quién ve o cambia cada fila lo siguen decidiendo las políticas RLS de abajo.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on public.areas, public.perfiles, public.ajustes, public.tareas, public.notas to authenticated;
grant all on public.areas, public.perfiles, public.ajustes, public.tareas, public.notas to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Áreas: todos las ven; crean admin, jefes y (si se activa) miembros; solo admin edita o borra.
create policy areas_ver on public.areas for select to authenticated using (es_activo());
create policy areas_crear on public.areas for insert to authenticated with check (
  creado_por = auth.uid() and (
    mi_rol() in ('admin', 'jefe')
    or (mi_rol() = 'miembro' and (select miembros_pueden_crear_areas from ajustes where id = 1))
  )
);
create policy areas_editar on public.areas for update to authenticated using (mi_rol() = 'admin');
create policy areas_borrar on public.areas for delete to authenticated using (mi_rol() = 'admin');

-- Perfiles: el equipo se ve entre sí; cada uno edita su nombre; el admin edita todo.
create policy perfiles_ver on public.perfiles for select to authenticated using (es_activo() or id = auth.uid());
create policy perfiles_editar_propio on public.perfiles for update to authenticated using (id = auth.uid());
create policy perfiles_editar_admin on public.perfiles for update to authenticated using (mi_rol() = 'admin');

-- Ajustes: todos leen; solo admin cambia.
create policy ajustes_ver on public.ajustes for select to authenticated using (es_activo());
create policy ajustes_editar on public.ajustes for update to authenticated using (mi_rol() = 'admin');

-- Tareas: admin ve todo; jefe ve su área; cada uno ve las que tiene asignadas.
create policy tareas_ver on public.tareas for select to authenticated using (
  mi_rol() = 'admin'
  or responsable_id = auth.uid()
  or (mi_rol() = 'jefe' and area_id = mi_area())
);
create policy tareas_crear on public.tareas for insert to authenticated with check (
  creado_por = auth.uid()
  and (mi_rol() = 'admin' or (mi_rol() = 'jefe' and area_id = mi_area()))
);
create policy tareas_editar on public.tareas for update to authenticated
  using (
    mi_rol() = 'admin'
    or responsable_id = auth.uid()
    or (mi_rol() = 'jefe' and area_id = mi_area())
  )
  with check (
    mi_rol() = 'admin'
    or responsable_id = auth.uid()
    or (mi_rol() = 'jefe' and area_id = mi_area())
  );
create policy tareas_borrar on public.tareas for delete to authenticated using (
  mi_rol() = 'admin' or (mi_rol() = 'jefe' and area_id = mi_area())
);

-- Notas: las ve y escribe quien puede ver la tarea; cada uno borra las suyas, el admin cualquiera.
create policy notas_ver on public.notas for select to authenticated using (puede_ver_tarea(tarea_id));
create policy notas_crear on public.notas for insert to authenticated with check (
  autor_id = auth.uid() and puede_ver_tarea(tarea_id)
);
create policy notas_borrar on public.notas for delete to authenticated using (
  autor_id = auth.uid() or mi_rol() = 'admin'
);

-- ---------- Áreas iniciales ----------
insert into public.areas (nombre, descripcion) values
  ('Marketing', 'Comunicación, redes y contenido'),
  ('Academy', 'Talleres, cursos y formación'),
  ('Investigación', 'Proyectos técnicos y científicos');


-- =====================================================================
-- V3 (9 dic 2026): copia de supabase/migraciones/2026-12-09-v3-areas-y-arl.sql
-- =====================================================================
-- =====================================================================
-- V3 · Parte 1: hasta 2 áreas por persona (con rol por área) y
--               herramientas de ARL Investigación.
-- Se ejecuta UNA vez en Supabase → SQL Editor.
-- No borra ni cambia tareas, notas ni personas: solo agrega.
-- Es compatible con la V2 mientras conviven (ver "Puente con la V2").
-- =====================================================================

-- ---------- 1. Clave fija para cada área (para saber qué pestaña mostrar) ----------
alter table public.areas add column if not exists clave text unique;
update public.areas set clave = 'marketing' where clave is null and lower(nombre) = 'marketing';
update public.areas set clave = 'academy'   where clave is null and lower(nombre) = 'academy';
update public.areas set clave = 'finanzas'  where clave is null and lower(nombre) = 'finanzas';
update public.areas set clave = 'arl'       where clave is null and lower(nombre) in ('arl investigación', 'arl investigacion', 'investigación', 'investigacion', 'arl');
insert into public.areas (nombre, descripcion, clave)
select 'ARL Investigación', 'Astra Rocket Lab: investigación, desarrollo e innovación en cohetería', 'arl'
where not exists (select 1 from public.areas where clave = 'arl');

-- ---------- 2. Personas en áreas (máximo 2), con rol en cada una ----------
create table if not exists public.miembros_area (
  perfil_id uuid not null references public.perfiles(id) on delete cascade,
  area_id   uuid not null references public.areas(id) on delete cascade,
  rol_area  text not null default 'miembro' check (rol_area in ('jefe', 'miembro')),
  creado_en timestamptz not null default now(),
  primary key (perfil_id, area_id)
);
create index if not exists miembros_area_area_idx on public.miembros_area (area_id);

create or replace function public.max_dos_areas() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from miembros_area where perfil_id = new.perfil_id and area_id <> new.area_id) >= 2 then
    raise exception 'Una persona puede estar como máximo en 2 áreas.';
  end if;
  return new;
end $$;
drop trigger if exists max_dos_areas on public.miembros_area;
create trigger max_dos_areas before insert or update on public.miembros_area
  for each row execute function public.max_dos_areas();

-- Se copian las áreas que cada persona ya tiene hoy (rol "jefe" o "miembro").
insert into public.miembros_area (perfil_id, area_id, rol_area)
select id, area_id, case when rol = 'jefe' then 'jefe' else 'miembro' end
from public.perfiles
where area_id is not null and rol in ('jefe', 'miembro')
on conflict do nothing;

-- ---------- 3. Funciones de permisos (devuelven falso si la cuenta está inactiva) ----------
create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(mi_rol() = 'admin', false)
$$;

-- ¿Pertenece a esta área? (el admin, a todas)
create or replace function public.en_area(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select es_admin() or (es_activo() and exists (
    select 1 from miembros_area where perfil_id = auth.uid() and area_id = a))
$$;

-- ¿Es jefe de esta área? (el admin, de todas)
create or replace function public.jefe_de(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select es_admin() or (es_activo() and exists (
    select 1 from miembros_area where perfil_id = auth.uid() and area_id = a and rol_area = 'jefe'))
$$;

-- ¿Es jefe de al menos un área?
create or replace function public.jefe_de_alguna() returns boolean
language sql stable security definer set search_path = public as $$
  select es_activo() and exists (select 1 from miembros_area where perfil_id = auth.uid() and rol_area = 'jefe')
$$;

create or replace function public.area_por_clave(c text) returns uuid
language sql stable security definer set search_path = public as $$
  select id from areas where clave = c
$$;

create or replace function public.puede_ver_tarea(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from tareas t
    where t.id = tid
      and (es_admin() or (es_activo() and t.responsable_id = auth.uid()) or jefe_de(t.area_id))
  )
$$;

-- ---------- 4. Políticas existentes, ahora por área (mismo comportamiento) ----------
drop policy if exists areas_crear on public.areas;
create policy areas_crear on public.areas for insert to authenticated with check (
  creado_por = auth.uid() and (
    es_admin() or jefe_de_alguna()
    or (es_activo() and (select miembros_pueden_crear_areas from ajustes where id = 1))
  )
);

drop policy if exists tareas_ver on public.tareas;
create policy tareas_ver on public.tareas for select to authenticated using (
  es_admin() or (es_activo() and responsable_id = auth.uid()) or jefe_de(area_id)
);
drop policy if exists tareas_crear on public.tareas;
create policy tareas_crear on public.tareas for insert to authenticated with check (
  creado_por = auth.uid() and jefe_de(area_id)
);
drop policy if exists tareas_editar on public.tareas;
create policy tareas_editar on public.tareas for update to authenticated
  using (es_admin() or (es_activo() and responsable_id = auth.uid()) or jefe_de(area_id))
  with check (es_admin() or (es_activo() and responsable_id = auth.uid()) or jefe_de(area_id));
drop policy if exists tareas_borrar on public.tareas;
create policy tareas_borrar on public.tareas for delete to authenticated using (jefe_de(area_id));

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
       or new.proyecto_id is distinct from old.proyecto_id then
      raise exception 'Solo puedes actualizar el estado y el avance de esta tarea.';
    end if;
  end if;
  return new;
end $$;

-- Quién está en qué área: lo ve todo el equipo; solo el admin lo cambia.
alter table public.miembros_area enable row level security;
drop policy if exists miembros_area_ver on public.miembros_area;
create policy miembros_area_ver on public.miembros_area for select to authenticated using (es_activo() or perfil_id = auth.uid());
drop policy if exists miembros_area_admin on public.miembros_area;
create policy miembros_area_admin on public.miembros_area for all to authenticated using (es_admin()) with check (es_admin());

-- ---------- 5. Puente con la V2 (se quita al publicar la V3) ----------
-- Mientras la V2 siga en el link oficial, cuando su página Equipo cambie el área o
-- el rol de alguien (columna perfiles.area_id), se refleja aquí. La V3 no usa esa columna.
create or replace function public.puente_v2_areas() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.area_id is not distinct from old.area_id and new.rol is not distinct from old.rol then
    return new;
  end if;
  if new.area_id is not null and new.rol in ('jefe', 'miembro') then
    delete from miembros_area where perfil_id = new.id;
    insert into miembros_area (perfil_id, area_id, rol_area)
    values (new.id, new.area_id, case when new.rol = 'jefe' then 'jefe' else 'miembro' end);
  elsif tg_op = 'UPDATE' and new.area_id is null and old.area_id is not null then
    delete from miembros_area where perfil_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists puente_v2_areas on public.perfiles;
create trigger puente_v2_areas after insert or update of rol, area_id on public.perfiles
  for each row execute function public.puente_v2_areas();

-- ---------- 6. ARL Investigación ----------
-- Proyectos: avanzan por las 5 etapas del enfoque de desarrollo de ARL.
create table if not exists public.arl_proyectos (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null check (char_length(trim(nombre)) between 2 and 120),
  descripcion    text,
  linea          text not null default 'experimental' check (linea in ('experimental', 'deportiva', 'motores', 'kits')),
  fase           text not null default 'investigar' check (fase in ('investigar', 'disenar', 'construir', 'experimentar', 'innovar')),
  estado         text not null default 'activo' check (estado in ('activo', 'pausado', 'terminado')),
  responsable_id uuid references public.perfiles(id) on delete set null,
  fecha_inicio   date,
  fecha_objetivo date,
  creado_por     uuid references public.perfiles(id) on delete set null,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  check (fecha_objetivo is null or fecha_inicio is null or fecha_objetivo >= fecha_inicio)
);

-- Las tareas de ARL se pueden vincular a un proyecto.
alter table public.tareas add column if not exists proyecto_id uuid references public.arl_proyectos(id) on delete set null;
create index if not exists tareas_proyecto_idx on public.tareas (proyecto_id);

create or replace function public.tarea_proyecto_arl() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.proyecto_id is not null and new.area_id is distinct from area_por_clave('arl') then
    raise exception 'Solo las tareas de ARL Investigación se pueden vincular a un proyecto.';
  end if;
  return new;
end $$;
drop trigger if exists tarea_proyecto_arl on public.tareas;
create trigger tarea_proyecto_arl before insert or update of proyecto_id, area_id on public.tareas
  for each row execute function public.tarea_proyecto_arl();

-- Componentes de cada cohete (nariz, cuerpo, aletas, motor...).
create table if not exists public.arl_componentes (
  id             uuid primary key default gen_random_uuid(),
  proyecto_id    uuid not null references public.arl_proyectos(id) on delete cascade,
  tipo           text not null check (tipo in ('nariz', 'cuerpo', 'aletas', 'motor', 'electronica', 'recuperacion', 'otro')),
  nombre         text not null check (char_length(trim(nombre)) between 1 and 120),
  estado         text not null default 'diseno' check (estado in ('diseno', 'construccion', 'pruebas', 'listo')),
  notas          text,
  creado_por     uuid references public.perfiles(id) on delete set null,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists arl_componentes_proyecto_idx on public.arl_componentes (proyecto_id);

-- Bitácora de pruebas de motor y lanzamientos.
create table if not exists public.arl_pruebas (
  id             uuid primary key default gen_random_uuid(),
  proyecto_id    uuid references public.arl_proyectos(id) on delete set null,
  tipo           text not null check (tipo in ('motor', 'estatica', 'lanzamiento', 'otra')),
  titulo         text not null check (char_length(trim(titulo)) between 2 and 160),
  fecha          date not null,
  lugar          text,
  altura_m       numeric(9,1) check (altura_m is null or altura_m >= 0),
  resultado      text not null check (resultado in ('exito', 'parcial', 'falla')),
  observaciones  text,
  registrado_por uuid references public.perfiles(id) on delete set null,
  creado_en      timestamptz not null default now()
);
create index if not exists arl_pruebas_fecha_idx on public.arl_pruebas (fecha desc);

-- Inventario de materiales, motores y piezas.
create table if not exists public.arl_materiales (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null check (char_length(trim(nombre)) between 2 and 120),
  categoria      text not null default 'material' check (categoria in ('material', 'motor', 'pieza', 'electronica', 'herramienta')),
  cantidad       numeric(12,2) not null default 0 check (cantidad >= 0),
  unidad         text not null default 'unidades' check (char_length(unidad) between 1 and 30),
  minimo         numeric(12,2) not null default 0 check (minimo >= 0),
  ubicacion      text,
  notas          text,
  actualizado_en timestamptz not null default now()
);

create or replace function public.tocar_actualizado() returns trigger
language plpgsql as $$
begin
  new.actualizado_en := now();
  return new;
end $$;
drop trigger if exists tocar_actualizado on public.arl_proyectos;
create trigger tocar_actualizado before update on public.arl_proyectos for each row execute function public.tocar_actualizado();
drop trigger if exists tocar_actualizado on public.arl_componentes;
create trigger tocar_actualizado before update on public.arl_componentes for each row execute function public.tocar_actualizado();
drop trigger if exists tocar_actualizado on public.arl_materiales;
create trigger tocar_actualizado before update on public.arl_materiales for each row execute function public.tocar_actualizado();

alter table public.arl_proyectos   enable row level security;
alter table public.arl_componentes enable row level security;
alter table public.arl_pruebas     enable row level security;
alter table public.arl_materiales  enable row level security;

-- Todo el equipo de ARL (y el admin) ve todo.
-- Proyectos: los crean, editan y borran el jefe de ARL y el admin.
-- Componentes e inventario: los agrega y actualiza cualquiera de ARL; borra el jefe.
-- Bitácora: cualquiera de ARL registra; edita o borra quien registró o el jefe.
drop policy if exists arl_proyectos_ver on public.arl_proyectos;
create policy arl_proyectos_ver on public.arl_proyectos for select to authenticated using (en_area(area_por_clave('arl')));
drop policy if exists arl_proyectos_crear on public.arl_proyectos;
create policy arl_proyectos_crear on public.arl_proyectos for insert to authenticated with check (jefe_de(area_por_clave('arl')) and creado_por = auth.uid());
drop policy if exists arl_proyectos_editar on public.arl_proyectos;
create policy arl_proyectos_editar on public.arl_proyectos for update to authenticated using (jefe_de(area_por_clave('arl'))) with check (jefe_de(area_por_clave('arl')));
drop policy if exists arl_proyectos_borrar on public.arl_proyectos;
create policy arl_proyectos_borrar on public.arl_proyectos for delete to authenticated using (jefe_de(area_por_clave('arl')));

drop policy if exists arl_componentes_ver on public.arl_componentes;
create policy arl_componentes_ver on public.arl_componentes for select to authenticated using (en_area(area_por_clave('arl')));
drop policy if exists arl_componentes_crear on public.arl_componentes;
create policy arl_componentes_crear on public.arl_componentes for insert to authenticated with check (en_area(area_por_clave('arl')) and creado_por = auth.uid());
drop policy if exists arl_componentes_editar on public.arl_componentes;
create policy arl_componentes_editar on public.arl_componentes for update to authenticated using (en_area(area_por_clave('arl'))) with check (en_area(area_por_clave('arl')));
drop policy if exists arl_componentes_borrar on public.arl_componentes;
create policy arl_componentes_borrar on public.arl_componentes for delete to authenticated using (jefe_de(area_por_clave('arl')));

drop policy if exists arl_pruebas_ver on public.arl_pruebas;
create policy arl_pruebas_ver on public.arl_pruebas for select to authenticated using (en_area(area_por_clave('arl')));
drop policy if exists arl_pruebas_crear on public.arl_pruebas;
create policy arl_pruebas_crear on public.arl_pruebas for insert to authenticated with check (en_area(area_por_clave('arl')) and registrado_por = auth.uid());
drop policy if exists arl_pruebas_editar on public.arl_pruebas;
create policy arl_pruebas_editar on public.arl_pruebas for update to authenticated
  using (en_area(area_por_clave('arl')) and (registrado_por = auth.uid() or jefe_de(area_por_clave('arl'))))
  with check (en_area(area_por_clave('arl')));
drop policy if exists arl_pruebas_borrar on public.arl_pruebas;
create policy arl_pruebas_borrar on public.arl_pruebas for delete to authenticated
  using (en_area(area_por_clave('arl')) and (registrado_por = auth.uid() or jefe_de(area_por_clave('arl'))));

drop policy if exists arl_materiales_ver on public.arl_materiales;
create policy arl_materiales_ver on public.arl_materiales for select to authenticated using (en_area(area_por_clave('arl')));
drop policy if exists arl_materiales_crear on public.arl_materiales;
create policy arl_materiales_crear on public.arl_materiales for insert to authenticated with check (en_area(area_por_clave('arl')));
drop policy if exists arl_materiales_editar on public.arl_materiales;
create policy arl_materiales_editar on public.arl_materiales for update to authenticated using (en_area(area_por_clave('arl'))) with check (en_area(area_por_clave('arl')));
drop policy if exists arl_materiales_borrar on public.arl_materiales;
create policy arl_materiales_borrar on public.arl_materiales for delete to authenticated using (jefe_de(area_por_clave('arl')));

-- ---------- 7. Permisos de tabla (este proyecto no los da solo) ----------
grant select, insert, update, delete on public.miembros_area, public.arl_proyectos, public.arl_componentes, public.arl_pruebas, public.arl_materiales to authenticated;
grant all on public.miembros_area, public.arl_proyectos, public.arl_componentes, public.arl_pruebas, public.arl_materiales to service_role;

select
  (select count(*) from public.miembros_area) as asignaciones_copiadas,
  (select string_agg(nombre || '=' || coalesce(clave, '?'), ', ') from public.areas) as areas;


-- =====================================================================
-- V3 publicación (9 dic 2026): copia de supabase/migraciones/2026-12-09-v3-publicacion.sql
-- =====================================================================
-- =====================================================================
-- V3 · Publicación (9 dic 2026). Se ejecuta UNA vez, justo antes de
-- publicar la V3 en el link oficial. Requiere la migración
-- 2026-12-09-v3-areas-y-arl.sql ya aplicada.
-- =====================================================================

-- 1. Inventario de ARL: ¿el material tiene factura?
alter table public.arl_materiales add column if not exists factura text not null default 'sin'
  check (factura in ('con', 'sin'));

-- 2. Se quita el puente con la V2 (la V3 guarda las áreas solo en miembros_area).
drop trigger if exists puente_v2_areas on public.perfiles;
drop function if exists public.puente_v2_areas();

-- 3. El rol "jefe" ahora es por área (miembros_area). En perfiles queda admin o miembro,
--    y la columna area_id de la V2 ya no se usa.
update public.perfiles set rol = 'miembro' where rol = 'jefe';
update public.perfiles set area_id = null where area_id is not null;



-- =====================================================================
-- V3.1 Finanzas (9 dic 2026): copia de supabase/migraciones/2026-12-09-v3.1-finanzas.sql
-- =====================================================================
-- =====================================================================
-- V3.1 · Finanzas: ingresos y gastos, presupuesto por área, solicitudes de
--        fondos, cobros y pagos pendientes, y presupuesto del OAS (FESA).
-- Se ejecuta UNA vez en Supabase → SQL Editor. Solo agrega; no cambia nada existente.
-- Todo en bolivianos (Bs).
--
-- Quién ve qué:
--   · Finanzas (cualquiera del área) y el admin ven todos los montos.
--   · Las demás personas solo ven sus propias solicitudes y el presupuesto de sus áreas.
--   · Aprobar o rechazar solicitudes: jefe de Finanzas y admin.
-- =====================================================================

-- ---------- Permisos de Finanzas ----------
create or replace function public.es_finanzas() returns boolean
language sql stable security definer set search_path = public as $$
  select en_area(area_por_clave('finanzas'))
$$;

create or replace function public.jefe_finanzas() returns boolean
language sql stable security definer set search_path = public as $$
  select jefe_de(area_por_clave('finanzas'))
$$;

-- ---------- OAS: presupuesto fijo que paga FESA ----------
create table if not exists public.oas_periodos (
  id           uuid primary key default gen_random_uuid(),
  nombre       text not null check (char_length(trim(nombre)) between 2 and 80),
  fuente       text not null default 'FESA' check (char_length(trim(fuente)) between 1 and 80),
  monto        numeric(12,2) not null default 8880.80 check (monto >= 0),
  fecha_inicio date,
  fecha_fin    date,
  notas        text,
  creado_por   uuid references public.perfiles(id) on delete set null,
  creado_en    timestamptz not null default now(),
  check (fecha_fin is null or fecha_inicio is null or fecha_fin >= fecha_inicio)
);

-- ---------- Solicitudes de fondos (compras y reembolsos) ----------
create table if not exists public.fin_solicitudes (
  id             uuid primary key default gen_random_uuid(),
  solicitante_id uuid not null references public.perfiles(id) on delete cascade,
  area_id        uuid references public.areas(id) on delete set null,
  tipo           text not null default 'compra' check (tipo in ('compra', 'reembolso', 'adelanto')),
  concepto       text not null check (char_length(trim(concepto)) between 2 and 160),
  detalle        text,
  monto          numeric(12,2) not null check (monto > 0),
  factura        text not null default 'sin' check (factura in ('con', 'sin')),
  fecha_necesaria date,
  estado         text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada', 'pagada')),
  comentario     text,
  revisado_por   uuid references public.perfiles(id) on delete set null,
  revisado_en    timestamptz,
  pagado_en      timestamptz,
  creado_en      timestamptz not null default now()
);
create index if not exists fin_solicitudes_estado_idx on public.fin_solicitudes (estado, creado_en desc);
create index if not exists fin_solicitudes_solicitante_idx on public.fin_solicitudes (solicitante_id);

-- ---------- Cobros y pagos pendientes ----------
create table if not exists public.fin_pendientes (
  id           uuid primary key default gen_random_uuid(),
  tipo         text not null check (tipo in ('cobrar', 'pagar')),
  contraparte  text not null check (char_length(trim(contraparte)) between 2 and 120),
  concepto     text not null check (char_length(trim(concepto)) between 2 and 160),
  monto        numeric(12,2) not null check (monto > 0),
  fecha_limite date,
  area_id      uuid references public.areas(id) on delete set null,
  estado       text not null default 'pendiente' check (estado in ('pendiente', 'hecho')),
  notas        text,
  creado_por   uuid references public.perfiles(id) on delete set null,
  creado_en    timestamptz not null default now(),
  resuelto_en  timestamptz
);
create index if not exists fin_pendientes_estado_idx on public.fin_pendientes (estado, fecha_limite);

-- ---------- Movimientos: cada ingreso o gasto ----------
-- caja 'astra' = dinero de ASTRA; caja 'oas' = gastos del presupuesto FESA del observatorio.
create table if not exists public.fin_movimientos (
  id             uuid primary key default gen_random_uuid(),
  caja           text not null default 'astra' check (caja in ('astra', 'oas')),
  tipo           text not null check (tipo in ('ingreso', 'gasto')),
  monto          numeric(12,2) not null check (monto > 0),
  fecha          date not null,
  concepto       text not null check (char_length(trim(concepto)) between 2 and 160),
  categoria      text not null default 'otro' check (char_length(categoria) between 1 and 40),
  area_id        uuid references public.areas(id) on delete set null,
  factura        text not null default 'sin' check (factura in ('con', 'sin')),
  nro_factura    text check (nro_factura is null or char_length(nro_factura) <= 40),
  metodo         text not null default 'efectivo' check (metodo in ('efectivo', 'transferencia', 'qr', 'tarjeta', 'otro')),
  notas          text,
  oas_periodo_id uuid references public.oas_periodos(id) on delete restrict,
  solicitud_id   uuid unique references public.fin_solicitudes(id) on delete set null,
  pendiente_id   uuid unique references public.fin_pendientes(id) on delete set null,
  registrado_por uuid references public.perfiles(id) on delete set null,
  creado_en      timestamptz not null default now(),
  check ((caja = 'astra' and oas_periodo_id is null) or (caja = 'oas' and oas_periodo_id is not null and tipo = 'gasto'))
);
create index if not exists fin_movimientos_fecha_idx on public.fin_movimientos (caja, fecha desc);
create index if not exists fin_movimientos_area_idx on public.fin_movimientos (area_id, fecha);
create index if not exists fin_movimientos_oas_idx on public.fin_movimientos (oas_periodo_id);

-- ---------- Presupuesto anual por área ----------
create table if not exists public.fin_presupuestos (
  id             uuid primary key default gen_random_uuid(),
  area_id        uuid not null references public.areas(id) on delete cascade,
  anio           int not null check (anio between 2020 and 2100),
  monto          numeric(12,2) not null check (monto >= 0),
  notas          text,
  actualizado_en timestamptz not null default now(),
  unique (area_id, anio)
);
drop trigger if exists tocar_actualizado on public.fin_presupuestos;
create trigger tocar_actualizado before update on public.fin_presupuestos for each row execute function public.tocar_actualizado();

-- Lo gastado por un área en un año (para que cada área vea su presupuesto sin ver los movimientos).
create or replace function public.fin_gastado(a uuid, an int) returns numeric
language sql stable security definer set search_path = public as $$
  select case when es_finanzas() or en_area(a) then
    coalesce((select sum(monto) from fin_movimientos
              where caja = 'astra' and tipo = 'gasto' and area_id = a
                and fecha >= make_date(an, 1, 1) and fecha < make_date(an + 1, 1, 1)), 0)
  end
$$;

-- ---------- Reglas de las solicitudes ----------
-- · Quien la pidió puede corregirla o borrarla mientras está pendiente.
-- · Aprobar / rechazar / reabrir: jefe de Finanzas o admin.
-- · Marcar como pagada (solo si está aprobada): cualquiera de Finanzas.
create or replace function public.proteger_solicitud() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.solicitante_id is distinct from old.solicitante_id then
    raise exception 'No se puede cambiar quién hizo la solicitud.';
  end if;
  if new.estado is distinct from old.estado then
    if new.estado in ('aprobada', 'rechazada') then
      if not jefe_finanzas() then raise exception 'Solo el jefe de Finanzas puede aprobar o rechazar.'; end if;
      if old.estado <> 'pendiente' then raise exception 'Esta solicitud ya fue revisada.'; end if;
      new.revisado_por := auth.uid();
      new.revisado_en := now();
    elsif new.estado = 'pagada' then
      if not es_finanzas() then raise exception 'Solo Finanzas marca una solicitud como pagada.'; end if;
      if old.estado <> 'aprobada' then raise exception 'Solo se pagan solicitudes aprobadas.'; end if;
      new.pagado_en := now();
    elsif new.estado = 'pendiente' then
      if not jefe_finanzas() then raise exception 'Solo el jefe de Finanzas puede reabrir una solicitud.'; end if;
      new.revisado_por := null; new.revisado_en := null; new.pagado_en := null;
    end if;
  elsif not es_finanzas() then
    if old.estado <> 'pendiente' then raise exception 'Ya no puedes cambiar esta solicitud.'; end if;
    if new.comentario is distinct from old.comentario or new.revisado_por is distinct from old.revisado_por
       or new.revisado_en is distinct from old.revisado_en or new.pagado_en is distinct from old.pagado_en then
      raise exception 'Esos datos los completa Finanzas.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists proteger_solicitud on public.fin_solicitudes;
create trigger proteger_solicitud before update on public.fin_solicitudes
  for each row execute function public.proteger_solicitud();

-- ---------- Seguridad (RLS) ----------
alter table public.oas_periodos     enable row level security;
alter table public.fin_solicitudes  enable row level security;
alter table public.fin_pendientes   enable row level security;
alter table public.fin_movimientos  enable row level security;
alter table public.fin_presupuestos enable row level security;

-- Movimientos y cobros/pagos: todo Finanzas ve, registra y corrige; borra el jefe.
drop policy if exists fin_movimientos_ver on public.fin_movimientos;
create policy fin_movimientos_ver on public.fin_movimientos for select to authenticated using (es_finanzas());
drop policy if exists fin_movimientos_crear on public.fin_movimientos;
create policy fin_movimientos_crear on public.fin_movimientos for insert to authenticated with check (es_finanzas() and registrado_por = auth.uid());
drop policy if exists fin_movimientos_editar on public.fin_movimientos;
create policy fin_movimientos_editar on public.fin_movimientos for update to authenticated using (es_finanzas()) with check (es_finanzas());
drop policy if exists fin_movimientos_borrar on public.fin_movimientos;
create policy fin_movimientos_borrar on public.fin_movimientos for delete to authenticated using (jefe_finanzas());

drop policy if exists fin_pendientes_ver on public.fin_pendientes;
create policy fin_pendientes_ver on public.fin_pendientes for select to authenticated using (es_finanzas());
drop policy if exists fin_pendientes_crear on public.fin_pendientes;
create policy fin_pendientes_crear on public.fin_pendientes for insert to authenticated with check (es_finanzas() and creado_por = auth.uid());
drop policy if exists fin_pendientes_editar on public.fin_pendientes;
create policy fin_pendientes_editar on public.fin_pendientes for update to authenticated using (es_finanzas()) with check (es_finanzas());
drop policy if exists fin_pendientes_borrar on public.fin_pendientes;
create policy fin_pendientes_borrar on public.fin_pendientes for delete to authenticated using (jefe_finanzas());

-- Presupuestos: Finanzas ve todos; cada área ve el suyo. Los fija el jefe de Finanzas.
drop policy if exists fin_presupuestos_ver on public.fin_presupuestos;
create policy fin_presupuestos_ver on public.fin_presupuestos for select to authenticated using (es_finanzas() or en_area(area_id));
drop policy if exists fin_presupuestos_crear on public.fin_presupuestos;
create policy fin_presupuestos_crear on public.fin_presupuestos for insert to authenticated with check (jefe_finanzas());
drop policy if exists fin_presupuestos_editar on public.fin_presupuestos;
create policy fin_presupuestos_editar on public.fin_presupuestos for update to authenticated using (jefe_finanzas()) with check (jefe_finanzas());
drop policy if exists fin_presupuestos_borrar on public.fin_presupuestos;
create policy fin_presupuestos_borrar on public.fin_presupuestos for delete to authenticated using (jefe_finanzas());

-- OAS: Finanzas ve; el jefe de Finanzas crea y cambia los periodos.
drop policy if exists oas_periodos_ver on public.oas_periodos;
create policy oas_periodos_ver on public.oas_periodos for select to authenticated using (es_finanzas());
drop policy if exists oas_periodos_crear on public.oas_periodos;
create policy oas_periodos_crear on public.oas_periodos for insert to authenticated with check (jefe_finanzas() and creado_por = auth.uid());
drop policy if exists oas_periodos_editar on public.oas_periodos;
create policy oas_periodos_editar on public.oas_periodos for update to authenticated using (jefe_finanzas()) with check (jefe_finanzas());
drop policy if exists oas_periodos_borrar on public.oas_periodos;
create policy oas_periodos_borrar on public.oas_periodos for delete to authenticated using (jefe_finanzas());

-- Solicitudes: cada persona ve y hace las suyas (de sus áreas); Finanzas ve todas.
drop policy if exists fin_solicitudes_ver on public.fin_solicitudes;
create policy fin_solicitudes_ver on public.fin_solicitudes for select to authenticated using (
  es_finanzas() or (es_activo() and solicitante_id = auth.uid())
);
drop policy if exists fin_solicitudes_crear on public.fin_solicitudes;
create policy fin_solicitudes_crear on public.fin_solicitudes for insert to authenticated with check (
  es_activo() and solicitante_id = auth.uid() and estado = 'pendiente'
  and revisado_por is null and comentario is null
  and (area_id is null or en_area(area_id))
);
drop policy if exists fin_solicitudes_editar on public.fin_solicitudes;
create policy fin_solicitudes_editar on public.fin_solicitudes for update to authenticated
  using (es_finanzas() or (es_activo() and solicitante_id = auth.uid()))
  with check (es_finanzas() or (es_activo() and solicitante_id = auth.uid() and (area_id is null or en_area(area_id))));
drop policy if exists fin_solicitudes_borrar on public.fin_solicitudes;
create policy fin_solicitudes_borrar on public.fin_solicitudes for delete to authenticated using (
  jefe_finanzas() or (es_activo() and solicitante_id = auth.uid() and estado = 'pendiente')
);

-- ---------- Permisos de tabla (este proyecto no los da solo) ----------
grant select, insert, update, delete on public.oas_periodos, public.fin_solicitudes, public.fin_pendientes, public.fin_movimientos, public.fin_presupuestos to authenticated;
grant all on public.oas_periodos, public.fin_solicitudes, public.fin_pendientes, public.fin_movimientos, public.fin_presupuestos to service_role;



-- =====================================================================
-- Ajuste V3.1 (9 dic 2026): copia de supabase/migraciones/2026-12-09-v3.1.1-presupuesto-jefes.sql
-- =====================================================================
-- =====================================================================
-- V3.1 · Ajuste (9 dic 2026): el presupuesto de cada área lo ven solo
-- Finanzas, el admin y los JEFES de esa área (ya no los miembros).
-- Se ejecuta UNA vez en Supabase → SQL Editor. Se puede repetir.
-- =====================================================================

drop policy if exists fin_presupuestos_ver on public.fin_presupuestos;
create policy fin_presupuestos_ver on public.fin_presupuestos for select to authenticated using (
  es_finanzas() or jefe_de(area_id)
);

create or replace function public.fin_gastado(a uuid, an int) returns numeric
language sql stable security definer set search_path = public as $$
  select case when es_finanzas() or jefe_de(a) then
    coalesce((select sum(monto) from fin_movimientos
              where caja = 'astra' and tipo = 'gasto' and area_id = a
                and fecha >= make_date(an, 1, 1) and fecha < make_date(an + 1, 1, 1)), 0)
  end
$$;



-- =====================================================================
-- V3.2 (9 dic 2026): copia de supabase/migraciones/2026-12-09-v3.2-participantes-y-entidades.sql
-- =====================================================================
-- =====================================================================
-- V3.2 (9 dic 2026): participantes (Responsable 2, 3… / Apoyo 1, 2…) en
-- tareas, proyectos y pruebas de ARL; y Finanzas por entidad:
-- ASTRA, OAS y Patiño, cada una con sus ingresos y gastos, presupuestos,
-- solicitudes y cobros/pagos, más giros internos entre ellas.
-- Se ejecuta UNA vez en Supabase → SQL Editor. Se puede repetir.
-- Es compatible con la versión publicada (no rompe nada mientras se prueba).
-- =====================================================================

-- ---------- 1. Participantes ----------
-- El responsable principal (Responsable 1) sigue en responsable_id de cada tabla.
-- Aquí van los demás: grado 'responsable' (nivel 2, 3…) o 'apoyo' (nivel 1, 2…).

create table if not exists public.tarea_participantes (
  tarea_id  uuid not null references public.tareas(id) on delete cascade,
  perfil_id uuid not null references public.perfiles(id) on delete cascade,
  grado     text not null check (grado in ('responsable', 'apoyo')),
  nivel     smallint not null check (nivel between 1 and 20),
  creado_en timestamptz not null default now(),
  primary key (tarea_id, perfil_id),
  check (grado = 'apoyo' or nivel >= 2)
);
create index if not exists tarea_participantes_perfil_idx on public.tarea_participantes (perfil_id);

create table if not exists public.arl_proyecto_participantes (
  proyecto_id uuid not null references public.arl_proyectos(id) on delete cascade,
  perfil_id   uuid not null references public.perfiles(id) on delete cascade,
  grado       text not null check (grado in ('responsable', 'apoyo')),
  nivel       smallint not null check (nivel between 1 and 20),
  creado_en   timestamptz not null default now(),
  primary key (proyecto_id, perfil_id),
  check (grado = 'apoyo' or nivel >= 2)
);

-- Las pruebas ahora tienen responsable (antes solo "quién registró").
alter table public.arl_pruebas add column if not exists responsable_id uuid references public.perfiles(id) on delete set null;

create table if not exists public.arl_prueba_participantes (
  prueba_id uuid not null references public.arl_pruebas(id) on delete cascade,
  perfil_id uuid not null references public.perfiles(id) on delete cascade,
  grado     text not null check (grado in ('responsable', 'apoyo')),
  nivel     smallint not null check (nivel between 1 and 20),
  creado_en timestamptz not null default now(),
  primary key (prueba_id, perfil_id),
  check (grado = 'apoyo' or nivel >= 2)
);

-- ¿Participa la persona en esta tarea? (sin pasar por RLS, para evitar ciclos)
create or replace function public.participa_en_tarea(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select es_activo() and exists (select 1 from tarea_participantes where tarea_id = tid and perfil_id = auth.uid())
$$;

-- ¿Puede editar la tarea completa? (jefe de su área o admin)
create or replace function public.gestiona_tarea(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select jefe_de(area_id) from tareas where id = tid), false)
$$;

-- ¿Puede editar esta prueba? (quien la registró o el jefe de ARL)
create or replace function public.gestiona_prueba(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select en_area(area_por_clave('arl')) and coalesce(
    (select registrado_por = auth.uid() or jefe_de(area_por_clave('arl')) from arl_pruebas where id = pid), false)
$$;

create or replace function public.puede_ver_tarea(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from tareas t
    where t.id = tid
      and (es_admin() or (es_activo() and t.responsable_id = auth.uid()) or jefe_de(t.area_id) or participa_en_tarea(t.id))
  )
$$;

-- Los participantes ven la tarea, dejan notas y actualizan estado y avance
-- (el trigger proteger_tarea sigue impidiendo que cambien lo demás).
drop policy if exists tareas_ver on public.tareas;
create policy tareas_ver on public.tareas for select to authenticated using (
  es_admin() or (es_activo() and responsable_id = auth.uid()) or jefe_de(area_id) or participa_en_tarea(id)
);
drop policy if exists tareas_editar on public.tareas;
create policy tareas_editar on public.tareas for update to authenticated
  using (es_admin() or (es_activo() and responsable_id = auth.uid()) or jefe_de(area_id) or participa_en_tarea(id))
  with check (es_admin() or (es_activo() and responsable_id = auth.uid()) or jefe_de(area_id) or participa_en_tarea(id));

alter table public.tarea_participantes        enable row level security;
alter table public.arl_proyecto_participantes enable row level security;
alter table public.arl_prueba_participantes   enable row level security;

drop policy if exists tarea_participantes_ver on public.tarea_participantes;
create policy tarea_participantes_ver on public.tarea_participantes for select to authenticated using (puede_ver_tarea(tarea_id));
drop policy if exists tarea_participantes_gestionar on public.tarea_participantes;
create policy tarea_participantes_gestionar on public.tarea_participantes for all to authenticated
  using (gestiona_tarea(tarea_id)) with check (gestiona_tarea(tarea_id));

drop policy if exists arl_proyecto_participantes_ver on public.arl_proyecto_participantes;
create policy arl_proyecto_participantes_ver on public.arl_proyecto_participantes for select to authenticated using (en_area(area_por_clave('arl')));
drop policy if exists arl_proyecto_participantes_gestionar on public.arl_proyecto_participantes;
create policy arl_proyecto_participantes_gestionar on public.arl_proyecto_participantes for all to authenticated
  using (jefe_de(area_por_clave('arl'))) with check (jefe_de(area_por_clave('arl')));

drop policy if exists arl_prueba_participantes_ver on public.arl_prueba_participantes;
create policy arl_prueba_participantes_ver on public.arl_prueba_participantes for select to authenticated using (en_area(area_por_clave('arl')));
drop policy if exists arl_prueba_participantes_gestionar on public.arl_prueba_participantes;
create policy arl_prueba_participantes_gestionar on public.arl_prueba_participantes for all to authenticated
  using (gestiona_prueba(prueba_id)) with check (gestiona_prueba(prueba_id));

grant select, insert, update, delete on public.tarea_participantes, public.arl_proyecto_participantes, public.arl_prueba_participantes to authenticated;
grant all on public.tarea_participantes, public.arl_proyecto_participantes, public.arl_prueba_participantes to service_role;

-- ---------- 2. Finanzas por entidad: ASTRA, OAS y Patiño ----------
-- La columna "caja" indica la entidad: 'astra', 'oas' o 'patino'.

-- Movimientos: el OAS ahora también registra ingresos (por ejemplo el aporte de FESA),
-- y el periodo FESA queda solo como referencia (ya no es obligatorio).
alter table public.fin_movimientos drop constraint if exists fin_movimientos_check;
alter table public.fin_movimientos drop constraint if exists fin_movimientos_caja_check;
alter table public.fin_movimientos add constraint fin_movimientos_caja_check check (caja in ('astra', 'oas', 'patino'));

-- Giros internos: un gasto en una entidad y un ingreso en otra, unidos por giro_id.
alter table public.fin_movimientos add column if not exists giro_id uuid;
alter table public.fin_movimientos drop constraint if exists fin_movimientos_giro_check;
alter table public.fin_movimientos add constraint fin_movimientos_giro_check check ((categoria = 'giro') = (giro_id is not null));
create index if not exists fin_movimientos_giro_idx on public.fin_movimientos (giro_id);

alter table public.fin_solicitudes add column if not exists caja text not null default 'astra';
alter table public.fin_solicitudes drop constraint if exists fin_solicitudes_caja_check;
alter table public.fin_solicitudes add constraint fin_solicitudes_caja_check check (caja in ('astra', 'oas', 'patino'));

alter table public.fin_pendientes add column if not exists caja text not null default 'astra';
alter table public.fin_pendientes drop constraint if exists fin_pendientes_caja_check;
alter table public.fin_pendientes add constraint fin_pendientes_caja_check check (caja in ('astra', 'oas', 'patino'));

-- Presupuestos: uno por entidad, área y año.
-- (El candado viejo "uno por área y año" se quita al publicar: 2026-12-09-v3.2-publicacion.sql)
alter table public.fin_presupuestos add column if not exists caja text not null default 'astra';
alter table public.fin_presupuestos drop constraint if exists fin_presupuestos_caja_check;
alter table public.fin_presupuestos add constraint fin_presupuestos_caja_check check (caja in ('astra', 'oas', 'patino'));
create unique index if not exists fin_presupuestos_caja_area_anio_key on public.fin_presupuestos (caja, area_id, anio);

-- Lo gastado por un área en una entidad y un año (lo ven Finanzas, el admin y los jefes del área).
create or replace function public.fin_gastado(c text, a uuid, an int) returns numeric
language sql stable security definer set search_path = public as $$
  select case when es_finanzas() or jefe_de(a) then
    coalesce((select sum(monto) from fin_movimientos
              where caja = c and tipo = 'gasto' and area_id = a
                and fecha >= make_date(an, 1, 1) and fecha < make_date(an + 1, 1, 1)), 0)
  end
$$;
grant execute on function public.fin_gastado(text, uuid, int) to authenticated;

-- Registra un giro interno de una entidad a otra (los dos movimientos juntos, o ninguno).
create or replace function public.fin_registrar_giro(origen text, destino text, monto numeric, fecha date, concepto text, metodo text default 'transferencia')
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  g uuid := gen_random_uuid();
  nombres constant jsonb := '{"astra": "ASTRA", "oas": "OAS", "patino": "Patiño"}';
begin
  if origen = destino then raise exception 'El giro debe ser entre dos entidades distintas.'; end if;
  if nombres ->> origen is null or nombres ->> destino is null then raise exception 'Entidad no válida.'; end if;
  insert into fin_movimientos (caja, tipo, monto, fecha, concepto, categoria, giro_id, metodo, factura, registrado_por) values
    (origen,  'gasto',   monto, fecha, left('Giro a ' || (nombres ->> destino) || ': ' || trim(concepto), 160),   'giro', g, metodo, 'sin', auth.uid()),
    (destino, 'ingreso', monto, fecha, left('Giro desde ' || (nombres ->> origen) || ': ' || trim(concepto), 160), 'giro', g, metodo, 'sin', auth.uid());
  return g;
end $$;
grant execute on function public.fin_registrar_giro(text, text, numeric, date, text, text) to authenticated;



-- =====================================================================
-- V3.2 parte 2 (9 dic 2026): copia de supabase/migraciones/2026-12-09-v3.2b-etapas-e-iniciativas.sql
-- =====================================================================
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



-- =====================================================================
-- V3.3 (10 dic 2026): copia de supabase/migraciones/2026-12-10-v3.3-marketing.sql
-- =====================================================================
-- =====================================================================
-- V3.3 (10 dic 2026): Marketing y Comunicación + Eventos de todas las áreas.
--  · Roles del equipo de Marketing (producción audiovisual, diseño gráfico,
--    edición de video, gestión de redes).
--  · Eventos: cada área carga los suyos; Marketing los ve todos.
--  · Campañas con pilar, área que promocionan, aliado y evento.
--  · Publicaciones (gráficas, videos cortos y largos) con visto bueno del jefe.
--  · Sesiones de grabación con sus reels y guiones (aprobados por el jefe).
-- Se ejecuta UNA vez en Supabase → SQL Editor. Se puede repetir.
-- Es compatible con la versión publicada (solo agrega).
-- =====================================================================

-- ---------- Roles del equipo de Marketing ----------
create table if not exists public.mkt_roles (
  perfil_id uuid not null references public.perfiles(id) on delete cascade,
  rol       text not null check (rol in ('produccion_audiovisual', 'diseno_grafico', 'edicion_video', 'gestion_redes')),
  primary key (perfil_id, rol)
);

-- ¿Es jefe de Marketing (o admin)?
create or replace function public.mkt_jefe() returns boolean
language sql stable security definer set search_path = public as $$
  select jefe_de(area_por_clave('marketing'))
$$;

-- ¿Tiene este rol dentro de Marketing?
create or replace function public.mkt_tiene_rol(r text) returns boolean
language sql stable security definer set search_path = public as $$
  select en_area(area_por_clave('marketing'))
     and exists (select 1 from mkt_roles where perfil_id = auth.uid() and rol = r)
$$;

-- Las sesiones de grabación las ven el jefe, producción audiovisual y gestión de redes.
create or replace function public.mkt_ve_grabaciones() returns boolean
language sql stable security definer set search_path = public as $$
  select mkt_jefe() or mkt_tiene_rol('produccion_audiovisual') or mkt_tiene_rol('gestion_redes')
$$;

-- ---------- Eventos (de cualquier área) ----------
create table if not exists public.eventos (
  id          uuid primary key default gen_random_uuid(),
  area_id     uuid not null references public.areas(id) on delete cascade,
  titulo      text not null check (char_length(trim(titulo)) between 2 and 140),
  tipo        text not null default 'otro'
              check (tipo in ('taller', 'curso', 'certificados', 'observacion', 'lanzamiento', 'feria', 'visita', 'otro')),
  fecha       date not null,
  hora        time,
  fecha_fin   date,
  lugar       text,
  descripcion text,
  creado_por  uuid references public.perfiles(id) on delete set null,
  creado_en   timestamptz not null default now(),
  check (fecha_fin is null or fecha_fin >= fecha)
);
create index if not exists eventos_fecha_idx on public.eventos (fecha);

-- ---------- Campañas: pilar, área que promocionan, aliado y evento ----------
alter table public.iniciativas add column if not exists pilar text;
alter table public.iniciativas drop constraint if exists iniciativas_pilar_check;
alter table public.iniciativas add constraint iniciativas_pilar_check
  check (pilar is null or pilar in ('divulgacion', 'promocion', 'educacion', 'fidelizacion'));
alter table public.iniciativas add column if not exists promociona text;
alter table public.iniciativas drop constraint if exists iniciativas_promociona_check;
alter table public.iniciativas add constraint iniciativas_promociona_check
  check (promociona is null or promociona in ('academy', 'arl', 'oas', 'astra_world', 'institucional'));
alter table public.iniciativas add column if not exists aliado text;
alter table public.iniciativas add column if not exists evento_id uuid references public.eventos(id) on delete set null;

-- ---------- Sesiones de grabación y sus reels ----------
create table if not exists public.mkt_grabaciones (
  id          uuid primary key default gen_random_uuid(),
  titulo      text not null check (char_length(trim(titulo)) between 2 and 120),
  fecha       date not null,
  hora        time,
  lugar       text,
  notas       text,
  productor_id uuid references public.perfiles(id) on delete set null,
  creado_por  uuid references public.perfiles(id) on delete set null,
  creado_en   timestamptz not null default now()
);

create table if not exists public.mkt_grabacion_videos (
  id            uuid primary key default gen_random_uuid(),
  grabacion_id  uuid not null references public.mkt_grabaciones(id) on delete cascade,
  orden         smallint not null default 1,
  titulo        text not null check (char_length(trim(titulo)) between 2 and 160),
  descripcion   text,
  guion         text,
  estado_guion  text not null default 'pendiente' check (estado_guion in ('pendiente', 'revision', 'cambios', 'aprobado')),
  nota_revision text,
  grabado       boolean not null default false,
  editado       boolean not null default false,
  actualizado_en timestamptz not null default now()
);
create index if not exists mkt_grabacion_videos_idx on public.mkt_grabacion_videos (grabacion_id, orden);

-- ---------- Publicaciones (piezas de contenido) ----------
create table if not exists public.mkt_piezas (
  id             uuid primary key default gen_random_uuid(),
  titulo         text not null check (char_length(trim(titulo)) between 2 and 160),
  formato        text not null check (formato in ('grafica', 'video_corto', 'video_largo')),
  pilar          text not null check (pilar in ('divulgacion', 'promocion', 'educacion', 'fidelizacion')),
  promociona     text check (promociona is null or promociona in ('academy', 'arl', 'oas', 'astra_world', 'institucional')),
  aliado         text,
  redes          text[] not null default '{}'
                 check (redes <@ array['instagram', 'facebook', 'tiktok', 'youtube', 'linkedin', 'wa_estados', 'wa_grupos']),
  iniciativa_id  uuid references public.iniciativas(id) on delete set null,
  evento_id      uuid references public.eventos(id) on delete set null,
  momento        text check (momento is null or momento in ('antes', 'durante', 'despues')),
  fecha          date,
  hora           time,
  estado         text not null default 'idea'
                 check (estado in ('idea', 'produccion', 'revision', 'cambios', 'aprobado', 'programado', 'publicado')),
  responsable_id uuid references public.perfiles(id) on delete set null,
  copy           text,
  nota_revision  text,
  link           text,
  video_id       uuid references public.mkt_grabacion_videos(id) on delete set null,
  aprobado_por   uuid references public.perfiles(id) on delete set null,
  aprobado_en    timestamptz,
  creado_por     uuid references public.perfiles(id) on delete set null,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists mkt_piezas_fecha_idx on public.mkt_piezas (fecha);
create index if not exists mkt_piezas_responsable_idx on public.mkt_piezas (responsable_id);

-- Quien no es jefe de Marketing solo mueve la pieza por su flujo:
--   idea / producción / cambios → producción o "para visto bueno";
--   aprobada → programada → publicada (y puede poner el link y el texto).
-- El visto bueno (aprobar o pedir cambios) es solo del jefe o del admin.
create or replace function public.proteger_pieza() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.actualizado_en := now();
  if new.estado in ('aprobado', 'programado', 'publicado') and old.estado not in ('aprobado', 'programado', 'publicado') then
    new.aprobado_por := coalesce(auth.uid(), new.aprobado_por);
    new.aprobado_en := now();
  end if;
  -- Si viene de borrar un evento, campaña o reel (la base pone el vínculo en vacío), se permite.
  if auth.uid() is null or mkt_jefe() or pg_trigger_depth() > 1 then return new; end if;
  if new.titulo is distinct from old.titulo or new.formato is distinct from old.formato
     or new.pilar is distinct from old.pilar or new.promociona is distinct from old.promociona
     or new.aliado is distinct from old.aliado or new.redes is distinct from old.redes
     or new.iniciativa_id is distinct from old.iniciativa_id or new.evento_id is distinct from old.evento_id
     or new.momento is distinct from old.momento or new.fecha is distinct from old.fecha
     or new.responsable_id is distinct from old.responsable_id or new.nota_revision is distinct from old.nota_revision
     or new.video_id is distinct from old.video_id or new.creado_por is distinct from old.creado_por then
    raise exception 'Solo el jefe de Marketing puede cambiar los datos de la publicación.';
  end if;
  if new.estado is distinct from old.estado and not (
       (old.estado in ('idea', 'produccion', 'cambios') and new.estado in ('produccion', 'revision'))
    or (old.estado = 'aprobado' and new.estado in ('programado', 'publicado'))
    or (old.estado = 'programado' and new.estado in ('aprobado', 'publicado'))
  ) then
    raise exception 'Ese cambio de estado necesita el visto bueno del jefe de Marketing.';
  end if;
  if old.estado = 'aprobado' or old.estado = 'programado' or old.estado = 'publicado' then
    new.aprobado_por := old.aprobado_por;
    new.aprobado_en := old.aprobado_en;
  end if;
  return new;
end $$;
drop trigger if exists proteger_pieza on public.mkt_piezas;
create trigger proteger_pieza before update on public.mkt_piezas for each row execute function public.proteger_pieza();

-- El productor escribe los guiones y los manda a aprobación; el jefe aprueba o pide cambios.
create or replace function public.proteger_video() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.actualizado_en := now();
  if auth.uid() is null or mkt_jefe() then return new; end if;
  if new.grabacion_id is distinct from old.grabacion_id or new.orden is distinct from old.orden
     or new.titulo is distinct from old.titulo or new.descripcion is distinct from old.descripcion
     or new.nota_revision is distinct from old.nota_revision then
    raise exception 'Solo el jefe de Marketing puede cambiar el reel.';
  end if;
  if new.guion is distinct from old.guion and old.estado_guion not in ('pendiente', 'cambios') then
    raise exception 'El guion ya está en revisión o aprobado.';
  end if;
  if new.estado_guion is distinct from old.estado_guion and not (
       old.estado_guion in ('pendiente', 'cambios') and new.estado_guion = 'revision'
       and char_length(trim(coalesce(new.guion, ''))) > 0
  ) then
    raise exception 'El visto bueno del guion es del jefe de Marketing.';
  end if;
  return new;
end $$;
drop trigger if exists proteger_video on public.mkt_grabacion_videos;
create trigger proteger_video before update on public.mkt_grabacion_videos for each row execute function public.proteger_video();

-- ---------- Seguridad por filas (RLS) ----------
alter table public.mkt_roles            enable row level security;
alter table public.eventos              enable row level security;
alter table public.mkt_grabaciones      enable row level security;
alter table public.mkt_grabacion_videos enable row level security;
alter table public.mkt_piezas           enable row level security;

drop policy if exists mkt_roles_ver on public.mkt_roles;
create policy mkt_roles_ver on public.mkt_roles for select to authenticated using (en_area(area_por_clave('marketing')));
drop policy if exists mkt_roles_gestionar on public.mkt_roles;
create policy mkt_roles_gestionar on public.mkt_roles for all to authenticated using (mkt_jefe()) with check (mkt_jefe());

-- Eventos: los ve su área y Marketing; los carga cualquiera del área; edita o borra quien lo cargó o el jefe del área.
drop policy if exists eventos_ver on public.eventos;
create policy eventos_ver on public.eventos for select to authenticated
  using (en_area(area_id) or en_area(area_por_clave('marketing')));
drop policy if exists eventos_crear on public.eventos;
create policy eventos_crear on public.eventos for insert to authenticated
  with check (en_area(area_id) and creado_por = auth.uid());
drop policy if exists eventos_editar on public.eventos;
create policy eventos_editar on public.eventos for update to authenticated
  using (en_area(area_id) and (creado_por = auth.uid() or jefe_de(area_id)))
  with check (en_area(area_id) and (creado_por = auth.uid() or jefe_de(area_id)));
drop policy if exists eventos_borrar on public.eventos;
create policy eventos_borrar on public.eventos for delete to authenticated
  using (en_area(area_id) and (creado_por = auth.uid() or jefe_de(area_id)));

drop policy if exists mkt_grabaciones_ver on public.mkt_grabaciones;
create policy mkt_grabaciones_ver on public.mkt_grabaciones for select to authenticated using (mkt_ve_grabaciones());
drop policy if exists mkt_grabaciones_gestionar on public.mkt_grabaciones;
create policy mkt_grabaciones_gestionar on public.mkt_grabaciones for all to authenticated using (mkt_jefe()) with check (mkt_jefe());

drop policy if exists mkt_videos_ver on public.mkt_grabacion_videos;
create policy mkt_videos_ver on public.mkt_grabacion_videos for select to authenticated using (mkt_ve_grabaciones());
drop policy if exists mkt_videos_crear on public.mkt_grabacion_videos;
create policy mkt_videos_crear on public.mkt_grabacion_videos for insert to authenticated with check (mkt_jefe());
drop policy if exists mkt_videos_borrar on public.mkt_grabacion_videos;
create policy mkt_videos_borrar on public.mkt_grabacion_videos for delete to authenticated using (mkt_jefe());
drop policy if exists mkt_videos_editar on public.mkt_grabacion_videos;
create policy mkt_videos_editar on public.mkt_grabacion_videos for update to authenticated
  using (mkt_jefe() or mkt_tiene_rol('produccion_audiovisual'))
  with check (mkt_jefe() or mkt_tiene_rol('produccion_audiovisual'));

drop policy if exists mkt_piezas_ver on public.mkt_piezas;
create policy mkt_piezas_ver on public.mkt_piezas for select to authenticated using (en_area(area_por_clave('marketing')));
drop policy if exists mkt_piezas_crear on public.mkt_piezas;
create policy mkt_piezas_crear on public.mkt_piezas for insert to authenticated with check (mkt_jefe() and creado_por = auth.uid());
drop policy if exists mkt_piezas_borrar on public.mkt_piezas;
create policy mkt_piezas_borrar on public.mkt_piezas for delete to authenticated using (mkt_jefe());
drop policy if exists mkt_piezas_editar on public.mkt_piezas;
create policy mkt_piezas_editar on public.mkt_piezas for update to authenticated
  using (mkt_jefe() or (en_area(area_por_clave('marketing')) and (responsable_id = auth.uid() or mkt_tiene_rol('gestion_redes'))))
  with check (mkt_jefe() or (en_area(area_por_clave('marketing')) and (responsable_id = auth.uid() or mkt_tiene_rol('gestion_redes'))));

grant select, insert, update, delete on public.mkt_roles, public.eventos, public.mkt_grabaciones,
  public.mkt_grabacion_videos, public.mkt_piezas to authenticated;
grant all on public.mkt_roles, public.eventos, public.mkt_grabaciones,
  public.mkt_grabacion_videos, public.mkt_piezas to service_role;


-- =====================================================================
-- V3.4 (11 dic 2026): copia de supabase/migraciones/2026-12-11-v3.4-finanzas-eventos-impuestos.sql
-- =====================================================================
-- =====================================================================
-- V3.4 (11 dic 2026) · Finanzas: sueldo de mentores, eventos e impuestos
--   1. Solicitudes de fondos: nuevo tipo "Sueldo mentor(a)".
--   2. Solicitudes, movimientos y cobros/pagos se pueden vincular a un evento.
--   3. Cobros y pagos: marca "impuesto" para descontarlo del saldo disponible.
--   4. Finanzas ve los eventos de todas las áreas (para saber a dónde fue el dinero).
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

-- 1. Nuevo tipo de solicitud
alter table public.fin_solicitudes drop constraint if exists fin_solicitudes_tipo_check;
alter table public.fin_solicitudes add constraint fin_solicitudes_tipo_check
  check (tipo in ('compra', 'reembolso', 'adelanto', 'sueldo_mentor'));

-- 2. Vínculo con eventos (si se borra el evento, el registro queda sin evento)
alter table public.fin_solicitudes add column if not exists evento_id uuid references public.eventos(id) on delete set null;
alter table public.fin_movimientos add column if not exists evento_id uuid references public.eventos(id) on delete set null;
alter table public.fin_pendientes  add column if not exists evento_id uuid references public.eventos(id) on delete set null;
create index if not exists fin_solicitudes_evento_idx on public.fin_solicitudes (evento_id);
create index if not exists fin_movimientos_evento_idx on public.fin_movimientos (evento_id);
create index if not exists fin_pendientes_evento_idx  on public.fin_pendientes (evento_id);

-- 3. Impuestos en cobros y pagos (solo tiene sentido en pagos)
alter table public.fin_pendientes add column if not exists impuesto boolean not null default false;
alter table public.fin_pendientes drop constraint if exists fin_pendientes_impuesto_check;
alter table public.fin_pendientes add constraint fin_pendientes_impuesto_check check (not impuesto or tipo = 'pagar');
-- Los pagos que ya se anotaron a "impuestos" quedan marcados.
update public.fin_pendientes set impuesto = true
where tipo = 'pagar' and not impuesto and (contraparte ilike '%impuest%' or concepto ilike '%impuest%');

-- 4. Eventos: además de su área y Marketing, los ve Finanzas.
drop policy if exists eventos_ver on public.eventos;
create policy eventos_ver on public.eventos for select to authenticated
  using (en_area(area_id) or en_area(area_por_clave('marketing')) or es_finanzas());

-- Al borrar un evento, Postgres pone evento_id en null en las solicitudes vinculadas.
-- Ese cambio lo hace la base (no la persona), así que el candado de solicitudes lo deja pasar.
create or replace function public.proteger_solicitud() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if pg_trigger_depth() > 1 then return new; end if;
  if new.solicitante_id is distinct from old.solicitante_id then
    raise exception 'No se puede cambiar quién hizo la solicitud.';
  end if;
  if new.estado is distinct from old.estado then
    if new.estado in ('aprobada', 'rechazada') then
      if not jefe_finanzas() then raise exception 'Solo el jefe de Finanzas puede aprobar o rechazar.'; end if;
      if old.estado <> 'pendiente' then raise exception 'Esta solicitud ya fue revisada.'; end if;
      new.revisado_por := auth.uid();
      new.revisado_en := now();
    elsif new.estado = 'pagada' then
      if not es_finanzas() then raise exception 'Solo Finanzas marca una solicitud como pagada.'; end if;
      if old.estado <> 'aprobada' then raise exception 'Solo se pagan solicitudes aprobadas.'; end if;
      new.pagado_en := now();
    elsif new.estado = 'pendiente' then
      if not jefe_finanzas() then raise exception 'Solo el jefe de Finanzas puede reabrir una solicitud.'; end if;
      new.revisado_por := null; new.revisado_en := null; new.pagado_en := null;
    end if;
  elsif not es_finanzas() then
    if old.estado <> 'pendiente' then raise exception 'Ya no puedes cambiar esta solicitud.'; end if;
    if new.comentario is distinct from old.comentario or new.revisado_por is distinct from old.revisado_por
       or new.revisado_en is distinct from old.revisado_en or new.pagado_en is distinct from old.pagado_en then
      raise exception 'Esos datos los completa Finanzas.';
    end if;
  end if;
  return new;
end $$;


-- =====================================================================
-- V3.5 (11 dic 2026): copia de supabase/migraciones/2026-12-11-v3.5-tareas-recibidas.sql
-- =====================================================================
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


-- =====================================================================
-- V3.6 (11 dic 2026): copia de supabase/migraciones/2026-12-11-v3.6-inventario.sql
-- (los datos iniciales están en 2026-12-11-v3.6b-inventario-datos.sql)
-- =====================================================================
-- =====================================================================
-- V3.6 (11 dic 2026) · Inventario de ASTRA (primera etapa)
--   Basado en la hoja "ASTRA Bolivia - Sistema de Inventario Oficial":
--   - Catálogo con código CAT-SUB-000 (categorías y subcategorías de la hoja CONFIG).
--   - Ubicaciones con código AAA-000 (ambiente, pared, mueble, nivel, posición).
--   - El stock NO se escribe a mano: es la suma de los movimientos (libro mayor).
--   - Pedidos de los miembros: retirar, pedir prestado, pedir que se compre o avisar que se añadió algo.
--   - Controla cada producto el jefe de su área; lo "General" (sin área) lo controla el admin.
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

-- ---------- Catálogos de apoyo ----------
create table if not exists public.inv_categorias (
  codigo text primary key check (codigo ~ '^[A-Z]{3}$'),
  nombre text not null,
  orden  int not null default 0
);
create table if not exists public.inv_subcategorias (
  categoria text not null references public.inv_categorias(codigo) on update cascade,
  codigo    text not null check (codigo ~ '^[A-Z0-9]{3}$'),
  nombre    text not null,
  primary key (categoria, codigo)
);
create table if not exists public.inv_ambientes (
  letra  text primary key check (letra ~ '^[A-Z]$'),
  nombre text not null,
  tipo   text
);
create table if not exists public.inv_ubicaciones (
  id          uuid primary key default gen_random_uuid(),
  codigo      text not null unique check (char_length(trim(codigo)) between 2 and 20),
  ambiente    text references public.inv_ambientes(letra) on update cascade,
  descripcion text,
  activa      boolean not null default true,
  creado_en   timestamptz not null default now()
);

-- ---------- Productos (catálogo) ----------
create table if not exists public.inv_productos (
  id             uuid primary key default gen_random_uuid(),
  codigo         text not null unique,
  nombre         text not null check (char_length(trim(nombre)) between 2 and 120),
  especificacion text,
  categoria      text not null,
  subcategoria   text not null,
  tipo_bien      text not null default 'consumible' check (tipo_bien in ('consumible', 'reutilizable', 'activo')),
  unidad         text not null default 'unidad' check (char_length(unidad) between 1 and 20),
  stock_minimo   numeric(12,2) not null default 0 check (stock_minimo >= 0),
  ubicacion_id   uuid references public.inv_ubicaciones(id) on delete set null,
  area_id        uuid references public.areas(id) on delete set null,
  costo_ref      numeric(12,2) check (costo_ref is null or costo_ref >= 0),
  activo         boolean not null default true,
  notas          text,
  creado_por     uuid references public.perfiles(id) on delete set null,
  creado_en      timestamptz not null default now(),
  foreign key (categoria, subcategoria) references public.inv_subcategorias(categoria, codigo) on update cascade
);
create index if not exists inv_productos_area_idx on public.inv_productos (area_id);
create index if not exists inv_productos_cat_idx on public.inv_productos (categoria, subcategoria);

-- Código automático CAT-SUB-000 (el siguiente número libre de esa subcategoría).
create or replace function public.inv_codigo_producto() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if new.codigo is null or trim(new.codigo) = '' then
    select coalesce(max(substring(codigo from '-(\d+)$')::int), 0) + 1 into n
    from inv_productos where categoria = new.categoria and subcategoria = new.subcategoria;
    new.codigo := new.categoria || '-' || new.subcategoria || '-' || lpad(n::text, 3, '0');
  end if;
  return new;
end $$;
drop trigger if exists inv_codigo_producto on public.inv_productos;
create trigger inv_codigo_producto before insert on public.inv_productos for each row execute function public.inv_codigo_producto();

-- ¿Controla este producto? (jefe de su área; si es General, el admin)
create or replace function public.inv_controla_producto(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select jefe_de(area_id) from inv_productos where id = pid), false)
$$;

-- ---------- Pedidos de los miembros ----------
create table if not exists public.inv_pedidos (
  id               uuid primary key default gen_random_uuid(),
  numero           bigint generated always as identity,
  tipo             text not null check (tipo in ('retiro', 'prestamo', 'compra', 'alta')),
  producto_id      uuid references public.inv_productos(id) on delete restrict,
  nombre_nuevo     text check (nombre_nuevo is null or char_length(trim(nombre_nuevo)) between 2 and 120),
  cantidad         numeric(12,2) not null check (cantidad > 0),
  unidad           text,
  area_id          uuid references public.areas(id) on delete set null,
  solicitante_id   uuid not null references public.perfiles(id) on delete cascade,
  motivo           text,
  evento_id        uuid references public.eventos(id) on delete set null,
  fecha_necesaria  date,
  fecha_devolucion date,
  costo_estimado   numeric(12,2) check (costo_estimado is null or costo_estimado > 0),
  origen           text check (origen is null or origen in ('donacion', 'fabricacion', 'compra_propia', 'encontrado', 'otro')),
  estado           text not null default 'pendiente' check (estado in ('pendiente', 'aprobado', 'rechazado', 'atendido')),
  comentario       text,
  revisado_por     uuid references public.perfiles(id) on delete set null,
  revisado_en      timestamptz,
  atendido_por     uuid references public.perfiles(id) on delete set null,
  atendido_en      timestamptz,
  fin_solicitud_id uuid references public.fin_solicitudes(id) on delete set null,
  creado_en        timestamptz not null default now(),
  check (producto_id is not null or nombre_nuevo is not null),
  -- Retirar o pedir prestado solo se puede con algo que ya está en el catálogo.
  check (tipo not in ('retiro', 'prestamo') or producto_id is not null),
  check (tipo <> 'compra' or costo_estimado is not null)
);
create index if not exists inv_pedidos_estado_idx on public.inv_pedidos (estado, creado_en desc);
create index if not exists inv_pedidos_solicitante_idx on public.inv_pedidos (solicitante_id);

-- Si el pedido es de un producto del catálogo, lo controla el área de ese producto.
create or replace function public.inv_area_pedido() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.producto_id is not null then
    select area_id, coalesce(new.unidad, unidad) into new.area_id, new.unidad from inv_productos where id = new.producto_id;
  end if;
  return new;
end $$;
drop trigger if exists inv_area_pedido on public.inv_pedidos;
create trigger inv_area_pedido before insert on public.inv_pedidos for each row execute function public.inv_area_pedido();

-- ---------- Movimientos (libro mayor: el stock es la suma) ----------
create table if not exists public.inv_movimientos (
  id               uuid primary key default gen_random_uuid(),
  producto_id      uuid not null references public.inv_productos(id) on delete restrict,
  fecha            date not null default ((now() at time zone 'America/La_Paz')::date),
  tipo             text not null check (tipo in ('inicial', 'compra', 'donacion', 'fabricacion', 'devolucion', 'ajuste', 'entrega', 'prestamo', 'perdida', 'baja')),
  cantidad         numeric(12,2) not null check (cantidad <> 0),
  ubicacion_id     uuid references public.inv_ubicaciones(id) on delete set null,
  persona_id       uuid references public.perfiles(id) on delete set null,
  pedido_id        uuid references public.inv_pedidos(id) on delete set null,
  prestamo_id      uuid references public.inv_movimientos(id) on delete cascade,
  fecha_devolucion date,
  devuelto         numeric(12,2) not null default 0 check (devuelto >= 0),
  no_devuelto      numeric(12,2) not null default 0 check (no_devuelto >= 0),
  costo_unitario   numeric(12,4) check (costo_unitario is null or costo_unitario >= 0),
  evento_id        uuid references public.eventos(id) on delete set null,
  notas            text,
  registrado_por   uuid references public.perfiles(id) on delete set null,
  creado_en        timestamptz not null default now(),
  -- Entradas suman, salidas restan; el ajuste puede ir en los dos sentidos.
  check (
    (tipo in ('inicial', 'compra', 'donacion', 'fabricacion', 'devolucion') and cantidad > 0)
    or (tipo in ('entrega', 'prestamo', 'perdida', 'baja') and cantidad < 0)
    or tipo = 'ajuste'
  ),
  -- Lo devuelto + lo que no volvió nunca supera lo prestado.
  check (tipo <> 'prestamo' or devuelto + no_devuelto <= -cantidad),
  check (tipo = 'prestamo' or (devuelto = 0 and no_devuelto = 0))
);
create index if not exists inv_movimientos_producto_idx on public.inv_movimientos (producto_id, fecha);
create index if not exists inv_movimientos_prestamo_idx on public.inv_movimientos (prestamo_id);

-- Stock por producto (con los permisos de quien consulta).
create or replace view public.inv_stock with (security_invoker = true) as
select
  p.id as producto_id,
  coalesce(sum(m.cantidad), 0)::numeric(12,2) as stock,
  coalesce(sum(case when m.tipo = 'prestamo' then -m.cantidad - m.devuelto - m.no_devuelto end), 0)::numeric(12,2) as prestado,
  max(m.fecha) as ultimo_movimiento
from public.inv_productos p
left join public.inv_movimientos m on m.producto_id = p.id
group by p.id;

-- ---------- Permisos (RLS) ----------
alter table public.inv_categorias    enable row level security;
alter table public.inv_subcategorias enable row level security;
alter table public.inv_ambientes     enable row level security;
alter table public.inv_ubicaciones   enable row level security;
alter table public.inv_productos     enable row level security;
alter table public.inv_pedidos       enable row level security;
alter table public.inv_movimientos   enable row level security;

-- Todo el equipo activo ve el catálogo, las ubicaciones, el stock y la historia.
drop policy if exists inv_categorias_ver on public.inv_categorias;
create policy inv_categorias_ver on public.inv_categorias for select to authenticated using (es_activo());
drop policy if exists inv_categorias_admin on public.inv_categorias;
create policy inv_categorias_admin on public.inv_categorias for all to authenticated using (es_admin()) with check (es_admin());
drop policy if exists inv_subcategorias_ver on public.inv_subcategorias;
create policy inv_subcategorias_ver on public.inv_subcategorias for select to authenticated using (es_activo());
drop policy if exists inv_subcategorias_admin on public.inv_subcategorias;
create policy inv_subcategorias_admin on public.inv_subcategorias for all to authenticated using (es_admin()) with check (es_admin());
drop policy if exists inv_ambientes_ver on public.inv_ambientes;
create policy inv_ambientes_ver on public.inv_ambientes for select to authenticated using (es_activo());
drop policy if exists inv_ambientes_admin on public.inv_ambientes;
create policy inv_ambientes_admin on public.inv_ambientes for all to authenticated using (es_admin()) with check (es_admin());

-- Ubicaciones: las agregan los jefes y el admin; borra el admin.
drop policy if exists inv_ubicaciones_ver on public.inv_ubicaciones;
create policy inv_ubicaciones_ver on public.inv_ubicaciones for select to authenticated using (es_activo());
drop policy if exists inv_ubicaciones_crear on public.inv_ubicaciones;
create policy inv_ubicaciones_crear on public.inv_ubicaciones for insert to authenticated with check (jefe_de_alguna());
drop policy if exists inv_ubicaciones_editar on public.inv_ubicaciones;
create policy inv_ubicaciones_editar on public.inv_ubicaciones for update to authenticated using (jefe_de_alguna()) with check (jefe_de_alguna());
drop policy if exists inv_ubicaciones_borrar on public.inv_ubicaciones;
create policy inv_ubicaciones_borrar on public.inv_ubicaciones for delete to authenticated using (es_admin());

-- Productos: los crea, edita y borra quien controla su área (un jefe no puede pasarlos a un área que no dirige).
drop policy if exists inv_productos_ver on public.inv_productos;
create policy inv_productos_ver on public.inv_productos for select to authenticated using (es_activo());
drop policy if exists inv_productos_crear on public.inv_productos;
create policy inv_productos_crear on public.inv_productos for insert to authenticated with check (jefe_de(area_id) and creado_por = auth.uid());
drop policy if exists inv_productos_editar on public.inv_productos;
create policy inv_productos_editar on public.inv_productos for update to authenticated using (jefe_de(area_id)) with check (jefe_de(area_id));
drop policy if exists inv_productos_borrar on public.inv_productos;
create policy inv_productos_borrar on public.inv_productos for delete to authenticated using (jefe_de(area_id));

-- Movimientos: los registra quien controla el producto.
drop policy if exists inv_movimientos_ver on public.inv_movimientos;
create policy inv_movimientos_ver on public.inv_movimientos for select to authenticated using (es_activo());
drop policy if exists inv_movimientos_crear on public.inv_movimientos;
create policy inv_movimientos_crear on public.inv_movimientos for insert to authenticated
  with check (inv_controla_producto(producto_id) and registrado_por = auth.uid());
drop policy if exists inv_movimientos_editar on public.inv_movimientos;
create policy inv_movimientos_editar on public.inv_movimientos for update to authenticated
  using (inv_controla_producto(producto_id)) with check (inv_controla_producto(producto_id));
drop policy if exists inv_movimientos_borrar on public.inv_movimientos;
create policy inv_movimientos_borrar on public.inv_movimientos for delete to authenticated using (inv_controla_producto(producto_id));

-- Pedidos: cada quien ve y hace los suyos; los revisa y atiende quien controla el área.
drop policy if exists inv_pedidos_ver on public.inv_pedidos;
create policy inv_pedidos_ver on public.inv_pedidos for select to authenticated
  using ((es_activo() and solicitante_id = auth.uid()) or jefe_de(area_id));
drop policy if exists inv_pedidos_crear on public.inv_pedidos;
create policy inv_pedidos_crear on public.inv_pedidos for insert to authenticated with check (
  es_activo() and solicitante_id = auth.uid() and estado = 'pendiente'
  and revisado_por is null and atendido_por is null and fin_solicitud_id is null and comentario is null
  -- Algo nuevo (fuera del catálogo) solo para sus áreas o para General.
  and (producto_id is not null or area_id is null or en_area(area_id))
);
drop policy if exists inv_pedidos_editar on public.inv_pedidos;
create policy inv_pedidos_editar on public.inv_pedidos for update to authenticated using (jefe_de(area_id)) with check (jefe_de(area_id));
drop policy if exists inv_pedidos_borrar on public.inv_pedidos;
create policy inv_pedidos_borrar on public.inv_pedidos for delete to authenticated
  using ((es_activo() and solicitante_id = auth.uid() and estado = 'pendiente') or jefe_de(area_id));

-- ---------- Permisos de tabla (este proyecto no los da solo) ----------
grant select on public.inv_categorias, public.inv_subcategorias, public.inv_ambientes, public.inv_stock to authenticated;
grant insert, update, delete on public.inv_categorias, public.inv_subcategorias, public.inv_ambientes to authenticated;
grant select, insert, update, delete on public.inv_ubicaciones, public.inv_productos, public.inv_pedidos, public.inv_movimientos to authenticated;
grant all on public.inv_categorias, public.inv_subcategorias, public.inv_ambientes, public.inv_ubicaciones,
  public.inv_productos, public.inv_pedidos, public.inv_movimientos, public.inv_stock to service_role;

