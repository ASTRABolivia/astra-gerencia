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

-- Comprobación: debe devolver 7 tablas.
select count(*) as tablas_inventario from information_schema.tables
where table_schema = 'public' and table_name in ('inv_categorias', 'inv_subcategorias', 'inv_ambientes', 'inv_ubicaciones', 'inv_productos', 'inv_pedidos', 'inv_movimientos');
