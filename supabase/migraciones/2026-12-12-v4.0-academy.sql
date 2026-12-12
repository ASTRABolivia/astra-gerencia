-- =====================================================================
-- V4.0 (12 dic 2026) · ASTRA Academy: cursos en línea en la MISMA base del portal
--
-- Una sola base (este proyecto de Supabase) para:
--   · el Portal de Gerencia (equipo, por invitación),
--   · el Portal Academy (estudiantes, se registran solos),
--   · y, más adelante, la app móvil (usará estas mismas tablas y permisos).
--
-- Quién es quién (todos están en auth.users):
--   · Equipo     → fila en public.perfiles (como siempre; solo el admin la activa).
--   · Estudiante → fila en public.aca_estudiantes. NO tiene perfil, así que no ve nada del portal de gerencia.
--   · Una persona del equipo puede además inscribirse como estudiante (se crea su fila en aca_estudiantes).
--
-- Quién gestiona Academy:
--   · Jefe de Academy y admin: todo (crean, editan, publican, archivan, nombran docentes).
--   · Miembros del área Academy: crean cursos y editan los que enseñan; los envían a revisión.
--   · Videos, etapa 1 (demo): YouTube "No listado". El enlace va en aca_lecciones_contenido.youtube_url,
--     que solo leen los inscritos (o todos, en lecciones de vista previa). El video se ve dentro del portal.
--   · Videos, etapa 2: Bunny Stream (aca_videos + aca_lecciones.video_id). La base guarda solo el id del video
--     en Bunny y su estado; el enlace para verlo lo firma el servidor y solo se entrega a quien puede ver la lección.
--
-- Requiere V3 (áreas por clave). Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Estudiantes
-- ---------------------------------------------------------------------
create table if not exists public.aca_estudiantes (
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
-- cualquier otra (registro desde Academy o desde la app) nace como estudiante.
create or replace function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.raw_user_meta_data->>'portal', '') = 'gerencia' then
    insert into perfiles (id, email, nombre)
    values (new.id, new.email, coalesce(new.raw_user_meta_data->>'nombre', ''))
    on conflict (id) do nothing;
  else
    insert into aca_estudiantes (id, email, nombre)
    values (new.id, coalesce(new.email, ''), left(trim(coalesce(new.raw_user_meta_data->>'nombre', '')), 120))
    on conflict (id) do nothing;
  end if;
  return new;
end $$;

-- Si cambia el correo en auth, se actualiza en la ficha del estudiante.
create or replace function public.aca_sincronizar_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email then
    update aca_estudiantes set email = coalesce(new.email, '') where id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists aca_sincronizar_email on auth.users;
create trigger aca_sincronizar_email after update of email on auth.users
  for each row execute function public.aca_sincronizar_email();

