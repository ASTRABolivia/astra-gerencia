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


-- =====================================================================
-- V4.1 (13 dic 2026) · Los cursos en línea pasan a llamarse NEXUS (astrabolivia.org/nexus)
--
-- Decisión de Victor: Nexus es la plataforma pública de cursos en línea (abierta a todos, gratis por ahora).
-- "Academy" queda para el área del portal interno (inscripciones presenciales, grupos, mentores, pagos).
-- Para que no se confundan, las tablas de V4.0 (aca_*, todavía vacías) se reemplazan por nx_*
-- y los buckets academy-* por nexus-*.
--
-- Quién es quién (todos están en auth.users):
--   · Equipo     → fila en public.perfiles (cuentas creadas desde Equipo, con portal = 'gerencia').
--   · Estudiante de Nexus → fila en public.nx_estudiantes. NO tiene perfil: no ve nada del portal interno.
-- Quién gestiona Nexus (por ahora, el área Academy):
--   · Jefe de Academy y admin: todo (publican, archivan, nombran docentes).
--   · Miembros del área Academy: crean cursos y editan los que enseñan; los envían a revisión.
-- Videos: etapa 1 YouTube "No listado" (nx_lecciones_contenido.youtube_url); etapa 2 Bunny (nx_videos).
--
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Estudiantes
-- ---------------------------------------------------------------------
create table if not exists public.nx_estudiantes (
  id              uuid primary key references auth.users(id) on delete cascade,
  email           text not null,
  nombre          text not null default '',
  ciudad          text,
  pais            text not null default 'Bolivia',
  institucion     text,                       -- colegio, universidad o trabajo (opcional)
  fecha_nacimiento date,                      -- opcional; sirve para saber si es menor de edad
  acepta_novedades boolean not null default false,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now()
);

-- Toda cuenta nueva: si la crea el admin desde Equipo (portal = 'gerencia') nace como perfil del equipo, desactivado;
-- cualquier otra (registro desde Nexus o desde la app) nace como estudiante.
create or replace function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.raw_user_meta_data->>'portal', '') = 'gerencia' then
    insert into perfiles (id, email, nombre)
    values (new.id, new.email, coalesce(new.raw_user_meta_data->>'nombre', ''))
    on conflict (id) do nothing;
  else
    insert into nx_estudiantes (id, email, nombre)
    values (new.id, coalesce(new.email, ''), left(trim(coalesce(new.raw_user_meta_data->>'nombre', '')), 120))
    on conflict (id) do nothing;
  end if;
  return new;
end $$;

-- Si cambia el correo en auth, se actualiza en la ficha del estudiante.
create or replace function public.nx_sincronizar_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email then
    update nx_estudiantes set email = coalesce(new.email, '') where id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists nx_sincronizar_email on auth.users;
create trigger nx_sincronizar_email after update of email on auth.users
  for each row execute function public.nx_sincronizar_email();

