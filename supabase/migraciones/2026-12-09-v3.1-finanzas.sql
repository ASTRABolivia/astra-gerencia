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

select
  (select clave from public.areas where clave = 'finanzas') as area_finanzas,
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name in
    ('oas_periodos', 'fin_solicitudes', 'fin_pendientes', 'fin_movimientos', 'fin_presupuestos')) as tablas_nuevas;
