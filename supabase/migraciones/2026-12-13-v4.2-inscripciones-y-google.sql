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
