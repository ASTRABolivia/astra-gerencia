-- =====================================================================
-- V3.1 · Ajuste (9 dic 2026): el presupuesto de cada área lo ven solo
-- Finanzas, el admin y los JEFES de esa área (ya no los miembros).
-- Se ejecuta UNA vez en Supabase → SQL Editor. Se puede repetir.
-- =====================================================================

drop policy if exists fin_presupuestos_ver on public.fin_presupuestos;
create policy fin_presupuestos_ver on public.fin_presupuestos for select to authenticated using (
  es_finanzas() or jefe_de(area_id)
);

create or replace function public.fin_gastado(a uuid, an int) returns numeric
language sql stable security definer set search_path = public as $$
  select case when es_finanzas() or jefe_de(a) then
    coalesce((select sum(monto) from fin_movimientos
              where caja = 'astra' and tipo = 'gasto' and area_id = a
                and fecha >= make_date(an, 1, 1) and fecha < make_date(an + 1, 1, 1)), 0)
  end
$$;

select pg_get_expr(polqual, polrelid) as quien_ve_presupuestos
from pg_policy where polname = 'fin_presupuestos_ver';
