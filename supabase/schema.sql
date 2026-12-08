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
-- Agregado el 8 dic 2026: fotos, videos y links de referencia por tarea.
-- (Mismo contenido que supabase/migraciones/2026-12-08-archivos-y-links.sql)
-- =====================================================================
-- ¿Quien llama gestiona la tarea? (admin, o jefe del área de la tarea)
create or replace function public.gestiona_tarea(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from tareas t
    where t.id = tid
      and (mi_rol() = 'admin' or (mi_rol() = 'jefe' and t.area_id = mi_area()))
  )
$$;

-- Fotos y videos. El archivo vive en Storage (bucket privado "adjuntos"),
-- en la ruta <tarea_id>/<id-aleatorio>.<ext>; aquí se guarda su ficha.
create table public.adjuntos (
  id        uuid primary key default gen_random_uuid(),
  tarea_id  uuid not null references public.tareas(id) on delete cascade,
  autor_id  uuid references public.perfiles(id) on delete set null,
  ruta      text not null unique,
  nombre    text not null check (char_length(nombre) between 1 and 200),
  tipo      text not null check (tipo like 'image/%' or tipo like 'video/%'),
  tamano    bigint not null check (tamano > 0 and tamano <= 52428800),
  creado_en timestamptz not null default now(),
  check (ruta like tarea_id::text || '/%')
);
create index adjuntos_tarea_idx on public.adjuntos (tarea_id, creado_en);

-- Links de referencia (publicaciones, documentos, etc.).
create table public.enlaces (
  id        uuid primary key default gen_random_uuid(),
  tarea_id  uuid not null references public.tareas(id) on delete cascade,
  autor_id  uuid references public.perfiles(id) on delete set null,
  url       text not null check (url ~* '^https?://' and char_length(url) <= 2000),
  titulo    text check (char_length(titulo) <= 200),
  creado_en timestamptz not null default now()
);
create index enlaces_tarea_idx on public.enlaces (tarea_id, creado_en);

alter table public.adjuntos enable row level security;
alter table public.enlaces  enable row level security;

grant select, insert, delete on public.adjuntos, public.enlaces to authenticated;
grant all on public.adjuntos, public.enlaces to service_role;

-- Los ve y agrega quien puede ver la tarea (igual que las notas).
-- Borra quien lo subió, el admin o el jefe del área de la tarea.
create policy adjuntos_ver on public.adjuntos for select to authenticated using (es_activo() and puede_ver_tarea(tarea_id));
create policy adjuntos_crear on public.adjuntos for insert to authenticated with check (
  autor_id = auth.uid() and es_activo() and puede_ver_tarea(tarea_id)
);
create policy adjuntos_borrar on public.adjuntos for delete to authenticated using (
  es_activo() and (autor_id = auth.uid() or gestiona_tarea(tarea_id))
);

create policy enlaces_ver on public.enlaces for select to authenticated using (es_activo() and puede_ver_tarea(tarea_id));
create policy enlaces_crear on public.enlaces for insert to authenticated with check (
  autor_id = auth.uid() and es_activo() and puede_ver_tarea(tarea_id)
);
create policy enlaces_borrar on public.enlaces for delete to authenticated using (
  es_activo() and (autor_id = auth.uid() or gestiona_tarea(tarea_id))
);

-- Bucket privado. Nadie entra directo: el portal sube con URLs firmadas
-- y muestra los archivos con links temporales, después de revisar permisos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('adjuntos', 'adjuntos', false, 52428800, array['image/*', 'video/*'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
