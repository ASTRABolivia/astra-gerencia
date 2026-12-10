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

select count(*) as tablas_nuevas
from information_schema.tables where table_schema = 'public'
  and table_name in ('mkt_roles', 'eventos', 'mkt_grabaciones', 'mkt_grabacion_videos', 'mkt_piezas');
