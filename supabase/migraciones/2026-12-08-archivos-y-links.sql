-- =====================================================================
-- Fotos, videos y links de referencia dentro de cada tarea.
-- Se ejecuta UNA vez en Supabase → SQL Editor. No toca datos existentes.
-- (También quedó agregado al final de schema.sql para instalaciones nuevas.)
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

select 'listo' as resultado;
