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
-- 0. Quitar lo de V4.0 (aca_*), que no tiene datos
-- ---------------------------------------------------------------------
do $$
declare n bigint;
begin
  if to_regclass('public.aca_cursos') is not null then
    execute 'select (select count(*) from public.aca_cursos) + (select count(*) from public.aca_estudiantes)' into n;
    if n > 0 then
      raise exception 'Las tablas aca_* ya tienen datos: no se borran. Avisa antes de seguir.';
    end if;
  end if;
end $$;

drop trigger if exists aca_sincronizar_email on auth.users;
drop view if exists public.aca_avance;
drop table if exists public.aca_progreso, public.aca_inscripciones, public.aca_recursos, public.aca_lecciones_contenido,
  public.aca_lecciones, public.aca_videos, public.aca_modulos, public.aca_curso_docentes, public.aca_cursos,
  public.aca_estudiantes cascade;

drop policy if exists aca_portadas_ver on storage.objects;
drop policy if exists aca_portadas_subir on storage.objects;
drop policy if exists aca_portadas_cambiar on storage.objects;
drop policy if exists aca_portadas_borrar on storage.objects;
drop policy if exists aca_materiales_ver on storage.objects;
drop policy if exists aca_materiales_subir on storage.objects;
drop policy if exists aca_materiales_cambiar on storage.objects;
drop policy if exists aca_materiales_borrar on storage.objects;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as firma from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'aca\_%' loop
    execute 'drop function if exists ' || f.firma || ' cascade';
  end loop;
end $$;

-- Los buckets vacíos academy-* se intentan borrar; si Supabase no deja, se quitan a mano en Storage.
do $$
begin
  delete from storage.buckets b where b.id in ('academy-portadas', 'academy-materiales')
    and not exists (select 1 from storage.objects o where o.bucket_id = b.id);
exception when others then
  raise notice 'Los buckets academy-* quedan: bórralos desde Storage si quieres.';
end $$;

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
