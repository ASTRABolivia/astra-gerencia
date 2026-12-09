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

select
  (select count(*) from information_schema.tables where table_schema = 'public'
     and table_name in ('tarea_participantes', 'arl_proyecto_participantes', 'arl_prueba_participantes')) as tablas_participantes,
  (select count(*) from information_schema.columns where table_schema = 'public' and column_name = 'caja'
     and table_name in ('fin_movimientos', 'fin_solicitudes', 'fin_pendientes', 'fin_presupuestos')) as tablas_con_entidad;
