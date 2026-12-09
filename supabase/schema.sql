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

