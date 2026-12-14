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