-- ---------------------------------------------------------------------
-- 2. Cursos y contenido
-- ---------------------------------------------------------------------
create table if not exists public.aca_cursos (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  titulo         text not null check (char_length(trim(titulo)) between 2 and 140),
  resumen        text not null default '',
  descripcion    text not null default '',
  tema           text not null default 'astronomia'
    check (tema in ('astronomia', 'coheteria', 'planetaria', 'astrobiologia', 'fisica', 'satelites', 'otro')),
  nivel          text not null default 'basico' check (nivel in ('basico', 'intermedio', 'avanzado')),
  duracion_texto text not null default '',     -- "4 semanas"
  portada_path   text,                         -- en el bucket academy-portadas: <curso_id>/<archivo>
  estado         text not null default 'borrador' check (estado in ('borrador', 'revision', 'publicado', 'archivado')),
  destacado      boolean not null default false,
  gratuito       boolean not null default true, -- para cuando haya cursos de pago
  iniciativa_id  uuid references public.iniciativas(id) on delete set null, -- vínculo con "Cursos" del área Academy
  creado_por     uuid references public.perfiles(id) on delete set null,
  publicado_en   timestamptz,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists aca_cursos_estado_idx on public.aca_cursos (estado, destacado desc, publicado_en desc);

create table if not exists public.aca_curso_docentes (
  curso_id  uuid not null references public.aca_cursos(id) on delete cascade,
  perfil_id uuid not null references public.perfiles(id) on delete cascade,
  primary key (curso_id, perfil_id)
);

create table if not exists public.aca_modulos (
  id       uuid primary key default gen_random_uuid(),
  curso_id uuid not null references public.aca_cursos(id) on delete cascade,
  titulo   text not null check (char_length(trim(titulo)) between 1 and 140),
  orden    int not null default 0
);
create index if not exists aca_modulos_curso_idx on public.aca_modulos (curso_id, orden);

-- Videos subidos a Bunny Stream (uno por archivo subido; una lección apunta a uno).
create table if not exists public.aca_videos (
  id             uuid primary key default gen_random_uuid(),
  curso_id       uuid not null references public.aca_cursos(id) on delete cascade,
  bunny_video_id text not null unique,          -- "guid" del video en la biblioteca de Bunny
  titulo         text not null default '',
  estado         text not null default 'subiendo' check (estado in ('subiendo', 'procesando', 'listo', 'error')),
  duracion_seg   int check (duracion_seg is null or duracion_seg >= 0),
  subido_por     uuid references public.perfiles(id) on delete set null,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists aca_videos_curso_idx on public.aca_videos (curso_id);

-- Datos de la lección que ve cualquiera en el temario (título, tipo, duración).
create table if not exists public.aca_lecciones (
  id           uuid primary key default gen_random_uuid(),
  modulo_id    uuid not null references public.aca_modulos(id) on delete cascade,
  curso_id     uuid not null references public.aca_cursos(id) on delete cascade, -- lo llena un trigger
  titulo       text not null check (char_length(trim(titulo)) between 1 and 160),
  tipo         text not null default 'video' check (tipo in ('video', 'lectura', 'reto')),
  video_id     uuid references public.aca_videos(id) on delete set null,
  duracion_min int check (duracion_min is null or duracion_min between 0 and 600),
  vista_previa boolean not null default false, -- se ve sin inscribirse
  orden        int not null default 0
);
create index if not exists aca_lecciones_modulo_idx on public.aca_lecciones (modulo_id, orden);
create index if not exists aca_lecciones_curso_idx on public.aca_lecciones (curso_id);

-- Lo que solo ven los inscritos (o todos, si la lección es de vista previa): el texto.
create table if not exists public.aca_lecciones_contenido (
  leccion_id  uuid primary key references public.aca_lecciones(id) on delete cascade,
  curso_id    uuid not null references public.aca_cursos(id) on delete cascade, -- lo llena un trigger
  texto       text not null default '',
  youtube_url text                              -- alternativa a Bunny (video de YouTube no listado)
);

create table if not exists public.aca_recursos (
  id           uuid primary key default gen_random_uuid(),
  leccion_id   uuid not null references public.aca_lecciones(id) on delete cascade,
  curso_id     uuid not null references public.aca_cursos(id) on delete cascade, -- lo llena un trigger
  nombre       text not null check (char_length(trim(nombre)) between 1 and 160),
  archivo_path text,                            -- en el bucket academy-materiales: <curso_id>/<archivo>
  tamano_bytes bigint,
  enlace       text,
  creado_en    timestamptz not null default now(),
  check ((archivo_path is null) <> (enlace is null))
);
create index if not exists aca_recursos_leccion_idx on public.aca_recursos (leccion_id);

-- ---------------------------------------------------------------------
-- 3. Inscripciones y avance
-- ---------------------------------------------------------------------
create table if not exists public.aca_inscripciones (
  estudiante_id uuid not null references public.aca_estudiantes(id) on delete cascade,
  curso_id      uuid not null references public.aca_cursos(id) on delete cascade,
  origen        text not null default 'web' check (origen in ('web', 'app', 'equipo')),
  creado_en     timestamptz not null default now(),
  completado_en timestamptz,                    -- se llena solo al completar todas las lecciones
  primary key (estudiante_id, curso_id)
);
create index if not exists aca_inscripciones_curso_idx on public.aca_inscripciones (curso_id);

create table if not exists public.aca_progreso (
  estudiante_id  uuid not null references public.aca_estudiantes(id) on delete cascade,
  leccion_id     uuid not null references public.aca_lecciones(id) on delete cascade,
  curso_id       uuid not null references public.aca_cursos(id) on delete cascade, -- lo llena un trigger
  posicion_seg   int not null default 0 check (posicion_seg >= 0), -- para seguir el video donde quedó (web o app)
  completada_en  timestamptz,
  actualizado_en timestamptz not null default now(),
  primary key (estudiante_id, leccion_id)
);
create index if not exists aca_progreso_curso_idx on public.aca_progreso (estudiante_id, curso_id);

-- ---------------------------------------------------------------------
-- 4. Funciones de permisos
-- ---------------------------------------------------------------------
-- Jefe de Academy (o admin)
create or replace function public.aca_jefe() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(jefe_de(area_por_clave('academy')), false)
$$;

-- Del área Academy (o admin): puede crear cursos
create or replace function public.aca_equipo() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(en_area(area_por_clave('academy')), false)
$$;

-- Puede editar este curso: jefe/admin, o docente del curso que sigue en el área Academy
create or replace function public.aca_gestiona_curso(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select aca_jefe() or (aca_equipo() and exists (
    select 1 from aca_curso_docentes d where d.curso_id = c and d.perfil_id = auth.uid()))
$$;

create or replace function public.aca_es_estudiante() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from aca_estudiantes where id = auth.uid())
$$;

create or replace function public.aca_inscrito(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from aca_inscripciones where curso_id = c and estudiante_id = auth.uid())
$$;

create or replace function public.aca_estado(c uuid) returns text
language sql stable security definer set search_path = public as $$
  select estado from aca_cursos where id = c
$$;

-- El curso se ve: publicado; archivado solo para sus inscritos; cualquier estado para quien lo gestiona
create or replace function public.aca_curso_visible(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(aca_estado(c) = 'publicado', false)
      or (coalesce(aca_estado(c) = 'archivado', false) and aca_inscrito(c))
      or aca_gestiona_curso(c)
$$;

-- Puede ver el contenido de la lección (texto, materiales, video)
create or replace function public.aca_puede_ver_leccion(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from aca_lecciones x
    where x.id = l
      and (aca_gestiona_curso(x.curso_id)
           or (aca_curso_visible(x.curso_id) and (aca_inscrito(x.curso_id) or x.vista_previa)))
  )
$$;

-- El id de Bunny del video de una lección, solo si quien pregunta puede verla y el video está listo.
-- Lo usa el servidor (web o app) para firmar el enlace del reproductor.
create or replace function public.aca_video_de_leccion(l uuid) returns text
language sql stable security definer set search_path = public as $$
  select v.bunny_video_id
  from aca_lecciones x join aca_videos v on v.id = x.video_id
  where x.id = l and v.estado = 'listo' and aca_puede_ver_leccion(l)
$$;

-- El docente ve la ficha de los estudiantes inscritos en sus cursos
create or replace function public.aca_alumno_de_mis_cursos(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from aca_inscripciones i where i.estudiante_id = e and aca_gestiona_curso(i.curso_id))
$$;

-- ---------------------------------------------------------------------
-- 5. Triggers
-- ---------------------------------------------------------------------
create or replace function public.aca_tocar() returns trigger
language plpgsql set search_path = public as $$
begin
  new.actualizado_en := now();
  return new;
end $$;

drop trigger if exists aca_estudiantes_tocar on public.aca_estudiantes;
create trigger aca_estudiantes_tocar before update on public.aca_estudiantes
  for each row execute function public.aca_tocar();
drop trigger if exists aca_videos_tocar on public.aca_videos;
create trigger aca_videos_tocar before update on public.aca_videos
  for each row execute function public.aca_tocar();

-- El estudiante no cambia su id ni su correo (el correo se cambia en la cuenta y se sincroniza solo).
create or replace function public.aca_proteger_estudiante() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- (pg_trigger_depth() > 1: el cambio viene de la sincronización con auth.users, se permite)
  if auth.uid() is not null and not aca_jefe() and pg_trigger_depth() <= 1
     and (new.id is distinct from old.id or new.email is distinct from old.email) then
    raise exception 'El correo se cambia desde la cuenta.';
  end if;
  return new;
end $$;
drop trigger if exists aca_proteger_estudiante on public.aca_estudiantes;
create trigger aca_proteger_estudiante before update on public.aca_estudiantes
  for each row execute function public.aca_proteger_estudiante();

-- Cursos: el creador no se falsea; solo jefe/admin publica, archiva o despublica.
create or replace function public.aca_antes_de_curso() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.creado_por := coalesce(auth.uid(), new.creado_por);
    if auth.uid() is not null and not aca_jefe() and new.estado not in ('borrador', 'revision') then
      raise exception 'Solo el jefe de Academy puede publicar o archivar cursos.';
    end if;
  else
    new.creado_por := old.creado_por;
    new.creado_en := old.creado_en;
    if auth.uid() is not null and not aca_jefe() and new.estado is distinct from old.estado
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
drop trigger if exists aca_antes_de_curso on public.aca_cursos;
create trigger aca_antes_de_curso before insert or update on public.aca_cursos
  for each row execute function public.aca_antes_de_curso();

-- Quien crea el curso queda como su docente.
create or replace function public.aca_al_crear_curso() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and exists (select 1 from perfiles where id = auth.uid()) then
    insert into aca_curso_docentes (curso_id, perfil_id) values (new.id, auth.uid()) on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists aca_al_crear_curso on public.aca_cursos;
create trigger aca_al_crear_curso after insert on public.aca_cursos
  for each row execute function public.aca_al_crear_curso();

-- Módulos: orden al final si no se indica; no cambian de curso.
create or replace function public.aca_antes_de_modulo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and coalesce(new.orden, 0) = 0 then
    select coalesce(max(orden), 0) + 1 into new.orden from aca_modulos where curso_id = new.curso_id;
  end if;
  if tg_op = 'UPDATE' and new.curso_id is distinct from old.curso_id then
    raise exception 'Un módulo no se puede mover a otro curso.';
  end if;
  return new;
end $$;
drop trigger if exists aca_antes_de_modulo on public.aca_modulos;
create trigger aca_antes_de_modulo before insert or update on public.aca_modulos
  for each row execute function public.aca_antes_de_modulo();

-- Lecciones: toman el curso de su módulo; el video debe ser del mismo curso; orden al final.
create or replace function public.aca_antes_de_leccion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select curso_id into new.curso_id from aca_modulos where id = new.modulo_id;
  if new.curso_id is null then raise exception 'El módulo no existe.'; end if;
  if tg_op = 'UPDATE' and new.curso_id is distinct from old.curso_id then
    raise exception 'Una lección no se puede mover a otro curso.';
  end if;
  if new.video_id is not null and not exists (select 1 from aca_videos where id = new.video_id and curso_id = new.curso_id) then
    raise exception 'Ese video es de otro curso.';
  end if;
  if tg_op = 'INSERT' and coalesce(new.orden, 0) = 0 then
    select coalesce(max(orden), 0) + 1 into new.orden from aca_lecciones where modulo_id = new.modulo_id;
  end if;
  return new;
end $$;
drop trigger if exists aca_antes_de_leccion on public.aca_lecciones;
create trigger aca_antes_de_leccion before insert or update on public.aca_lecciones
  for each row execute function public.aca_antes_de_leccion();

-- Cada lección nace con su fila de contenido (vacía).
create or replace function public.aca_al_crear_leccion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into aca_lecciones_contenido (leccion_id, curso_id) values (new.id, new.curso_id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists aca_al_crear_leccion on public.aca_lecciones;
create trigger aca_al_crear_leccion after insert on public.aca_lecciones
  for each row execute function public.aca_al_crear_leccion();

-- Contenido, recursos y progreso toman el curso de su lección.
create or replace function public.aca_curso_de_leccion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select curso_id into new.curso_id from aca_lecciones where id = new.leccion_id;
  if new.curso_id is null then raise exception 'La lección no existe.'; end if;
  return new;
end $$;
drop trigger if exists aca_contenido_curso on public.aca_lecciones_contenido;
create trigger aca_contenido_curso before insert or update on public.aca_lecciones_contenido
  for each row execute function public.aca_curso_de_leccion();
drop trigger if exists aca_recurso_curso on public.aca_recursos;
create trigger aca_recurso_curso before insert or update on public.aca_recursos
  for each row execute function public.aca_curso_de_leccion();

-- Progreso: curso de la lección, fecha de actualización y no se puede "descompletar" por accidente al guardar la posición.
create or replace function public.aca_antes_de_progreso() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select curso_id into new.curso_id from aca_lecciones where id = new.leccion_id;
  if new.curso_id is null then raise exception 'La lección no existe.'; end if;
  if tg_op = 'UPDATE' and new.estudiante_id is distinct from old.estudiante_id then
    raise exception 'El avance no se puede pasar a otra persona.';
  end if;
  new.actualizado_en := now();
  return new;
end $$;
drop trigger if exists aca_antes_de_progreso on public.aca_progreso;
create trigger aca_antes_de_progreso before insert or update on public.aca_progreso
  for each row execute function public.aca_antes_de_progreso();

-- Al completar (o desmarcar) lecciones, se marca si el curso quedó completo.
create or replace function public.aca_revisar_curso_completo() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  e uuid := coalesce(new.estudiante_id, old.estudiante_id);
  c uuid := coalesce(new.curso_id, old.curso_id);
  total int;
  hechas int;
begin
  select count(*) into total from aca_lecciones where curso_id = c;
  select count(*) into hechas from aca_progreso where estudiante_id = e and curso_id = c and completada_en is not null;
  update aca_inscripciones
     set completado_en = case when total > 0 and hechas >= total then coalesce(completado_en, now()) else null end
   where estudiante_id = e and curso_id = c;
  return null;
end $$;
drop trigger if exists aca_revisar_curso_completo on public.aca_progreso;
create trigger aca_revisar_curso_completo after insert or update or delete on public.aca_progreso
  for each row execute function public.aca_revisar_curso_completo();

-- ---------------------------------------------------------------------
-- 6. Avance por curso (vista; respeta los permisos de quien consulta)
-- ---------------------------------------------------------------------
create or replace view public.aca_avance with (security_invoker = on) as
select i.estudiante_id,
       i.curso_id,
       i.creado_en as inscrito_en,
       i.completado_en,
       (select count(*) from public.aca_lecciones l where l.curso_id = i.curso_id)::int as lecciones,
       (select count(*) from public.aca_progreso p
         where p.estudiante_id = i.estudiante_id and p.curso_id = i.curso_id and p.completada_en is not null)::int as completadas
from public.aca_inscripciones i;

-- ---------------------------------------------------------------------
-- 7. Permisos (RLS)
-- ---------------------------------------------------------------------
alter table public.aca_estudiantes enable row level security;
alter table public.aca_cursos enable row level security;
alter table public.aca_curso_docentes enable row level security;
alter table public.aca_modulos enable row level security;
alter table public.aca_videos enable row level security;
alter table public.aca_lecciones enable row level security;
alter table public.aca_lecciones_contenido enable row level security;
alter table public.aca_recursos enable row level security;
alter table public.aca_inscripciones enable row level security;
alter table public.aca_progreso enable row level security;

-- Estudiantes: cada quien su ficha; el jefe todas; el docente las de sus alumnos.
-- Alguien del equipo puede crear su propia ficha para inscribirse.
drop policy if exists aca_estudiantes_ver on public.aca_estudiantes;
create policy aca_estudiantes_ver on public.aca_estudiantes for select to authenticated
  using (id = auth.uid() or aca_jefe() or aca_alumno_de_mis_cursos(id));
drop policy if exists aca_estudiantes_crear on public.aca_estudiantes;
create policy aca_estudiantes_crear on public.aca_estudiantes for insert to authenticated
  with check (id = auth.uid());
drop policy if exists aca_estudiantes_editar on public.aca_estudiantes;
create policy aca_estudiantes_editar on public.aca_estudiantes for update to authenticated
  using (id = auth.uid() or aca_jefe()) with check (id = auth.uid() or aca_jefe());

-- Cursos
drop policy if exists aca_cursos_ver on public.aca_cursos;
create policy aca_cursos_ver on public.aca_cursos for select to anon, authenticated
  using (estado = 'publicado' or aca_curso_visible(id) or (aca_equipo() and creado_por = auth.uid()));
drop policy if exists aca_cursos_crear on public.aca_cursos;
create policy aca_cursos_crear on public.aca_cursos for insert to authenticated
  with check (aca_equipo());
drop policy if exists aca_cursos_editar on public.aca_cursos;
create policy aca_cursos_editar on public.aca_cursos for update to authenticated
  using (aca_gestiona_curso(id)) with check (aca_gestiona_curso(id));
drop policy if exists aca_cursos_borrar on public.aca_cursos;
create policy aca_cursos_borrar on public.aca_cursos for delete to authenticated
  using (aca_jefe() or (aca_gestiona_curso(id) and estado in ('borrador', 'revision')));

-- Docentes del curso: los ve quien ve el curso; los nombra el jefe.
drop policy if exists aca_docentes_ver on public.aca_curso_docentes;
create policy aca_docentes_ver on public.aca_curso_docentes for select to authenticated
  using (aca_curso_visible(curso_id));
drop policy if exists aca_docentes_crear on public.aca_curso_docentes;
create policy aca_docentes_crear on public.aca_curso_docentes for insert to authenticated
  with check (aca_jefe());
drop policy if exists aca_docentes_borrar on public.aca_curso_docentes;
create policy aca_docentes_borrar on public.aca_curso_docentes for delete to authenticated
  using (aca_jefe());

-- Módulos y lecciones (el temario): los ve quien ve el curso; los edita quien lo gestiona.
drop policy if exists aca_modulos_ver on public.aca_modulos;
create policy aca_modulos_ver on public.aca_modulos for select to anon, authenticated
  using (aca_curso_visible(curso_id));
drop policy if exists aca_modulos_crear on public.aca_modulos;
create policy aca_modulos_crear on public.aca_modulos for insert to authenticated
  with check (aca_gestiona_curso(curso_id));
drop policy if exists aca_modulos_editar on public.aca_modulos;
create policy aca_modulos_editar on public.aca_modulos for update to authenticated
  using (aca_gestiona_curso(curso_id)) with check (aca_gestiona_curso(curso_id));
drop policy if exists aca_modulos_borrar on public.aca_modulos;
create policy aca_modulos_borrar on public.aca_modulos for delete to authenticated
  using (aca_gestiona_curso(curso_id));

drop policy if exists aca_lecciones_ver on public.aca_lecciones;
create policy aca_lecciones_ver on public.aca_lecciones for select to anon, authenticated
  using (aca_curso_visible(curso_id));
drop policy if exists aca_lecciones_crear on public.aca_lecciones;
create policy aca_lecciones_crear on public.aca_lecciones for insert to authenticated
  with check (aca_gestiona_curso((select m.curso_id from public.aca_modulos m where m.id = modulo_id)));
drop policy if exists aca_lecciones_editar on public.aca_lecciones;
create policy aca_lecciones_editar on public.aca_lecciones for update to authenticated
  using (aca_gestiona_curso(curso_id)) with check (aca_gestiona_curso(curso_id));
drop policy if exists aca_lecciones_borrar on public.aca_lecciones;
create policy aca_lecciones_borrar on public.aca_lecciones for delete to authenticated
  using (aca_gestiona_curso(curso_id));

-- Contenido de la lección: solo quien puede ver la lección; lo edita quien gestiona.
drop policy if exists aca_contenido_ver on public.aca_lecciones_contenido;
create policy aca_contenido_ver on public.aca_lecciones_contenido for select to anon, authenticated
  using (aca_puede_ver_leccion(leccion_id));
drop policy if exists aca_contenido_crear on public.aca_lecciones_contenido;
create policy aca_contenido_crear on public.aca_lecciones_contenido for insert to authenticated
  with check (aca_gestiona_curso((select l.curso_id from public.aca_lecciones l where l.id = leccion_id)));
drop policy if exists aca_contenido_editar on public.aca_lecciones_contenido;
create policy aca_contenido_editar on public.aca_lecciones_contenido for update to authenticated
  using (aca_gestiona_curso(curso_id)) with check (aca_gestiona_curso(curso_id));

-- Videos: solo el equipo del curso ve la lista (los estudiantes reciben el enlace firmado, nunca el id).
drop policy if exists aca_videos_ver on public.aca_videos;
create policy aca_videos_ver on public.aca_videos for select to authenticated
  using (aca_gestiona_curso(curso_id));
drop policy if exists aca_videos_crear on public.aca_videos;
create policy aca_videos_crear on public.aca_videos for insert to authenticated
  with check (aca_gestiona_curso(curso_id));
drop policy if exists aca_videos_editar on public.aca_videos;
create policy aca_videos_editar on public.aca_videos for update to authenticated
  using (aca_gestiona_curso(curso_id)) with check (aca_gestiona_curso(curso_id));
drop policy if exists aca_videos_borrar on public.aca_videos;
create policy aca_videos_borrar on public.aca_videos for delete to authenticated
  using (aca_gestiona_curso(curso_id));

-- Materiales: su nombre se ve con el temario de la lección que se puede ver; los edita quien gestiona.
drop policy if exists aca_recursos_ver on public.aca_recursos;
create policy aca_recursos_ver on public.aca_recursos for select to anon, authenticated
  using (aca_puede_ver_leccion(leccion_id));
drop policy if exists aca_recursos_crear on public.aca_recursos;
create policy aca_recursos_crear on public.aca_recursos for insert to authenticated
  with check (aca_gestiona_curso((select l.curso_id from public.aca_lecciones l where l.id = leccion_id)));
drop policy if exists aca_recursos_editar on public.aca_recursos;
create policy aca_recursos_editar on public.aca_recursos for update to authenticated
  using (aca_gestiona_curso(curso_id)) with check (aca_gestiona_curso(curso_id));
drop policy if exists aca_recursos_borrar on public.aca_recursos;
create policy aca_recursos_borrar on public.aca_recursos for delete to authenticated
  using (aca_gestiona_curso(curso_id));

-- Inscripciones: el estudiante se inscribe solo en cursos publicados y puede darse de baja; el equipo del curso las ve.
drop policy if exists aca_inscripciones_ver on public.aca_inscripciones;
create policy aca_inscripciones_ver on public.aca_inscripciones for select to authenticated
  using (estudiante_id = auth.uid() or aca_gestiona_curso(curso_id));
drop policy if exists aca_inscripciones_crear on public.aca_inscripciones;
create policy aca_inscripciones_crear on public.aca_inscripciones for insert to authenticated
  with check ((estudiante_id = auth.uid() and coalesce(aca_estado(curso_id) = 'publicado', false) and origen in ('web', 'app'))
              or (aca_gestiona_curso(curso_id) and origen = 'equipo'));
drop policy if exists aca_inscripciones_borrar on public.aca_inscripciones;
create policy aca_inscripciones_borrar on public.aca_inscripciones for delete to authenticated
  using (estudiante_id = auth.uid() or aca_jefe());

-- Avance: cada quien el suyo (si está inscrito); el equipo del curso lo ve.
drop policy if exists aca_progreso_ver on public.aca_progreso;
create policy aca_progreso_ver on public.aca_progreso for select to authenticated
  using (estudiante_id = auth.uid() or aca_gestiona_curso(curso_id));
drop policy if exists aca_progreso_crear on public.aca_progreso;
create policy aca_progreso_crear on public.aca_progreso for insert to authenticated
  with check (estudiante_id = auth.uid()
              and aca_inscrito((select l.curso_id from public.aca_lecciones l where l.id = leccion_id)));
drop policy if exists aca_progreso_editar on public.aca_progreso;
create policy aca_progreso_editar on public.aca_progreso for update to authenticated
  using (estudiante_id = auth.uid()) with check (estudiante_id = auth.uid() and aca_inscrito(curso_id));
drop policy if exists aca_progreso_borrar on public.aca_progreso;
create policy aca_progreso_borrar on public.aca_progreso for delete to authenticated
  using (estudiante_id = auth.uid());

-- ---------------------------------------------------------------------
-- 8. Permisos de tabla (este proyecto no los da solo)
-- ---------------------------------------------------------------------
grant select on public.aca_cursos, public.aca_modulos, public.aca_lecciones,
  public.aca_lecciones_contenido, public.aca_recursos to anon;
grant select, insert, update, delete on public.aca_estudiantes, public.aca_cursos, public.aca_curso_docentes,
  public.aca_modulos, public.aca_videos, public.aca_lecciones, public.aca_lecciones_contenido, public.aca_recursos,
  public.aca_inscripciones, public.aca_progreso to authenticated;
grant select on public.aca_avance to authenticated;
grant all on public.aca_estudiantes, public.aca_cursos, public.aca_curso_docentes, public.aca_modulos, public.aca_videos,
  public.aca_lecciones, public.aca_lecciones_contenido, public.aca_recursos, public.aca_inscripciones,
  public.aca_progreso, public.aca_avance to service_role;
grant execute on function public.aca_jefe(), public.aca_equipo(), public.aca_gestiona_curso(uuid), public.aca_es_estudiante(),
  public.aca_inscrito(uuid), public.aca_estado(uuid), public.aca_curso_visible(uuid), public.aca_puede_ver_leccion(uuid),
  public.aca_alumno_de_mis_cursos(uuid) to anon, authenticated, service_role;
-- Solo usuarios con sesión (y el servidor) pueden pedir el id del video.
revoke execute on function public.aca_video_de_leccion(uuid) from public, anon;
grant execute on function public.aca_video_de_leccion(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 9. Archivos (Supabase Storage): portadas públicas y materiales privados
--    Cada archivo va en la carpeta del curso: <curso_id>/<archivo>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('academy-portadas', 'academy-portadas', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('academy-materiales', 'academy-materiales', false, 52428800, null)
on conflict (id) do nothing;

create or replace function public.aca_curso_de_ruta(ruta text) returns uuid
language plpgsql immutable as $$
begin
  return split_part(ruta, '/', 1)::uuid;
exception when others then
  return null;
end $$;
grant execute on function public.aca_curso_de_ruta(text) to anon, authenticated, service_role;

drop policy if exists aca_portadas_ver on storage.objects;
create policy aca_portadas_ver on storage.objects for select to anon, authenticated
  using (bucket_id = 'academy-portadas');
drop policy if exists aca_portadas_subir on storage.objects;
create policy aca_portadas_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'academy-portadas' and aca_gestiona_curso(aca_curso_de_ruta(name)));
drop policy if exists aca_portadas_cambiar on storage.objects;
create policy aca_portadas_cambiar on storage.objects for update to authenticated
  using (bucket_id = 'academy-portadas' and aca_gestiona_curso(aca_curso_de_ruta(name)));
drop policy if exists aca_portadas_borrar on storage.objects;
create policy aca_portadas_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'academy-portadas' and aca_gestiona_curso(aca_curso_de_ruta(name)));

drop policy if exists aca_materiales_ver on storage.objects;
create policy aca_materiales_ver on storage.objects for select to authenticated
  using (bucket_id = 'academy-materiales'
         and (aca_gestiona_curso(aca_curso_de_ruta(name))
              or exists (select 1 from public.aca_recursos r
                         where r.archivo_path = storage.objects.name and aca_puede_ver_leccion(r.leccion_id))));
drop policy if exists aca_materiales_subir on storage.objects;
create policy aca_materiales_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'academy-materiales' and aca_gestiona_curso(aca_curso_de_ruta(name)));
drop policy if exists aca_materiales_cambiar on storage.objects;
create policy aca_materiales_cambiar on storage.objects for update to authenticated
  using (bucket_id = 'academy-materiales' and aca_gestiona_curso(aca_curso_de_ruta(name)));
drop policy if exists aca_materiales_borrar on storage.objects;
create policy aca_materiales_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'academy-materiales' and aca_gestiona_curso(aca_curso_de_ruta(name)));
