-- =====================================================================
-- V3.4 (11 dic 2026) · Finanzas: sueldo de mentores, eventos e impuestos
--   1. Solicitudes de fondos: nuevo tipo "Sueldo mentor(a)".
--   2. Solicitudes, movimientos y cobros/pagos se pueden vincular a un evento.
--   3. Cobros y pagos: marca "impuesto" para descontarlo del saldo disponible.
--   4. Finanzas ve los eventos de todas las áreas (para saber a dónde fue el dinero).
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

-- 1. Nuevo tipo de solicitud
alter table public.fin_solicitudes drop constraint if exists fin_solicitudes_tipo_check;
alter table public.fin_solicitudes add constraint fin_solicitudes_tipo_check
  check (tipo in ('compra', 'reembolso', 'adelanto', 'sueldo_mentor'));

-- 2. Vínculo con eventos (si se borra el evento, el registro queda sin evento)
alter table public.fin_solicitudes add column if not exists evento_id uuid references public.eventos(id) on delete set null;
alter table public.fin_movimientos add column if not exists evento_id uuid references public.eventos(id) on delete set null;
alter table public.fin_pendientes  add column if not exists evento_id uuid references public.eventos(id) on delete set null;
create index if not exists fin_solicitudes_evento_idx on public.fin_solicitudes (evento_id);
create index if not exists fin_movimientos_evento_idx on public.fin_movimientos (evento_id);
create index if not exists fin_pendientes_evento_idx  on public.fin_pendientes (evento_id);

-- 3. Impuestos en cobros y pagos (solo tiene sentido en pagos)
alter table public.fin_pendientes add column if not exists impuesto boolean not null default false;
alter table public.fin_pendientes drop constraint if exists fin_pendientes_impuesto_check;
alter table public.fin_pendientes add constraint fin_pendientes_impuesto_check check (not impuesto or tipo = 'pagar');
-- Los pagos que ya se anotaron a "impuestos" quedan marcados.
update public.fin_pendientes set impuesto = true
where tipo = 'pagar' and not impuesto and (contraparte ilike '%impuest%' or concepto ilike '%impuest%');

-- 4. Eventos: además de su área y Marketing, los ve Finanzas.
drop policy if exists eventos_ver on public.eventos;
create policy eventos_ver on public.eventos for select to authenticated
  using (en_area(area_id) or en_area(area_por_clave('marketing')) or es_finanzas());

-- Al borrar un evento, Postgres pone evento_id en null en las solicitudes vinculadas.
-- Ese cambio lo hace la base (no la persona), así que el candado de solicitudes lo deja pasar.
create or replace function public.proteger_solicitud() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if pg_trigger_depth() > 1 then return new; end if;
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

-- Comprobación: debe mostrar las columnas nuevas y cuántos pagos quedaron marcados como impuesto.
select
  (select count(*) from information_schema.columns where table_schema = 'public' and column_name = 'evento_id'
     and table_name in ('fin_solicitudes', 'fin_movimientos', 'fin_pendientes')) as columnas_evento,
  (select count(*) from public.fin_pendientes where impuesto) as pagos_marcados_impuesto;