-- ---------------------------------------------------------------------
-- 2. Cursos y contenido
-- ---------------------------------------------------------------------
create table if not exists public.nx_cursos (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  titulo         text not null check (char_length(trim(titulo)) between 2 and 140),
  resumen        text not null default '',
  descripcion    text not null default '',
  tema           text not null default 'astronomia'
    check (tema in ('astronomia', 'coheteria', 'planetaria', 'astrobiologia', 'fisica', 'satelites', 'otro')),
  nivel          text not null default 'basico' check (nivel in ('basico', 'intermedio', 'avanzado')),
  duracion_texto text not null default '',     -- "4 semanas"
  portada_path   text,                         -- en el bucket nexus-portadas: <curso_id>/<archivo>
  estado         text not null default 'borrador' check (estado in ('borrador', 'revision', 'publicado', 'archivado')),
  destacado      boolean not null default false,
  gratuito       boolean not null default true, -- para cuando haya cursos de pago
  iniciativa_id  uuid references public.iniciativas(id) on delete set null, -- vínculo con una iniciativa del área Academy
  creado_por     uuid references public.perfiles(id) on delete set null,
  publicado_en   timestamptz,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists nx_cursos_estado_idx on public.nx_cursos (estado, destacado desc, publicado_en desc);

create table if not exists public.nx_curso_docentes (
  curso_id  uuid not null references public.nx_cursos(id) on delete cascade,
  perfil_id uuid not null references public.perfiles(id) on delete cascade,
  primary key (curso_id, perfil_id)
);

create table if not exists public.nx_modulos (
  id       uuid primary key default gen_random_uuid(),
  curso_id uuid not null references public.nx_cursos(id) on delete cascade,
  titulo   text not null check (char_length(trim(titulo)) between 1 and 140),
  orden    int not null default 0
);
create index if not exists nx_modulos_curso_idx on public.nx_modulos (curso_id, orden);

-- Videos subidos a Bunny Stream (uno por archivo subido; una lección apunta a uno).
create table if not exists public.nx_videos (
  id             uuid primary key default gen_random_uuid(),
  curso_id       uuid not null references public.nx_cursos(id) on delete cascade,
  bunny_video_id text not null unique,          -- "guid" del video en la biblioteca de Bunny
  titulo         text not null default '',
  estado         text not null default 'subiendo' check (estado in ('subiendo', 'procesando', 'listo', 'error')),
  duracion_seg   int check (duracion_seg is null or duracion_seg >= 0),
  subido_por     uuid references public.perfiles(id) on delete set null,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists nx_videos_curso_idx on public.nx_videos (curso_id);

-- Datos de la lección que ve cualquiera en el temario (título, tipo, duración).
create table if not exists public.nx_lecciones (
  id           uuid primary key default gen_random_uuid(),
  modulo_id    uuid not null references public.nx_modulos(id) on delete cascade,
  curso_id     uuid not null references public.nx_cursos(id) on delete cascade, -- lo llena un trigger
  titulo       text not null check (char_length(trim(titulo)) between 1 and 160),
  tipo         text not null default 'video' check (tipo in ('video', 'lectura', 'reto')),
  video_id     uuid references public.nx_videos(id) on delete set null,
  duracion_min int check (duracion_min is null or duracion_min between 0 and 600),
  vista_previa boolean not null default false, -- se ve sin inscribirse
  orden        int not null default 0
);
create index if not exists nx_lecciones_modulo_idx on public.nx_lecciones (modulo_id, orden);
create index if not exists nx_lecciones_curso_idx on public.nx_lecciones (curso_id);

-- Lo que solo ven los inscritos (o todos, si la lección es de vista previa): el texto.
create table if not exists public.nx_lecciones_contenido (
  leccion_id  uuid primary key references public.nx_lecciones(id) on delete cascade,
  curso_id    uuid not null references public.nx_cursos(id) on delete cascade, -- lo llena un trigger
  texto       text not null default '',
  youtube_url text                              -- alternativa a Bunny (video de YouTube no listado)
);

create table if not exists public.nx_recursos (
  id           uuid primary key default gen_random_uuid(),
  leccion_id   uuid not null references public.nx_lecciones(id) on delete cascade,
  curso_id     uuid not null references public.nx_cursos(id) on delete cascade, -- lo llena un trigger
  nombre       text not null check (char_length(trim(nombre)) between 1 and 160),
  archivo_path text,                            -- en el bucket nexus-materiales: <curso_id>/<archivo>
  tamano_bytes bigint,
  enlace       text,
  creado_en    timestamptz not null default now(),
  check ((archivo_path is null) <> (enlace is null))
);
create index if not exists nx_recursos_leccion_idx on public.nx_recursos (leccion_id);

-- ---------------------------------------------------------------------
-- 3. Inscripciones y avance
-- ---------------------------------------------------------------------
create table if not exists public.nx_inscripciones (
  estudiante_id uuid not null references public.nx_estudiantes(id) on delete cascade,
  curso_id      uuid not null references public.nx_cursos(id) on delete cascade,
  origen        text not null default 'web' check (origen in ('web', 'app', 'equipo')),
  creado_en     timestamptz not null default now(),
  completado_en timestamptz,                    -- se llena solo al completar todas las lecciones
  primary key (estudiante_id, curso_id)
);
create index if not exists nx_inscripciones_curso_idx on public.nx_inscripciones (curso_id);

create table if not exists public.nx_progreso (
  estudiante_id  uuid not null references public.nx_estudiantes(id) on delete cascade,
  leccion_id     uuid not null references public.nx_lecciones(id) on delete cascade,
  curso_id       uuid not null references public.nx_cursos(id) on delete cascade, -- lo llena un trigger
  posicion_seg   int not null default 0 check (posicion_seg >= 0), -- para seguir el video donde quedó (web o app)
  completada_en  timestamptz,
  actualizado_en timestamptz not null default now(),
  primary key (estudiante_id, leccion_id)
);
create index if not exists nx_progreso_curso_idx on public.nx_progreso (estudiante_id, curso_id);

-- ---------------------------------------------------------------------
-- 4. Funciones de permisos
-- ---------------------------------------------------------------------
-- Jefe de Academy (o admin): gestiona Nexus
create or replace function public.nx_jefe() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(jefe_de(area_por_clave('academy')), false)
$$;

-- Del área Academy (o admin): puede crear cursos
create or replace function public.nx_equipo() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(en_area(area_por_clave('academy')), false)
$$;

-- Puede editar este curso: jefe/admin, o docente del curso que sigue en el área Academy
create or replace function public.nx_gestiona_curso(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select nx_jefe() or (nx_equipo() and exists (
    select 1 from nx_curso_docentes d where d.curso_id = c and d.perfil_id = auth.uid()))
$$;

create or replace function public.nx_es_estudiante() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from nx_estudiantes where id = auth.uid())
$$;

create or replace function public.nx_inscrito(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from nx_inscripciones where curso_id = c and estudiante_id = auth.uid())
$$;

create or replace function public.nx_estado(c uuid) returns text
language sql stable security definer set search_path = public as $$
  select estado from nx_cursos where id = c
$$;

-- El curso se ve: publicado; archivado solo para sus inscritos; cualquier estado para quien lo gestiona
create or replace function public.nx_curso_visible(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(nx_estado(c) = 'publicado', false)
      or (coalesce(nx_estado(c) = 'archivado', false) and nx_inscrito(c))
      or nx_gestiona_curso(c)
$$;

-- Puede ver el contenido de la lección (texto, materiales, video)
create or replace function public.nx_puede_ver_leccion(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from nx_lecciones x
    where x.id = l
      and (nx_gestiona_curso(x.curso_id)
           or (nx_curso_visible(x.curso_id) and (nx_inscrito(x.curso_id) or x.vista_previa)))
  )
$$;

-- El id de Bunny del video de una lección, solo si quien pregunta puede verla y el video está listo.
-- Lo usa el servidor (web o app) para firmar el enlace del reproductor.
create or replace function public.nx_video_de_leccion(l uuid) returns text
language sql stable security definer set search_path = public as $$
  select v.bunny_video_id
  from nx_lecciones x join nx_videos v on v.id = x.video_id
  where x.id = l and v.estado = 'listo' and nx_puede_ver_leccion(l)
$$;

-- El docente ve la ficha de los estudiantes inscritos en sus cursos
create or replace function public.nx_alumno_de_mis_cursos(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from nx_inscripciones i where i.estudiante_id = e and nx_gestiona_curso(i.curso_id))
$$;

-- ---------------------------------------------------------------------
-- 5. Triggers
-- ---------------------------------------------------------------------
create or replace function public.nx_tocar() returns trigger
language plpgsql set search_path = public as $$
begin
  new.actualizado_en := now();
  return new;
end $$;

drop trigger if exists nx_estudiantes_tocar on public.nx_estudiantes;
create trigger nx_estudiantes_tocar before update on public.nx_estudiantes
  for each row execute function public.nx_tocar();
drop trigger if exists nx_videos_tocar on public.nx_videos;
create trigger nx_videos_tocar before update on public.nx_videos
  for each row execute function public.nx_tocar();

-- El estudiante no cambia su id ni su correo (el correo se cambia en la cuenta y se sincroniza solo).
create or replace function public.nx_proteger_estudiante() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- (pg_trigger_depth() > 1: el cambio viene de la sincronización con auth.users, se permite)
  if auth.uid() is not null and not nx_jefe() and pg_trigger_depth() <= 1
     and (new.id is distinct from old.id or new.email is distinct from old.email) then
    raise exception 'El correo se cambia desde la cuenta.';
  end if;
  return new;
end $$;
drop trigger if exists nx_proteger_estudiante on public.nx_estudiantes;
create trigger nx_proteger_estudiante before update on public.nx_estudiantes
  for each row execute function public.nx_proteger_estudiante();

-- Cursos: el creador no se falsea; solo jefe/admin publica, archiva o despublica.
create or replace function public.nx_antes_de_curso() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.creado_por := coalesce(auth.uid(), new.creado_por);
    if auth.uid() is not null and not nx_jefe() and new.estado not in ('borrador', 'revision') then
      raise exception 'Solo el jefe de Academy puede publicar o archivar cursos.';
    end if;
  else
    new.creado_por := old.creado_por;
    new.creado_en := old.creado_en;
    if auth.uid() is not null and not nx_jefe() and new.estado is distinct from old.estado
       and (new.estado in ('publicado', 'archivado') or old.estado in ('publicado', 'archivado')) then
      raise exception 'Solo el jefe de Academy puede publicar, despublicar o archivar cursos.';
    end if;
  end if;
  if new.estado = 'publicado' and (tg_op = 'INSERT' or old.estado is distinct from 'publicado') then
    new.publicado_en := now();
  end if;
  new.actualizado_en := now();
  return new;
end $$;
drop trigger if exists nx_antes_de_curso on public.nx_cursos;
create trigger nx_antes_de_curso before insert or update on public.nx_cursos
  for each row execute function public.nx_antes_de_curso();

-- Quien crea el curso queda como su docente.
create or replace function public.nx_al_crear_curso() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and exists (select 1 from perfiles where id = auth.uid()) then
    insert into nx_curso_docentes (curso_id, perfil_id) values (new.id, auth.uid()) on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists nx_al_crear_curso on public.nx_cursos;
create trigger nx_al_crear_curso after insert on public.nx_cursos
  for each row execute function public.nx_al_crear_curso();

-- Módulos: orden al final si no se indica; no cambian de curso.
create or replace function public.nx_antes_de_modulo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and coalesce(new.orden, 0) = 0 then
    select coalesce(max(orden), 0) + 1 into new.orden from nx_modulos where curso_id = new.curso_id;
  end if;
  if tg_op = 'UPDATE' and new.curso_id is distinct from old.curso_id then
    raise exception 'Un módulo no se puede mover a otro curso.';
  end if;
  return new;
end $$;
drop trigger if exists nx_antes_de_modulo on public.nx_modulos;
create trigger nx_antes_de_modulo before insert or update on public.nx_modulos
  for each row execute function public.nx_antes_de_modulo();

-- Lecciones: toman el curso de su módulo; el video debe ser del mismo curso; orden al final.
create or replace function public.nx_antes_de_leccion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select curso_id into new.curso_id from nx_modulos where id = new.modulo_id;
  if new.curso_id is null then raise exception 'El módulo no existe.'; end if;
  if tg_op = 'UPDATE' and new.curso_id is distinct from old.curso_id then
    raise exception 'Una lección no se puede mover a otro curso.';
  end if;
  if new.video_id is not null and not exists (select 1 from nx_videos where id = new.video_id and curso_id = new.curso_id) then
    raise exception 'Ese video es de otro curso.';
  end if;
  if tg_op = 'INSERT' and coalesce(new.orden, 0) = 0 then
    select coalesce(max(orden), 0) + 1 into new.orden from nx_lecciones where modulo_id = new.modulo_id;
  end if;
  return new;
end $$;
drop trigger if exists nx_antes_de_leccion on public.nx_lecciones;
create trigger nx_antes_de_leccion before insert or update on public.nx_lecciones
  for each row execute function public.nx_antes_de_leccion();

-- Cada lección nace con su fila de contenido (vacía).
create or replace function public.nx_al_crear_leccion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into nx_lecciones_contenido (leccion_id, curso_id) values (new.id, new.curso_id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists nx_al_crear_leccion on public.nx_lecciones;
create trigger nx_al_crear_leccion after insert on public.nx_lecciones
  for each row execute function public.nx_al_crear_leccion();

-- Contenido, recursos y progreso toman el curso de su lección.
create or replace function public.nx_curso_de_leccion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select curso_id into new.curso_id from nx_lecciones where id = new.leccion_id;
  if new.curso_id is null then raise exception 'La lección no existe.'; end if;
  return new;
end $$;
drop trigger if exists nx_contenido_curso on public.nx_lecciones_contenido;
create trigger nx_contenido_curso before insert or update on public.nx_lecciones_contenido
  for each row execute function public.nx_curso_de_leccion();
drop trigger if exists nx_recurso_curso on public.nx_recursos;
create trigger nx_recurso_curso before insert or update on public.nx_recursos
  for each row execute function public.nx_curso_de_leccion();

-- Progreso: curso de la lección, fecha de actualización y no se puede "descompletar" por accidente al guardar la posición.
create or replace function public.nx_antes_de_progreso() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select curso_id into new.curso_id from nx_lecciones where id = new.leccion_id;
  if new.curso_id is null then raise exception 'La lección no existe.'; end if;
  if tg_op = 'UPDATE' and new.estudiante_id is distinct from old.estudiante_id then
    raise exception 'El avance no se puede pasar a otra persona.';
  end if;
  new.actualizado_en := now();
  return new;
end $$;
drop trigger if exists nx_antes_de_progreso on public.nx_progreso;
create trigger nx_antes_de_progreso before insert or update on public.nx_progreso
  for each row execute function public.nx_antes_de_progreso();

-- Al completar (o desmarcar) lecciones, se marca si el curso quedó completo.
create or replace function public.nx_revisar_curso_completo() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  e uuid := coalesce(new.estudiante_id, old.estudiante_id);
  c uuid := coalesce(new.curso_id, old.curso_id);
  total int;
  hechas int;
begin
  select count(*) into total from nx_lecciones where curso_id = c;
  select count(*) into hechas from nx_progreso where estudiante_id = e and curso_id = c and completada_en is not null;
  update nx_inscripciones
     set completado_en = case when total > 0 and hechas >= total then coalesce(completado_en, now()) else null end
   where estudiante_id = e and curso_id = c;
  return null;
end $$;
drop trigger if exists nx_revisar_curso_completo on public.nx_progreso;
create trigger nx_revisar_curso_completo after insert or update or delete on public.nx_progreso
  for each row execute function public.nx_revisar_curso_completo();

-- ---------------------------------------------------------------------
-- 6. Avance por curso (vista; respeta los permisos de quien consulta)
-- ---------------------------------------------------------------------
create or replace view public.nx_avance with (security_invoker = on) as
select i.estudiante_id,
       i.curso_id,
       i.creado_en as inscrito_en,
       i.completado_en,
       (select count(*) from public.nx_lecciones l where l.curso_id = i.curso_id)::int as lecciones,
       (select count(*) from public.nx_progreso p
         where p.estudiante_id = i.estudiante_id and p.curso_id = i.curso_id and p.completada_en is not null)::int as completadas
from public.nx_inscripciones i;

-- ---------------------------------------------------------------------
-- 7. Permisos (RLS)
-- ---------------------------------------------------------------------
alter table public.nx_estudiantes enable row level security;
alter table public.nx_cursos enable row level security;
alter table public.nx_curso_docentes enable row level security;
alter table public.nx_modulos enable row level security;
alter table public.nx_videos enable row level security;
alter table public.nx_lecciones enable row level security;
alter table public.nx_lecciones_contenido enable row level security;
alter table public.nx_recursos enable row level security;
alter table public.nx_inscripciones enable row level security;
alter table public.nx_progreso enable row level security;

-- Estudiantes: cada quien su ficha; el jefe todas; el docente las de sus alumnos.
-- Alguien del equipo puede crear su propia ficha para inscribirse.
drop policy if exists nx_estudiantes_ver on public.nx_estudiantes;
create policy nx_estudiantes_ver on public.nx_estudiantes for select to authenticated
  using (id = auth.uid() or nx_jefe() or nx_alumno_de_mis_cursos(id));
drop policy if exists nx_estudiantes_crear on public.nx_estudiantes;
create policy nx_estudiantes_crear on public.nx_estudiantes for insert to authenticated
  with check (id = auth.uid());
drop policy if exists nx_estudiantes_editar on public.nx_estudiantes;
create policy nx_estudiantes_editar on public.nx_estudiantes for update to authenticated
  using (id = auth.uid() or nx_jefe()) with check (id = auth.uid() or nx_jefe());

-- Cursos
drop policy if exists nx_cursos_ver on public.nx_cursos;
create policy nx_cursos_ver on public.nx_cursos for select to anon, authenticated
  using (estado = 'publicado' or nx_curso_visible(id) or (nx_equipo() and creado_por = auth.uid()));
drop policy if exists nx_cursos_crear on public.nx_cursos;
create policy nx_cursos_crear on public.nx_cursos for insert to authenticated
  with check (nx_equipo());
drop policy if exists nx_cursos_editar on public.nx_cursos;
create policy nx_cursos_editar on public.nx_cursos for update to authenticated
  using (nx_gestiona_curso(id)) with check (nx_gestiona_curso(id));
drop policy if exists nx_cursos_borrar on public.nx_cursos;
create policy nx_cursos_borrar on public.nx_cursos for delete to authenticated
  using (nx_jefe() or (nx_gestiona_curso(id) and estado in ('borrador', 'revision')));

-- Docentes del curso: los ve quien ve el curso; los nombra el jefe.
drop policy if exists nx_docentes_ver on public.nx_curso_docentes;
create policy nx_docentes_ver on public.nx_curso_docentes for select to authenticated
  using (nx_curso_visible(curso_id));
drop policy if exists nx_docentes_crear on public.nx_curso_docentes;
create policy nx_docentes_crear on public.nx_curso_docentes for insert to authenticated
  with check (nx_jefe());
drop policy if exists nx_docentes_borrar on public.nx_curso_docentes;
create policy nx_docentes_borrar on public.nx_curso_docentes for delete to authenticated
  using (nx_jefe());

-- Módulos y lecciones (el temario): los ve quien ve el curso; los edita quien lo gestiona.
drop policy if exists nx_modulos_ver on public.nx_modulos;
create policy nx_modulos_ver on public.nx_modulos for select to anon, authenticated
  using (nx_curso_visible(curso_id));
drop policy if exists nx_modulos_crear on public.nx_modulos;
create policy nx_modulos_crear on public.nx_modulos for insert to authenticated
  with check (nx_gestiona_curso(curso_id));
drop policy if exists nx_modulos_editar on public.nx_modulos;
create policy nx_modulos_editar on public.nx_modulos for update to authenticated
  using (nx_gestiona_curso(curso_id)) with check (nx_gestiona_curso(curso_id));
drop policy if exists nx_modulos_borrar on public.nx_modulos;
create policy nx_modulos_borrar on public.nx_modulos for delete to authenticated
  using (nx_gestiona_curso(curso_id));

drop policy if exists nx_lecciones_ver on public.nx_lecciones;
create policy nx_lecciones_ver on public.nx_lecciones for select to anon, authenticated
  using (nx_curso_visible(curso_id));
drop policy if exists nx_lecciones_crear on public.nx_lecciones;
create policy nx_lecciones_crear on public.nx_lecciones for insert to authenticated
  with check (nx_gestiona_curso((select m.curso_id from public.nx_modulos m where m.id = modulo_id)));
drop policy if exists nx_lecciones_editar on public.nx_lecciones;
create policy nx_lecciones_editar on public.nx_lecciones for update to authenticated
  using (nx_gestiona_curso(curso_id)) with check (nx_gestiona_curso(curso_id));
drop policy if exists nx_lecciones_borrar on public.nx_lecciones;
create policy nx_lecciones_borrar on public.nx_lecciones for delete to authenticated
  using (nx_gestiona_curso(curso_id));

-- Contenido de la lección: solo quien puede ver la lección; lo edita quien gestiona.
drop policy if exists nx_contenido_ver on public.nx_lecciones_contenido;
create policy nx_contenido_ver on public.nx_lecciones_contenido for select to anon, authenticated
  using (nx_puede_ver_leccion(leccion_id));
drop policy if exists nx_contenido_crear on public.nx_lecciones_contenido;
create policy nx_contenido_crear on public.nx_lecciones_contenido for insert to authenticated
  with check (nx_gestiona_curso((select l.curso_id from public.nx_lecciones l where l.id = leccion_id)));
drop policy if exists nx_contenido_editar on public.nx_lecciones_contenido;
create policy nx_contenido_editar on public.nx_lecciones_contenido for update to authenticated
  using (nx_gestiona_curso(curso_id)) with check (nx_gestiona_curso(curso_id));

-- Videos: solo el equipo del curso ve la lista (los estudiantes reciben el enlace firmado, nunca el id).
drop policy if exists nx_videos_ver on public.nx_videos;
create policy nx_videos_ver on public.nx_videos for select to authenticated
  using (nx_gestiona_curso(curso_id));
drop policy if exists nx_videos_crear on public.nx_videos;
create policy nx_videos_crear on public.nx_videos for insert to authenticated
  with check (nx_gestiona_curso(curso_id));
drop policy if exists nx_videos_editar on public.nx_videos;
create policy nx_videos_editar on public.nx_videos for update to authenticated
  using (nx_gestiona_curso(curso_id)) with check (nx_gestiona_curso(curso_id));
drop policy if exists nx_videos_borrar on public.nx_videos;
create policy nx_videos_borrar on public.nx_videos for delete to authenticated
  using (nx_gestiona_curso(curso_id));

-- Materiales: su nombre se ve con el temario de la lección que se puede ver; los edita quien gestiona.
drop policy if exists nx_recursos_ver on public.nx_recursos;
create policy nx_recursos_ver on public.nx_recursos for select to anon, authenticated
  using (nx_puede_ver_leccion(leccion_id));
drop policy if exists nx_recursos_crear on public.nx_recursos;
create policy nx_recursos_crear on public.nx_recursos for insert to authenticated
  with check (nx_gestiona_curso((select l.curso_id from public.nx_lecciones l where l.id = leccion_id)));
drop policy if exists nx_recursos_editar on public.nx_recursos;
create policy nx_recursos_editar on public.nx_recursos for update to authenticated
  using (nx_gestiona_curso(curso_id)) with check (nx_gestiona_curso(curso_id));
drop policy if exists nx_recursos_borrar on public.nx_recursos;
create policy nx_recursos_borrar on public.nx_recursos for delete to authenticated
  using (nx_gestiona_curso(curso_id));

-- Inscripciones: el estudiante se inscribe solo en cursos publicados y puede darse de baja; el equipo del curso las ve.
drop policy if exists nx_inscripciones_ver on public.nx_inscripciones;
create policy nx_inscripciones_ver on public.nx_inscripciones for select to authenticated
  using (estudiante_id = auth.uid() or nx_gestiona_curso(curso_id));
drop policy if exists nx_inscripciones_crear on public.nx_inscripciones;
create policy nx_inscripciones_crear on public.nx_inscripciones for insert to authenticated
  with check ((estudiante_id = auth.uid() and coalesce(nx_estado(curso_id) = 'publicado', false) and origen in ('web', 'app'))
              or (nx_gestiona_curso(curso_id) and origen = 'equipo'));
drop policy if exists nx_inscripciones_borrar on public.nx_inscripciones;
create policy nx_inscripciones_borrar on public.nx_inscripciones for delete to authenticated
  using (estudiante_id = auth.uid() or nx_jefe());

-- Avance: cada quien el suyo (si está inscrito); el equipo del curso lo ve.
drop policy if exists nx_progreso_ver on public.nx_progreso;
create policy nx_progreso_ver on public.nx_progreso for select to authenticated
  using (estudiante_id = auth.uid() or nx_gestiona_curso(curso_id));
drop policy if exists nx_progreso_crear on public.nx_progreso;
create policy nx_progreso_crear on public.nx_progreso for insert to authenticated
  with check (estudiante_id = auth.uid()
              and nx_inscrito((select l.curso_id from public.nx_lecciones l where l.id = leccion_id)));
drop policy if exists nx_progreso_editar on public.nx_progreso;
create policy nx_progreso_editar on public.nx_progreso for update to authenticated
  using (estudiante_id = auth.uid()) with check (estudiante_id = auth.uid() and nx_inscrito(curso_id));
drop policy if exists nx_progreso_borrar on public.nx_progreso;
create policy nx_progreso_borrar on public.nx_progreso for delete to authenticated
  using (estudiante_id = auth.uid());

-- ---------------------------------------------------------------------
-- 8. Permisos de tabla (este proyecto no los da solo)
-- ---------------------------------------------------------------------
grant select on public.nx_cursos, public.nx_modulos, public.nx_lecciones,
  public.nx_lecciones_contenido, public.nx_recursos to anon;
grant select, insert, update, delete on public.nx_estudiantes, public.nx_cursos, public.nx_curso_docentes,
  public.nx_modulos, public.nx_videos, public.nx_lecciones, public.nx_lecciones_contenido, public.nx_recursos,
  public.nx_inscripciones, public.nx_progreso to authenticated;
grant select on public.nx_avance to authenticated;
grant all on public.nx_estudiantes, public.nx_cursos, public.nx_curso_docentes, public.nx_modulos, public.nx_videos,
  public.nx_lecciones, public.nx_lecciones_contenido, public.nx_recursos, public.nx_inscripciones,
  public.nx_progreso, public.nx_avance to service_role;
grant execute on function public.nx_jefe(), public.nx_equipo(), public.nx_gestiona_curso(uuid), public.nx_es_estudiante(),
  public.nx_inscrito(uuid), public.nx_estado(uuid), public.nx_curso_visible(uuid), public.nx_puede_ver_leccion(uuid),
  public.nx_alumno_de_mis_cursos(uuid) to anon, authenticated, service_role;
-- Solo usuarios con sesión (y el servidor) pueden pedir el id del video.
revoke execute on function public.nx_video_de_leccion(uuid) from public, anon;
grant execute on function public.nx_video_de_leccion(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 9. Archivos (Supabase Storage): portadas públicas y materiales privados
--    Cada archivo va en la carpeta del curso: <curso_id>/<archivo>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('nexus-portadas', 'nexus-portadas', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('nexus-materiales', 'nexus-materiales', false, 52428800, null)
on conflict (id) do nothing;

create or replace function public.nx_curso_de_ruta(ruta text) returns uuid
language plpgsql immutable as $$
begin
  return split_part(ruta, '/', 1)::uuid;
exception when others then
  return null;
end $$;
grant execute on function public.nx_curso_de_ruta(text) to anon, authenticated, service_role;

drop policy if exists nx_portadas_ver on storage.objects;
create policy nx_portadas_ver on storage.objects for select to anon, authenticated
  using (bucket_id = 'nexus-portadas');
drop policy if exists nx_portadas_subir on storage.objects;
create policy nx_portadas_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'nexus-portadas' and nx_gestiona_curso(nx_curso_de_ruta(name)));
drop policy if exists nx_portadas_cambiar on storage.objects;
create policy nx_portadas_cambiar on storage.objects for update to authenticated
  using (bucket_id = 'nexus-portadas' and nx_gestiona_curso(nx_curso_de_ruta(name)));
drop policy if exists nx_portadas_borrar on storage.objects;
create policy nx_portadas_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'nexus-portadas' and nx_gestiona_curso(nx_curso_de_ruta(name)));

drop policy if exists nx_materiales_ver on storage.objects;
create policy nx_materiales_ver on storage.objects for select to authenticated
  using (bucket_id = 'nexus-materiales'
         and (nx_gestiona_curso(nx_curso_de_ruta(name))
              or exists (select 1 from public.nx_recursos r
                         where r.archivo_path = storage.objects.name and nx_puede_ver_leccion(r.leccion_id))));
drop policy if exists nx_materiales_subir on storage.objects;
create policy nx_materiales_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'nexus-materiales' and nx_gestiona_curso(nx_curso_de_ruta(name)));
drop policy if exists nx_materiales_cambiar on storage.objects;
create policy nx_materiales_cambiar on storage.objects for update to authenticated
  using (bucket_id = 'nexus-materiales' and nx_gestiona_curso(nx_curso_de_ruta(name)));
drop policy if exists nx_materiales_borrar on storage.objects;
create policy nx_materiales_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'nexus-materiales' and nx_gestiona_curso(nx_curso_de_ruta(name)));

-- =====================================================================
-- V4.2 (13 dic 2026) · Inscripciones de Academy y conexión con Google (cuenta de ASTRA)
--
-- · El formulario de inscripción está en Nexus (astrabolivia.org/nexus/inscripcion): estudiante, papá/mamá/tutor
--   y modalidad (presencial o virtual). Lo guarda el servidor de Nexus con la service role (no hay inserción pública).
-- · Las inscripciones PRESENCIALES llegan a la vista Academy del portal interno y se ubican solas en un grupo
--   (programa, edad, horario preferido y cupo). Cada grupo tiene un mentor, que ve su lista.
-- · Las VIRTUALES quedan registradas (su cuenta es de Nexus) pero no entran en los grupos de Academy.
-- · Respaldo: el portal copia las inscripciones y los grupos en una hoja de cálculo del Drive de ASTRA.
--   La conexión con Google (refresh token de direccion.general@astrabolivia.org) solo la lee el servidor.
--
-- Requiere V3 (áreas por clave) y V4.1 (Nexus). Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Grupos presenciales (los arma el jefe de Academy; cada uno con su mentor)
-- ---------------------------------------------------------------------
create table if not exists public.ac_grupos (
  id            uuid primary key default gen_random_uuid(),
  programa      text not null check (char_length(trim(programa)) between 2 and 120), -- "Cohetería nivel 1"
  nombre        text not null default '',                       -- opcional: "Grupo A"
  iniciativa_id uuid references public.iniciativas(id) on delete set null, -- taller o curso del área Academy
  sede          text not null default '',
  dias          text not null default '',                       -- "Sábados"
  horario       text not null default '',                       -- "9:00 a 11:00"
  edad_min      int check (edad_min is null or edad_min between 3 and 99),
  edad_max      int check (edad_max is null or edad_max between 3 and 99),
  cupo          int check (cupo is null or cupo between 1 and 500),
  inicio        date,
  mentor_id     uuid references public.perfiles(id) on delete set null,
  abierto       boolean not null default true,                  -- aparece en el formulario de Nexus
  creado_por    uuid references public.perfiles(id) on delete set null,
  creado_en     timestamptz not null default now(),
  check (edad_min is null or edad_max is null or edad_min <= edad_max)
);
create index if not exists ac_grupos_programa_idx on public.ac_grupos (programa, abierto);

-- ---------------------------------------------------------------------
-- 2. Inscripciones (una por estudiante; un papá con dos hijos llena dos)
-- ---------------------------------------------------------------------
create table if not exists public.ac_inscripciones (
  id                   uuid primary key default gen_random_uuid(),
  modalidad            text not null check (modalidad in ('presencial', 'virtual')),
  estado               text not null default 'nueva'
    check (estado in ('nueva', 'asignada', 'confirmada', 'espera', 'baja')),
  -- Estudiante
  est_nombres          text not null check (char_length(trim(est_nombres)) between 1 and 80),
  est_apellidos        text not null check (char_length(trim(est_apellidos)) between 1 and 80),
  est_fecha_nacimiento date,
  est_colegio          text not null default '',
  est_curso            text not null default '',                -- curso o grado: "5to de primaria"
  est_ciudad           text not null default '',
  est_correo           text not null default '',                -- para entrar a Nexus (virtual) o si es adulto
  es_adulto            boolean not null default false,          -- se inscribe a sí mismo (sin tutor)
  -- Papá, mamá o tutor
  tut_nombre           text not null default '',
  tut_parentesco       text not null default '',                -- mamá, papá, tutor(a), otro
  tut_celular          text not null check (char_length(trim(tut_celular)) between 6 and 30), -- WhatsApp (del adulto que inscribe)
  tut_correo           text not null default '',
  -- Lo que pide
  programa             text not null default '',
  grupo_preferido_id   uuid references public.ac_grupos(id) on delete set null,
  como_nos_conocio     text not null default '',
  salud                text not null default '',                -- alergias o cuidados
  autoriza_fotos       boolean not null default false,
  acepta_datos         boolean not null check (acepta_datos),   -- aceptó el uso de sus datos
  -- Lo que hace Academy
  grupo_id             uuid references public.ac_grupos(id) on delete set null,
  nx_estudiante_id     uuid references public.nx_estudiantes(id) on delete set null, -- su cuenta de Nexus (virtual)
  notas                text not null default '',                -- notas internas del equipo
  creado_en            timestamptz not null default now(),
  actualizado_en       timestamptz not null default now(),
  check (es_adulto or char_length(trim(tut_nombre)) >= 2)
);
create index if not exists ac_inscripciones_estado_idx on public.ac_inscripciones (modalidad, estado, creado_en desc);
create index if not exists ac_inscripciones_grupo_idx on public.ac_inscripciones (grupo_id);

-- ---------------------------------------------------------------------
-- 3. Permisos
-- ---------------------------------------------------------------------
create or replace function public.ac_jefe() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(jefe_de(area_por_clave('academy')), false)
$$;

create or replace function public.ac_equipo() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(en_area(area_por_clave('academy')), false)
$$;

-- Mentor de este grupo (aunque no sea del área Academy)
create or replace function public.ac_mentor_de(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select es_activo() and exists (select 1 from ac_grupos where id = g and mentor_id = auth.uid())
$$;

create or replace function public.ac_es_mentor() returns boolean
language sql stable security definer set search_path = public as $$
  select es_activo() and exists (select 1 from ac_grupos where mentor_id = auth.uid())
$$;

-- Edad (en años cumplidos, hora de Bolivia)
create or replace function public.ac_edad(f date) returns int
language sql stable as $$
  select case when f is null then null
              else extract(year from age((now() at time zone 'America/La_Paz')::date, f))::int end
$$;

-- Ubica una inscripción presencial en un grupo: primero el que pidió, después otro del mismo programa
-- que acepte su edad y tenga cupo. Si no hay, queda "en espera". Devuelve el grupo o null.
create or replace function public.ac_ubicar(i uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  r ac_inscripciones;
  edad int;
  g uuid;
begin
  select * into r from ac_inscripciones where id = i;
  if r.id is null or r.modalidad <> 'presencial' or r.grupo_id is not null or r.estado in ('confirmada', 'baja') then
    return r.grupo_id;
  end if;
  edad := ac_edad(r.est_fecha_nacimiento);
  select x.id into g
  from ac_grupos x
  where x.abierto
    and (x.id = r.grupo_preferido_id or lower(trim(x.programa)) = lower(trim(r.programa)))
    and (edad is null or ((x.edad_min is null or edad >= x.edad_min) and (x.edad_max is null or edad <= x.edad_max)))
    and (x.cupo is null or (select count(*) from ac_inscripciones o
                            where o.grupo_id = x.id and o.estado in ('asignada', 'confirmada')) < x.cupo)
  order by (x.id = r.grupo_preferido_id) desc, x.inicio nulls last, x.creado_en
  limit 1;
  update ac_inscripciones
     set grupo_id = g, estado = case when g is null then 'espera' else 'asignada' end
   where id = i;
  return g;
end $$;

-- Ubica a todas las que esperan (cuando se crea un grupo o se libera cupo). Solo jefe/admin.
create or replace function public.ac_ubicar_pendientes() returns int
language plpgsql security definer set search_path = public as $$
declare
  x record;
  n int := 0;
begin
  if auth.uid() is not null and not ac_jefe() then
    raise exception 'Solo el jefe de Academy ubica inscripciones.';
  end if;
  for x in select id from ac_inscripciones
           where modalidad = 'presencial' and grupo_id is null and estado in ('nueva', 'espera')
           order by creado_en loop
    if ac_ubicar(x.id) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Al llegar una inscripción presencial, se ubica sola.
create or replace function public.ac_al_inscribir() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.modalidad = 'presencial' then
    perform ac_ubicar(new.id);
  end if;
  return null;
end $$;
drop trigger if exists ac_al_inscribir on public.ac_inscripciones;
create trigger ac_al_inscribir after insert on public.ac_inscripciones
  for each row execute function public.ac_al_inscribir();

-- Quien no es jefe solo cambia notas y la asistencia de su lista (por ahora, notas).
create or replace function public.ac_proteger_inscripcion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.actualizado_en := now();
  new.creado_en := old.creado_en;
  if auth.uid() is not null and not ac_jefe() and pg_trigger_depth() <= 1 then
    if (to_jsonb(new) - 'notas' - 'actualizado_en') is distinct from (to_jsonb(old) - 'notas' - 'actualizado_en') then
      raise exception 'Solo el jefe de Academy cambia la inscripción.';
    end if;
  end if;
  if new.grupo_id is not null and new.estado in ('nueva', 'espera') then new.estado := 'asignada'; end if;
  if new.grupo_id is null and new.estado = 'asignada' then new.estado := 'espera'; end if;
  return new;
end $$;
drop trigger if exists ac_proteger_inscripcion on public.ac_inscripciones;
create trigger ac_proteger_inscripcion before update on public.ac_inscripciones
  for each row execute function public.ac_proteger_inscripcion();

alter table public.ac_grupos enable row level security;
alter table public.ac_inscripciones enable row level security;

drop policy if exists ac_grupos_ver on public.ac_grupos;
create policy ac_grupos_ver on public.ac_grupos for select to authenticated
  using (ac_equipo() or mentor_id = auth.uid());
drop policy if exists ac_grupos_crear on public.ac_grupos;
create policy ac_grupos_crear on public.ac_grupos for insert to authenticated with check (ac_jefe());
drop policy if exists ac_grupos_editar on public.ac_grupos;
create policy ac_grupos_editar on public.ac_grupos for update to authenticated using (ac_jefe()) with check (ac_jefe());
drop policy if exists ac_grupos_borrar on public.ac_grupos;
create policy ac_grupos_borrar on public.ac_grupos for delete to authenticated using (ac_jefe());

-- El área Academy ve todas; un mentor de fuera del área, solo las de sus grupos.
drop policy if exists ac_inscripciones_ver on public.ac_inscripciones;
create policy ac_inscripciones_ver on public.ac_inscripciones for select to authenticated
  using (ac_equipo() or (grupo_id is not null and ac_mentor_de(grupo_id)));
drop policy if exists ac_inscripciones_crear on public.ac_inscripciones;
create policy ac_inscripciones_crear on public.ac_inscripciones for insert to authenticated with check (ac_jefe());
drop policy if exists ac_inscripciones_editar on public.ac_inscripciones;
create policy ac_inscripciones_editar on public.ac_inscripciones for update to authenticated
  using (ac_equipo() or (grupo_id is not null and ac_mentor_de(grupo_id)))
  with check (ac_equipo() or (grupo_id is not null and ac_mentor_de(grupo_id)));
drop policy if exists ac_inscripciones_borrar on public.ac_inscripciones;
create policy ac_inscripciones_borrar on public.ac_inscripciones for delete to authenticated using (ac_jefe());

grant select, insert, update, delete on public.ac_grupos, public.ac_inscripciones to authenticated;
grant all on public.ac_grupos, public.ac_inscripciones to service_role;
grant execute on function public.ac_jefe(), public.ac_equipo(), public.ac_mentor_de(uuid), public.ac_es_mentor(),
  public.ac_edad(date), public.ac_ubicar_pendientes() to authenticated, service_role;
revoke execute on function public.ac_ubicar(uuid) from public, anon, authenticated;
grant execute on function public.ac_ubicar(uuid) to service_role;

-- ---------------------------------------------------------------------
-- 4. Conexión con Google (Drive y Sheets de direccion.general@astrabolivia.org)
--    Sin políticas: solo la lee y escribe el servidor (service role). Nadie la ve desde el navegador.
-- ---------------------------------------------------------------------
create table if not exists public.google_conexion (
  id                 int primary key default 1 check (id = 1),
  cuenta             text not null,              -- correo conectado
  refresh_token      text not null,
  carpeta_raiz_id    text,                       -- carpeta "Portal ASTRA" en Drive
  hoja_academy_id    text,                       -- hoja "Academy · Inscripciones (respaldo)"
  respaldo_pendiente boolean not null default true,
  ultimo_respaldo    timestamptz,
  ultimo_error       text,
  conectado_por      uuid references public.perfiles(id) on delete set null,
  conectado_en       timestamptz not null default now()
);

-- Carpetas que el portal ya creó en Drive (clave → id): "academy", "arl/pruebas/<id>", ...
create table if not exists public.google_carpetas (
  clave     text primary key,
  drive_id  text not null,
  creado_en timestamptz not null default now()
);

alter table public.google_conexion enable row level security;
alter table public.google_carpetas enable row level security;
revoke all on public.google_conexion, public.google_carpetas from anon, authenticated;
grant all on public.google_conexion, public.google_carpetas to service_role;

-- Cualquier cambio en inscripciones o grupos deja el respaldo pendiente (el portal lo copia a la hoja).
create or replace function public.ac_marcar_respaldo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update google_conexion set respaldo_pendiente = true where id = 1 and not respaldo_pendiente;
  return null;
end $$;
drop trigger if exists ac_respaldo_inscripciones on public.ac_inscripciones;
create trigger ac_respaldo_inscripciones after insert or update or delete on public.ac_inscripciones
  for each statement execute function public.ac_marcar_respaldo();
drop trigger if exists ac_respaldo_grupos on public.ac_grupos;
create trigger ac_respaldo_grupos after insert or update or delete on public.ac_grupos
  for each statement execute function public.ac_marcar_respaldo();

-- =====================================================================
-- V4.3 (13 dic 2026) · Grupos presenciales por colegio y curso
--
-- Decisión de Victor: las clases presenciales de ASTRA Academy se dan en los colegios con los que ya trabajamos
-- (hoy: Despertar, Carachipampa y San Agustín). Cada grupo es de un colegio y de un nivel de dos cursos:
-- 1°–2°, 3°–4° y 5°–6° de primaria, y lo mismo en secundaria. En el formulario, el estudiante elige su colegio
-- y su curso, y ve solo los horarios de su colegio para su nivel.
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

alter table public.ac_grupos add column if not exists colegio text not null default '';
alter table public.ac_grupos add column if not exists nivel text;
alter table public.ac_grupos drop constraint if exists ac_grupos_nivel_check;
alter table public.ac_grupos add constraint ac_grupos_nivel_check
  check (nivel is null or nivel in ('primaria_1_2', 'primaria_3_4', 'primaria_5_6', 'secundaria_1_2', 'secundaria_3_4', 'secundaria_5_6'));
alter table public.ac_grupos alter column programa set default 'ASTRA Academy';
create index if not exists ac_grupos_colegio_idx on public.ac_grupos (lower(colegio), nivel) where abierto;

-- Nivel del grupo según el curso del estudiante: "3° de primaria" → primaria_3_4
create or replace function public.ac_nivel(curso text) returns text
language sql immutable as $$
  select case when curso ~* 'primaria' then 'primaria' when curso ~* 'secundaria' then 'secundaria' end
      || '_' ||
      case substring(curso from '([1-6])')::int when 1 then '1_2' when 2 then '1_2' when 3 then '3_4' when 4 then '3_4' when 5 then '5_6' when 6 then '5_6' end
$$;
grant execute on function public.ac_nivel(text) to anon, authenticated, service_role;

-- Ubicar: primero el grupo que eligió; si no, otro abierto de su colegio y nivel (o del mismo programa, en grupos
-- sin colegio) que acepte su edad y tenga cupo. Si no hay, queda "en espera".
create or replace function public.ac_ubicar(i uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  r ac_inscripciones;
  anios int;
  g uuid;
begin
  select * into r from ac_inscripciones where id = i;
  if r.id is null or r.modalidad <> 'presencial' or r.grupo_id is not null or r.estado in ('confirmada', 'baja') then
    return r.grupo_id;
  end if;
  anios := ac_edad(r.est_fecha_nacimiento);
  select x.id into g
  from ac_grupos x
  where x.abierto
    and (
      x.id = r.grupo_preferido_id
      or (
        (case when x.colegio <> '' then lower(trim(x.colegio)) = lower(trim(r.est_colegio))
              else lower(trim(x.programa)) = lower(trim(r.programa)) end)
        and (x.nivel is null or x.nivel = ac_nivel(r.est_curso))
      )
    )
    and (anios is null or ((x.edad_min is null or anios >= x.edad_min) and (x.edad_max is null or anios <= x.edad_max)))
    and (x.cupo is null or (select count(*) from ac_inscripciones o
                            where o.grupo_id = x.id and o.estado in ('asignada', 'confirmada')) < x.cupo)
  order by (x.id = r.grupo_preferido_id) desc, x.inicio nulls last, x.creado_en
  limit 1;
  update ac_inscripciones
     set grupo_id = g, estado = case when g is null then 'espera' else 'asignada' end
   where id = i;
  return g;
end $$;
revoke execute on function public.ac_ubicar(uuid) from public, anon, authenticated;
grant execute on function public.ac_ubicar(uuid) to service_role;

-- =====================================================================
-- V4.5 (13 dic 2026) · Notas de los estudiantes de Academy
--
-- Cada estudiante presencial tiene su perfil en la vista Academy del portal. Ahí los mentores van anotando
-- sus notas: una evaluación o actividad con calificación (0 a 100, opcional) y un comentario.
-- · Las ve el área Academy y el mentor del grupo del estudiante (aunque no sea del área).
-- · Las escriben esas mismas personas; cada nota la corrige o borra quien la escribió o el jefe de Academy.
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

create table if not exists public.ac_notas (
  id             uuid primary key default gen_random_uuid(),
  inscripcion_id uuid not null references public.ac_inscripciones(id) on delete cascade,
  autor_id       uuid references public.perfiles(id) on delete set null,
  fecha          date not null default ((now() at time zone 'America/La_Paz')::date),
  titulo         text not null check (char_length(trim(titulo)) between 1 and 120), -- "Lanzamiento de cohete de agua"
  calificacion   numeric(5,2) check (calificacion is null or calificacion between 0 and 100),
  comentario     text not null default '',
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists ac_notas_inscripcion_idx on public.ac_notas (inscripcion_id, fecha desc);

-- ¿Puede ver (y anotar en) el perfil de este estudiante? Área Academy, o el mentor de su grupo.
create or replace function public.ac_ve_inscripcion(i uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select ac_equipo() or exists (
    select 1 from ac_inscripciones x where x.id = i and x.grupo_id is not null and ac_mentor_de(x.grupo_id))
$$;

-- El autor es siempre quien escribe; no cambia de estudiante.
create or replace function public.ac_antes_de_nota() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.autor_id := coalesce(auth.uid(), new.autor_id);
  else
    new.autor_id := old.autor_id;
    new.inscripcion_id := old.inscripcion_id;
    new.creado_en := old.creado_en;
  end if;
  new.actualizado_en := now();
  return new;
end $$;
drop trigger if exists ac_antes_de_nota on public.ac_notas;
create trigger ac_antes_de_nota before insert or update on public.ac_notas
  for each row execute function public.ac_antes_de_nota();

alter table public.ac_notas enable row level security;
drop policy if exists ac_notas_ver on public.ac_notas;
create policy ac_notas_ver on public.ac_notas for select to authenticated using (ac_ve_inscripcion(inscripcion_id));
drop policy if exists ac_notas_crear on public.ac_notas;
create policy ac_notas_crear on public.ac_notas for insert to authenticated with check (ac_ve_inscripcion(inscripcion_id));
drop policy if exists ac_notas_editar on public.ac_notas;
create policy ac_notas_editar on public.ac_notas for update to authenticated
  using (autor_id = auth.uid() or ac_jefe()) with check (ac_ve_inscripcion(inscripcion_id));
drop policy if exists ac_notas_borrar on public.ac_notas;
create policy ac_notas_borrar on public.ac_notas for delete to authenticated using (autor_id = auth.uid() or ac_jefe());

grant select, insert, update, delete on public.ac_notas to authenticated;
grant all on public.ac_notas to service_role;
grant execute on function public.ac_ve_inscripcion(uuid) to authenticated, service_role;

-- =====================================================================
-- V4.6 (14 dic 2026) · ASTRA House, fotos de estudiantes y avisos por correo
--
-- · ASTRA House (las oficinas de ASTRA Bolivia) funciona como un colegio más: sus grupos se crean con
--   colegio = "ASTRA House". Quien elige "Otro colegio" en el formulario va a los grupos de ASTRA House
--   de su nivel (su colegio real queda guardado en est_colegio).
-- · ac_inscripciones.foto_path: foto del estudiante en el bucket privado academy-fotos (<inscripcion_id>/<archivo>).
--   La suben el jefe de Academy y el admin; la ven quienes ven al estudiante. Sin foto, el portal muestra un avatar.
-- · ac_inscripciones.avisado_en: cuándo se avisó por correo al jefe de Academy y al mentor de la inscripción nueva.
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

alter table public.ac_inscripciones add column if not exists foto_path text;
alter table public.ac_inscripciones add column if not exists avisado_en timestamptz;
-- Las inscripciones que ya existían no generan correos de golpe.
update public.ac_inscripciones set avisado_en = creado_en where avisado_en is null and creado_en < now() - interval '1 minute';
create index if not exists ac_inscripciones_por_avisar_idx on public.ac_inscripciones (creado_en) where avisado_en is null;

-- ---------------------------------------------------------------------
-- Ubicar: su colegio y nivel; si su colegio no tiene grupos con ASTRA, los de ASTRA House de su nivel.
-- ---------------------------------------------------------------------
create or replace function public.ac_ubicar(i uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  r ac_inscripciones;
  anios int;
  g uuid;
  colegio_con_astra boolean;
begin
  select * into r from ac_inscripciones where id = i;
  if r.id is null or r.modalidad <> 'presencial' or r.grupo_id is not null or r.estado in ('confirmada', 'baja') then
    return r.grupo_id;
  end if;
  anios := ac_edad(r.est_fecha_nacimiento);
  colegio_con_astra := exists (select 1 from ac_grupos y where y.colegio <> '' and lower(trim(y.colegio)) = lower(trim(r.est_colegio)));
  select x.id into g
  from ac_grupos x
  where x.abierto
    and (
      x.id = r.grupo_preferido_id
      or (
        (case
           when x.colegio = '' then lower(trim(x.programa)) = lower(trim(r.programa))
           when colegio_con_astra then lower(trim(x.colegio)) = lower(trim(r.est_colegio))
           else lower(trim(x.colegio)) = 'astra house'
         end)
        and (x.nivel is null or x.nivel = ac_nivel(r.est_curso))
      )
    )
    and (anios is null or ((x.edad_min is null or anios >= x.edad_min) and (x.edad_max is null or anios <= x.edad_max)))
    and (x.cupo is null or (select count(*) from ac_inscripciones o
                            where o.grupo_id = x.id and o.estado in ('asignada', 'confirmada')) < x.cupo)
  order by (x.id = r.grupo_preferido_id) desc, x.inicio nulls last, x.creado_en
  limit 1;
  update ac_inscripciones
     set grupo_id = g, estado = case when g is null then 'espera' else 'asignada' end
   where id = i;
  return g;
end $$;
revoke execute on function public.ac_ubicar(uuid) from public, anon, authenticated;
grant execute on function public.ac_ubicar(uuid) to service_role;

-- ---------------------------------------------------------------------
-- Fotos de estudiantes (bucket privado)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('academy-fotos', 'academy-fotos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create or replace function public.ac_inscripcion_de_ruta(ruta text) returns uuid
language plpgsql immutable as $$
begin
  return split_part(ruta, '/', 1)::uuid;
exception when others then
  return null;
end $$;
grant execute on function public.ac_inscripcion_de_ruta(text) to authenticated, service_role;

drop policy if exists ac_fotos_ver on storage.objects;
create policy ac_fotos_ver on storage.objects for select to authenticated
  using (bucket_id = 'academy-fotos' and ac_ve_inscripcion(ac_inscripcion_de_ruta(name)));
drop policy if exists ac_fotos_subir on storage.objects;
create policy ac_fotos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'academy-fotos' and ac_jefe() and ac_inscripcion_de_ruta(name) is not null);
drop policy if exists ac_fotos_cambiar on storage.objects;
create policy ac_fotos_cambiar on storage.objects for update to authenticated
  using (bucket_id = 'academy-fotos' and ac_jefe());
drop policy if exists ac_fotos_borrar on storage.objects;
create policy ac_fotos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'academy-fotos' and ac_jefe());

-- =====================================================================
-- V4.7 (14 dic 2026) · Talleres separados de los cursos modulares
--
-- · ac_grupos.tipo: 'modular' (los grupos de siempre: un colegio y un nivel de dos cursos) o 'taller'.
--   Los grupos que ya existen quedan como 'modular': no cambia nada de cómo se guardan.
-- · Talleres: funcionan por edades. Se eligen los cursos que acepta (ac_grupos.cursos, uno o varios, p. ej.
--   {"3° de primaria","4° de primaria","5° de primaria"}) y pueden ser de un colegio o abiertos a estudiantes
--   de cualquier colegio (ac_grupos.para_todos). Se enlazan con su taller del área (iniciativa_id).
-- · Varios mentores por grupo (modular o taller): mentor_id sigue siendo el principal y ac_grupo_mentores
--   guarda a los demás. Todos ven su grupo, sus estudiantes y escriben notas, igual que el principal.
-- · ac_inscripciones.oferta: lo que eligió la familia en el formulario ('modular' o 'taller').
-- · Un evento de Academy de tipo "taller" o "curso" (p. ej. Talleres de Verano - OAS) crea solo su taller o
--   curso en "Tareas y talleres" (iniciativas.evento_id), para que se reconozca como tal.
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tipo de grupo, cursos del taller y talleres abiertos a cualquier colegio
-- ---------------------------------------------------------------------
alter table public.ac_grupos add column if not exists tipo text not null default 'modular';
alter table public.ac_grupos drop constraint if exists ac_grupos_tipo_check;
alter table public.ac_grupos add constraint ac_grupos_tipo_check check (tipo in ('modular', 'taller'));
alter table public.ac_grupos add column if not exists cursos text[] not null default '{}';
alter table public.ac_grupos add column if not exists para_todos boolean not null default false;
create index if not exists ac_grupos_tipo_idx on public.ac_grupos (tipo, abierto);

alter table public.ac_inscripciones add column if not exists oferta text not null default 'modular';
alter table public.ac_inscripciones drop constraint if exists ac_inscripciones_oferta_check;
alter table public.ac_inscripciones add constraint ac_inscripciones_oferta_check check (oferta in ('modular', 'taller'));

-- ---------------------------------------------------------------------
-- 2. Más de un mentor por grupo
-- ---------------------------------------------------------------------
create table if not exists public.ac_grupo_mentores (
  grupo_id  uuid not null references public.ac_grupos(id) on delete cascade,
  perfil_id uuid not null references public.perfiles(id) on delete cascade,
  creado_en timestamptz not null default now(),
  primary key (grupo_id, perfil_id)
);
create index if not exists ac_grupo_mentores_perfil_idx on public.ac_grupo_mentores (perfil_id);

-- Mentor de este grupo (principal o uno más), aunque no sea del área Academy
create or replace function public.ac_mentor_de(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select es_activo() and (
    exists (select 1 from ac_grupos where id = g and mentor_id = auth.uid())
    or exists (select 1 from ac_grupo_mentores where grupo_id = g and perfil_id = auth.uid()))
$$;

create or replace function public.ac_es_mentor() returns boolean
language sql stable security definer set search_path = public as $$
  select es_activo() and (
    exists (select 1 from ac_grupos where mentor_id = auth.uid())
    or exists (select 1 from ac_grupo_mentores where perfil_id = auth.uid()))
$$;

drop policy if exists ac_grupos_ver on public.ac_grupos;
create policy ac_grupos_ver on public.ac_grupos for select to authenticated
  using (ac_equipo() or mentor_id = auth.uid() or ac_mentor_de(id));

alter table public.ac_grupo_mentores enable row level security;
drop policy if exists ac_grupo_mentores_ver on public.ac_grupo_mentores;
create policy ac_grupo_mentores_ver on public.ac_grupo_mentores for select to authenticated
  using (ac_equipo() or ac_mentor_de(grupo_id));
drop policy if exists ac_grupo_mentores_crear on public.ac_grupo_mentores;
create policy ac_grupo_mentores_crear on public.ac_grupo_mentores for insert to authenticated with check (ac_jefe());
drop policy if exists ac_grupo_mentores_borrar on public.ac_grupo_mentores;
create policy ac_grupo_mentores_borrar on public.ac_grupo_mentores for delete to authenticated using (ac_jefe());

grant select, insert, delete on public.ac_grupo_mentores to authenticated;
grant all on public.ac_grupo_mentores to service_role;
grant execute on function public.ac_mentor_de(uuid), public.ac_es_mentor() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 3. Ubicar según la oferta: curso modular (colegio + nivel) o taller (cursos que acepta + edad)
-- ---------------------------------------------------------------------
create or replace function public.ac_ubicar(i uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  r ac_inscripciones;
  anios int;
  g uuid;
  colegio_con_astra boolean;
begin
  select * into r from ac_inscripciones where id = i;
  if r.id is null or r.modalidad <> 'presencial' or r.grupo_id is not null or r.estado in ('confirmada', 'baja') then
    return r.grupo_id;
  end if;
  anios := ac_edad(r.est_fecha_nacimiento);
  -- ¿Su colegio tiene grupos de ASTRA de lo que pidió? Si no, va a ASTRA House.
  colegio_con_astra := exists (select 1 from ac_grupos y
                               where y.tipo = r.oferta and y.colegio <> '' and lower(trim(y.colegio)) = lower(trim(r.est_colegio)));
  select x.id into g
  from ac_grupos x
  where x.abierto
    and x.tipo = r.oferta
    and (
      x.id = r.grupo_preferido_id
      or (
        x.tipo = 'modular'
        and (case
               when x.colegio = '' then lower(trim(x.programa)) = lower(trim(r.programa))
               when colegio_con_astra then lower(trim(x.colegio)) = lower(trim(r.est_colegio))
               else lower(trim(x.colegio)) = 'astra house'
             end)
        and (x.nivel is null or x.nivel = ac_nivel(r.est_curso))
      )
      or (
        x.tipo = 'taller'
        and (x.para_todos or x.colegio = ''
             or lower(trim(x.colegio)) = lower(trim(r.est_colegio))
             or (not colegio_con_astra and lower(trim(x.colegio)) = 'astra house'))
        and (cardinality(x.cursos) = 0 or r.est_curso = any (x.cursos))
      )
    )
    and (anios is null or ((x.edad_min is null or anios >= x.edad_min) and (x.edad_max is null or anios <= x.edad_max)))
    and (x.cupo is null or (select count(*) from ac_inscripciones o
                            where o.grupo_id = x.id and o.estado in ('asignada', 'confirmada')) < x.cupo)
  order by (x.id = r.grupo_preferido_id) desc, x.inicio nulls last, x.creado_en
  limit 1;
  update ac_inscripciones
     set grupo_id = g, estado = case when g is null then 'espera' else 'asignada' end
   where id = i;
  return g;
end $$;
revoke execute on function public.ac_ubicar(uuid) from public, anon, authenticated;
grant execute on function public.ac_ubicar(uuid) to service_role;

-- ---------------------------------------------------------------------
-- 4. Eventos de Academy de tipo taller o curso → su taller/curso en "Tareas y talleres"
-- ---------------------------------------------------------------------
create or replace function public.ac_iniciativa_de_evento() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.tipo not in ('taller', 'curso') or new.area_id is distinct from area_por_clave('academy') then
    return new;
  end if;
  if exists (select 1 from iniciativas where evento_id = new.id) then
    -- Si cambian las fechas del evento, el taller las sigue.
    update iniciativas set fecha_inicio = new.fecha, fecha_fin = coalesce(new.fecha_fin, new.fecha)
     where evento_id = new.id and (fecha_inicio is distinct from new.fecha or fecha_fin is distinct from coalesce(new.fecha_fin, new.fecha));
  else
    insert into iniciativas (area_id, tipo, nombre, descripcion, fecha_inicio, fecha_fin, creado_por, evento_id)
    values (new.area_id, new.tipo, left(new.titulo, 120), nullif(trim(coalesce(new.lugar, '')), ''),
            new.fecha, coalesce(new.fecha_fin, new.fecha), new.creado_por, new.id);
  end if;
  return new;
end $$;

drop trigger if exists ac_iniciativa_de_evento on public.eventos;
create trigger ac_iniciativa_de_evento after insert or update of tipo, fecha, fecha_fin, area_id on public.eventos
  for each row execute function public.ac_iniciativa_de_evento();

-- Eventos que ya existían: se enlazan con el taller/curso del área que tiene las mismas fechas, o se crea uno.
do $$
declare
  e record;
  ini uuid;
begin
  for e in select ev.* from eventos ev
           where ev.tipo in ('taller', 'curso') and ev.area_id = area_por_clave('academy')
             and not exists (select 1 from iniciativas i where i.evento_id = ev.id) loop
    select i.id into ini from iniciativas i
     where i.area_id = e.area_id and i.tipo = e.tipo and i.evento_id is null and i.fecha_inicio = e.fecha
     order by i.creado_en limit 1;
    if ini is not null then
      update iniciativas set evento_id = e.id where id = ini;
    else
      insert into iniciativas (area_id, tipo, nombre, descripcion, fecha_inicio, fecha_fin, creado_por, evento_id)
      values (e.area_id, e.tipo, left(e.titulo, 120), nullif(trim(coalesce(e.lugar, '')), ''),
              e.fecha, coalesce(e.fecha_fin, e.fecha), e.creado_por, e.id);
    end if;
  end loop;
end $$;

-- =====================================================================
-- V4.7b (14 dic 2026) · Los eventos de tipo taller se reconocen como talleres de Academy
--
-- Corrige V4.7: si el evento ya tenía una iniciativa de OTRA área (p. ej. la campaña de Marketing
-- "Talleres de Verano - OAS"), no se creaba ni se enlazaba su taller de Academy. Ahora solo cuenta la de Academy.
-- · Enlaza los eventos de Academy de tipo taller/curso con el taller/curso de Academy de las mismas fechas
--   (p. ej. "Taller oas"); si no hay, lo crea. Así no hay que crear el taller dos veces.
-- · Los grupos que estaban enlazados a un taller pero guardados como curso modular pasan a ser grupos de taller
--   (sus cursos salen de su nivel; sus inscripciones quedan con oferta "taller").
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

create or replace function public.ac_iniciativa_de_evento() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.tipo not in ('taller', 'curso') or new.area_id is distinct from area_por_clave('academy') then
    return new;
  end if;
  if exists (select 1 from iniciativas where evento_id = new.id and area_id = new.area_id) then
    -- Si cambian las fechas del evento, el taller las sigue.
    update iniciativas set fecha_inicio = new.fecha, fecha_fin = coalesce(new.fecha_fin, new.fecha)
     where evento_id = new.id and area_id = new.area_id
       and (fecha_inicio is distinct from new.fecha or fecha_fin is distinct from coalesce(new.fecha_fin, new.fecha));
  else
    insert into iniciativas (area_id, tipo, nombre, descripcion, fecha_inicio, fecha_fin, creado_por, evento_id)
    values (new.area_id, new.tipo, left(new.titulo, 120), nullif(trim(coalesce(new.lugar, '')), ''),
            new.fecha, coalesce(new.fecha_fin, new.fecha), new.creado_por, new.id);
  end if;
  return new;
end $$;

drop trigger if exists ac_iniciativa_de_evento on public.eventos;
create trigger ac_iniciativa_de_evento after insert or update of tipo, fecha, fecha_fin, area_id on public.eventos
  for each row execute function public.ac_iniciativa_de_evento();

-- Eventos de Academy sin su taller/curso de Academy: se enlaza el de las mismas fechas, o se crea uno.
do $$
declare
  e record;
  ini uuid;
begin
  for e in select ev.* from eventos ev
           where ev.tipo in ('taller', 'curso') and ev.area_id = area_por_clave('academy')
             and not exists (select 1 from iniciativas i where i.evento_id = ev.id and i.area_id = ev.area_id) loop
    select i.id into ini from iniciativas i
     where i.area_id = e.area_id and i.tipo = e.tipo and i.evento_id is null and i.fecha_inicio = e.fecha
     order by i.creado_en limit 1;
    if ini is not null then
      update iniciativas set evento_id = e.id where id = ini;
    else
      insert into iniciativas (area_id, tipo, nombre, descripcion, fecha_inicio, fecha_fin, creado_por, evento_id)
      values (e.area_id, e.tipo, left(e.titulo, 120), nullif(trim(coalesce(e.lugar, '')), ''),
              e.fecha, coalesce(e.fecha_fin, e.fecha), e.creado_por, e.id);
    end if;
  end loop;
end $$;

-- Grupos enlazados a un taller pero guardados como curso modular → grupo de taller.
with pasan as (
  update ac_grupos g
     set tipo = 'taller',
         cursos = case when g.nivel ~ '^(primaria|secundaria)_[1-6]_[1-6]$'
                       then array[split_part(g.nivel, '_', 2) || '° de ' || split_part(g.nivel, '_', 1),
                                  split_part(g.nivel, '_', 3) || '° de ' || split_part(g.nivel, '_', 1)]
                       else g.cursos end,
         nivel = null
    from iniciativas i
   where i.id = g.iniciativa_id and i.tipo = 'taller' and g.tipo = 'modular'
  returning g.id
)
update ac_inscripciones s set oferta = 'taller'
  from pasan where s.grupo_id = pasan.id and s.oferta <> 'taller';

-- =====================================================================
-- V4.8 (14 dic 2026) · Fecha de fin de los grupos (cursos modulares y talleres)
--
-- · ac_grupos.fin: último día de clases (opcional; no puede ser antes del inicio).
-- · Un grupo que ya terminó no recibe inscripciones nuevas (ac_ubicar lo salta; el formulario no lo muestra).
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

alter table public.ac_grupos add column if not exists fin date;
alter table public.ac_grupos drop constraint if exists ac_grupos_fin_check;
alter table public.ac_grupos add constraint ac_grupos_fin_check check (fin is null or inicio is null or fin >= inicio);

create or replace function public.ac_ubicar(i uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  r ac_inscripciones;
  anios int;
  g uuid;
  colegio_con_astra boolean;
  hoy date := (now() at time zone 'America/La_Paz')::date;
begin
  select * into r from ac_inscripciones where id = i;
  if r.id is null or r.modalidad <> 'presencial' or r.grupo_id is not null or r.estado in ('confirmada', 'baja') then
    return r.grupo_id;
  end if;
  anios := ac_edad(r.est_fecha_nacimiento);
  -- ¿Su colegio tiene grupos de ASTRA de lo que pidió? Si no, va a ASTRA House.
  colegio_con_astra := exists (select 1 from ac_grupos y
                               where y.tipo = r.oferta and y.colegio <> '' and lower(trim(y.colegio)) = lower(trim(r.est_colegio)));
  select x.id into g
  from ac_grupos x
  where x.abierto
    and x.tipo = r.oferta
    and (x.fin is null or x.fin >= hoy)
    and (
      x.id = r.grupo_preferido_id
      or (
        x.tipo = 'modular'
        and (case
               when x.colegio = '' then lower(trim(x.programa)) = lower(trim(r.programa))
               when colegio_con_astra then lower(trim(x.colegio)) = lower(trim(r.est_colegio))
               else lower(trim(x.colegio)) = 'astra house'
             end)
        and (x.nivel is null or x.nivel = ac_nivel(r.est_curso))
      )
      or (
        x.tipo = 'taller'
        and (x.para_todos or x.colegio = ''
             or lower(trim(x.colegio)) = lower(trim(r.est_colegio))
             or (not colegio_con_astra and lower(trim(x.colegio)) = 'astra house'))
        and (cardinality(x.cursos) = 0 or r.est_curso = any (x.cursos))
      )
    )
    and (anios is null or ((x.edad_min is null or anios >= x.edad_min) and (x.edad_max is null or anios <= x.edad_max)))
    and (x.cupo is null or (select count(*) from ac_inscripciones o
                            where o.grupo_id = x.id and o.estado in ('asignada', 'confirmada')) < x.cupo)
  order by (x.id = r.grupo_preferido_id) desc, x.inicio nulls last, x.creado_en
  limit 1;
  update ac_inscripciones
     set grupo_id = g, estado = case when g is null then 'espera' else 'asignada' end
   where id = i;
  return g;
end $$;
revoke execute on function public.ac_ubicar(uuid) from public, anon, authenticated;
grant execute on function public.ac_ubicar(uuid) to service_role;


-- =====================================================================
-- V4.9 (14 dic 2026): copia de supabase/migraciones/2026-12-14-v4.9-marketing-publicaciones.sql
-- =====================================================================
-- =====================================================================
-- V4.9 (14 dic 2026) · Marketing: publicaciones más completas y como tareas
--
-- · Formatos nuevos: Carrusel, Divulgativo y Post.
-- · Proporciones (ratios) de la publicación, varias a la vez: 9:16, 16:9, 3:4.
-- · Fecha de entrega (cuándo el responsable entrega al jefe), cuenta colaborativa,
--   cuentas etiquetadas y link de una publicación de referencia.
-- · Rol "Divulgador(a)" en el equipo de Marketing (ve las sesiones de grabación).
-- · Archivos de referencia de cada publicación (se guardan en el Drive de ASTRA).
-- · Cada publicación con responsable es también una TAREA de esa persona
--   (área Marketing, con su campaña). La tarea se actualiza sola desde la publicación.
-- · Registro de recordatorios enviados (correo el día que vence una tarea).
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

-- ---------- 1. Publicaciones: formatos y datos nuevos ----------
alter table public.mkt_piezas drop constraint if exists mkt_piezas_formato_check;
alter table public.mkt_piezas add constraint mkt_piezas_formato_check
  check (formato in ('grafica', 'carrusel', 'post', 'divulgativo', 'video_corto', 'video_largo'));

alter table public.mkt_piezas add column if not exists ratios text[] not null default '{}';
alter table public.mkt_piezas drop constraint if exists mkt_piezas_ratios_check;
alter table public.mkt_piezas add constraint mkt_piezas_ratios_check check (ratios <@ array['9:16', '16:9', '3:4']);

alter table public.mkt_piezas add column if not exists fecha_entrega   date;
alter table public.mkt_piezas add column if not exists colaboracion    text;
alter table public.mkt_piezas add column if not exists etiquetas       text;
alter table public.mkt_piezas add column if not exists referencia_link text;
alter table public.mkt_piezas drop constraint if exists mkt_piezas_referencia_link_check;
alter table public.mkt_piezas add constraint mkt_piezas_referencia_link_check
  check (referencia_link is null or referencia_link ~* '^https?://');

-- Los datos nuevos también son solo del jefe de Marketing.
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
     or new.video_id is distinct from old.video_id or new.creado_por is distinct from old.creado_por
     or new.ratios is distinct from old.ratios or new.fecha_entrega is distinct from old.fecha_entrega
     or new.colaboracion is distinct from old.colaboracion or new.etiquetas is distinct from old.etiquetas
     or new.referencia_link is distinct from old.referencia_link then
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

-- ---------- 2. Rol "Divulgador(a)" ----------
alter table public.mkt_roles drop constraint if exists mkt_roles_rol_check;
alter table public.mkt_roles add constraint mkt_roles_rol_check
  check (rol in ('produccion_audiovisual', 'diseno_grafico', 'edicion_video', 'gestion_redes', 'divulgador'));

-- Quien divulga sale en los videos: ve las sesiones de grabación y sus guiones.
create or replace function public.mkt_ve_grabaciones() returns boolean
language sql stable security definer set search_path = public as $$
  select mkt_jefe() or mkt_tiene_rol('produccion_audiovisual') or mkt_tiene_rol('gestion_redes') or mkt_tiene_rol('divulgador')
$$;

-- ---------- 3. Archivos de referencia (viven en el Drive de ASTRA) ----------
create table if not exists public.mkt_pieza_archivos (
  id         uuid primary key default gen_random_uuid(),
  pieza_id   uuid not null references public.mkt_piezas(id) on delete cascade,
  drive_id   text not null,
  nombre     text not null check (char_length(trim(nombre)) between 1 and 255),
  tipo       text,
  tamano     bigint,
  url        text not null check (url ~* '^https://'),
  subido_por uuid references public.perfiles(id) on delete set null,
  subido_en  timestamptz not null default now()
);
create index if not exists mkt_pieza_archivos_idx on public.mkt_pieza_archivos (pieza_id, subido_en);

-- Los ve el área de Marketing; los suben el jefe y el responsable de la publicación;
-- los quita el jefe o quien los subió.
alter table public.mkt_pieza_archivos enable row level security;
drop policy if exists mkt_archivos_ver on public.mkt_pieza_archivos;
create policy mkt_archivos_ver on public.mkt_pieza_archivos for select to authenticated
  using (en_area(area_por_clave('marketing')));
drop policy if exists mkt_archivos_crear on public.mkt_pieza_archivos;
create policy mkt_archivos_crear on public.mkt_pieza_archivos for insert to authenticated
  with check (subido_por = auth.uid() and (mkt_jefe() or exists (
    select 1 from mkt_piezas p where p.id = pieza_id and p.responsable_id = auth.uid() and en_area(area_por_clave('marketing')))));
drop policy if exists mkt_archivos_borrar on public.mkt_pieza_archivos;
create policy mkt_archivos_borrar on public.mkt_pieza_archivos for delete to authenticated
  using (mkt_jefe() or subido_por = auth.uid());

grant select, insert, delete on public.mkt_pieza_archivos to authenticated;
grant all on public.mkt_pieza_archivos to service_role;

-- ---------- 4. Cada publicación con responsable es una tarea ----------
alter table public.tareas add column if not exists pieza_id uuid references public.mkt_piezas(id) on delete cascade;
create unique index if not exists tareas_pieza_idx on public.tareas (pieza_id);

-- Crea, actualiza o quita la tarea de una publicación.
--   idea → pendiente · producción / con cambios → en progreso · para visto bueno → en revisión
--   aprobada, programada o publicada → completada.
-- Entrega = fecha de entrega (o, si no hay, la fecha de publicación).
create or replace function public.mkt_sincronizar_tarea(p public.mkt_piezas) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_area   uuid := area_por_clave('marketing');
  v_estado estado_tarea;
  v_avance int;
  v_ini    uuid;
begin
  if p.responsable_id is null or v_area is null then
    delete from tareas where pieza_id = p.id;
    return;
  end if;
  v_estado := case p.estado
    when 'idea' then 'pendiente' when 'produccion' then 'en_progreso' when 'cambios' then 'en_progreso'
    when 'revision' then 'en_revision' else 'completada' end;
  v_avance := case p.estado
    when 'idea' then 0 when 'produccion' then 30 when 'cambios' then 60 when 'revision' then 80 else 100 end;
  select id into v_ini from iniciativas where id = p.iniciativa_id and area_id = v_area;

  insert into tareas as t (pieza_id, titulo, descripcion, area_id, responsable_id, creado_por,
                           fecha_entrega, estado, avance, iniciativa_id)
  values (p.id, left('Publicación: ' || p.titulo, 160), p.copy, v_area, p.responsable_id, p.creado_por,
          coalesce(p.fecha_entrega, p.fecha), v_estado, v_avance, v_ini)
  on conflict (pieza_id) do update
    set titulo = excluded.titulo, descripcion = excluded.descripcion, area_id = excluded.area_id,
        responsable_id = excluded.responsable_id, creado_por = excluded.creado_por,
        fecha_inicio = null, fecha_entrega = excluded.fecha_entrega, estado = excluded.estado,
        avance = excluded.avance, iniciativa_id = excluded.iniciativa_id, proyecto_id = null
    where (t.titulo, t.descripcion, t.area_id, t.responsable_id, t.creado_por, t.fecha_inicio, t.fecha_entrega,
           t.estado, t.avance, t.iniciativa_id, t.proyecto_id)
          is distinct from
          (excluded.titulo, excluded.descripcion, excluded.area_id, excluded.responsable_id, excluded.creado_por,
           null::date, excluded.fecha_entrega, excluded.estado, excluded.avance, excluded.iniciativa_id, null::uuid);
end $$;
revoke all on function public.mkt_sincronizar_tarea(public.mkt_piezas) from public, anon, authenticated;

create or replace function public.mkt_pieza_tarea() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform mkt_sincronizar_tarea(new);
  return null;
end $$;
drop trigger if exists mkt_pieza_tarea on public.mkt_piezas;
create trigger mkt_pieza_tarea after insert or update on public.mkt_piezas
  for each row execute function public.mkt_pieza_tarea();

-- Las tareas de publicaciones no se tocan a mano: se actualizan desde la publicación.
create or replace function public.proteger_tarea() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.actualizado_en := now();
  -- Viene de la publicación de Marketing (o de una regla de la base): se permite.
  if pg_trigger_depth() > 1 then return new; end if;
  if auth.uid() is not null and (old.pieza_id is not null or new.pieza_id is not null) then
    raise exception 'Esta tarea es una publicación de Marketing: se actualiza desde la publicación.';
  end if;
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

-- Nadie crea a mano una tarea "de publicación".
create or replace function public.tarea_de_pieza() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.pieza_id is not null and auth.uid() is not null and pg_trigger_depth() <= 1 then
    raise exception 'Las tareas de publicaciones se crean desde Marketing.';
  end if;
  return new;
end $$;
drop trigger if exists tarea_de_pieza on public.tareas;
create trigger tarea_de_pieza before insert on public.tareas for each row execute function public.tarea_de_pieza();

-- Las publicaciones que ya tienen responsable pasan a ser tareas.
select count(*) from (select mkt_sincronizar_tarea(p) from public.mkt_piezas p) x;

-- ---------- 5. Recordatorios enviados (uno por tarea, persona y día) ----------
create table if not exists public.recordatorios_enviados (
  clave      text primary key,
  enviado_en timestamptz not null default now()
);
alter table public.recordatorios_enviados enable row level security;
revoke all on public.recordatorios_enviados from anon, authenticated;
grant all on public.recordatorios_enviados to service_role;

select
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'mkt_piezas'
     and column_name in ('ratios', 'fecha_entrega', 'colaboracion', 'etiquetas', 'referencia_link')) as columnas_nuevas,
  (select count(*) from public.tareas where pieza_id is not null) as publicaciones_como_tareas,
  (select count(*) from information_schema.tables where table_schema = 'public'
     and table_name in ('mkt_pieza_archivos', 'recordatorios_enviados')) as tablas_nuevas;


-- =====================================================================
-- V4.9b · Marketing: formato "Blog" en las publicaciones (15 dic 2026)
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================
alter table public.mkt_piezas drop constraint if exists mkt_piezas_formato_check;
alter table public.mkt_piezas add constraint mkt_piezas_formato_check
  check (formato in ('grafica', 'carrusel', 'post', 'divulgativo', 'blog', 'video_corto', 'video_largo'));

select pg_get_constraintdef(oid) as formatos
from pg_constraint where conname = 'mkt_piezas_formato_check';

-- =====================================================================
-- V5.0 · Blog de la web (astrabolivia.org/blog) escrito desde el portal (15 dic 2026)
-- · blog_editores: quién puede escribir (lo elige el admin en Portal → Blog).
-- · blog_articulos: artículos (borrador | publicado). La web lee solo los publicados
--   con la clave pública (anon) y solo las columnas que muestra.
-- · blog_ajustes: enlace "deploy hook" de Vercel para que la web se actualice al publicar
--   (solo lo lee el servidor con la service role).
-- · Bucket público "blog": portadas e imágenes de los artículos.
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

create table if not exists public.blog_editores (
  perfil_id uuid primary key references public.perfiles (id) on delete cascade,
  agregado_por uuid references public.perfiles (id) on delete set null default auth.uid(),
  agregado_en timestamptz not null default now()
);

-- ¿Puede escribir en el blog? El admin siempre; los demás, si el admin los eligió y están activos.
create or replace function public.blog_escritor() returns boolean
language sql stable security definer set search_path = public as $$
  select es_admin() or exists (
    select 1 from blog_editores e join perfiles p on p.id = e.perfil_id
    where e.perfil_id = auth.uid() and p.activo
  )
$$;
grant execute on function public.blog_escritor() to authenticated, service_role;

create table if not exists public.blog_articulos (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and position('volver' in slug) = 0),
  titulo text not null default '',
  bajada text not null default '',
  categoria text not null default 'astra'
    check (categoria in ('sector', 'astra', 'academy', 'rocket-lab', 'world', 'oas')),
  contenido_html text not null default '',
  contenido_json jsonb,
  portada_url text,
  portada_alt text not null default '',
  autor_nombre text not null default '',
  autor_cargo text not null default '',
  autor_foto_url text,
  destacado boolean not null default false,
  estado text not null default 'borrador' check (estado in ('borrador', 'publicado')),
  fecha date not null default ((now() at time zone 'America/La_Paz')::date),
  publicado_en timestamptz,
  creado_por uuid references public.perfiles (id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now(),
  actualizado_por uuid references public.perfiles (id) on delete set null,
  actualizado_en timestamptz not null default now(),
  -- Para publicar hace falta título, resumen y texto.
  constraint blog_articulos_listo check (
    estado = 'borrador'
    or (length(btrim(titulo)) > 0 and length(btrim(bajada)) > 0 and length(btrim(contenido_html)) > 0)
  )
);
create index if not exists blog_articulos_estado_fecha on public.blog_articulos (estado, fecha desc);

-- Fechas de edición y de publicación; un solo artículo destacado a la vez.
create or replace function public.blog_al_guardar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.actualizado_en := now();
  new.actualizado_por := coalesce(auth.uid(), new.actualizado_por);
  if new.estado = 'publicado' and new.publicado_en is null then
    new.publicado_en := now();
  end if;
  if new.destacado and (tg_op = 'INSERT' or not old.destacado) then
    update blog_articulos set destacado = false where id <> new.id and destacado;
  end if;
  return new;
end;
$$;
drop trigger if exists blog_al_guardar on public.blog_articulos;
create trigger blog_al_guardar before insert or update on public.blog_articulos
  for each row execute function public.blog_al_guardar();

create table if not exists public.blog_ajustes (
  id int primary key default 1 check (id = 1),
  deploy_hook text,
  actualizado_en timestamptz not null default now()
);
insert into public.blog_ajustes (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------
alter table public.blog_editores enable row level security;
alter table public.blog_articulos enable row level security;
alter table public.blog_ajustes enable row level security;

drop policy if exists blog_editores_ver on public.blog_editores;
create policy blog_editores_ver on public.blog_editores for select to authenticated
  using (es_admin() or perfil_id = auth.uid());
drop policy if exists blog_editores_agregar on public.blog_editores;
create policy blog_editores_agregar on public.blog_editores for insert to authenticated
  with check (es_admin());
drop policy if exists blog_editores_quitar on public.blog_editores;
create policy blog_editores_quitar on public.blog_editores for delete to authenticated
  using (es_admin());

-- La web (anon) solo ve lo publicado; el equipo del blog ve y edita todo.
drop policy if exists blog_publicados on public.blog_articulos;
create policy blog_publicados on public.blog_articulos for select to anon, authenticated
  using (estado = 'publicado');
drop policy if exists blog_ver on public.blog_articulos;
create policy blog_ver on public.blog_articulos for select to authenticated
  using (blog_escritor());
drop policy if exists blog_crear on public.blog_articulos;
create policy blog_crear on public.blog_articulos for insert to authenticated
  with check (blog_escritor());
drop policy if exists blog_editar on public.blog_articulos;
create policy blog_editar on public.blog_articulos for update to authenticated
  using (blog_escritor()) with check (blog_escritor());
-- Borra el admin o quien lo creó.
drop policy if exists blog_borrar on public.blog_articulos;
create policy blog_borrar on public.blog_articulos for delete to authenticated
  using (blog_escritor() and (es_admin() or creado_por = auth.uid()));

grant select, insert, delete on public.blog_editores to authenticated;
grant all on public.blog_editores to service_role;
grant select, insert, update, delete on public.blog_articulos to authenticated;
grant all on public.blog_articulos to service_role;
-- La web solo puede leer las columnas que muestra (no el borrador del editor ni quién lo creó).
revoke all on public.blog_articulos from anon;
grant select (id, slug, titulo, bajada, categoria, contenido_html, portada_url, portada_alt,
              autor_nombre, autor_cargo, autor_foto_url, destacado, estado, fecha, publicado_en, actualizado_en)
  on public.blog_articulos to anon;
grant all on public.blog_ajustes to service_role;

-- ---------------------------------------------------------------------
-- Imágenes (bucket público: la web las muestra sin iniciar sesión)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('blog', 'blog', true, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

drop policy if exists blog_imagenes_subir on storage.objects;
create policy blog_imagenes_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'blog' and blog_escritor());
drop policy if exists blog_imagenes_cambiar on storage.objects;
create policy blog_imagenes_cambiar on storage.objects for update to authenticated
  using (bucket_id = 'blog' and blog_escritor());
drop policy if exists blog_imagenes_borrar on storage.objects;
create policy blog_imagenes_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'blog' and blog_escritor());

select 'blog listo' as resultado,
       (select count(*) from public.blog_articulos) as articulos,
       (select count(*) from public.blog_editores) as editores;
