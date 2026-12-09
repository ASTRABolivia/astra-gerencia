-- =====================================================================
-- V3.2 · Publicación: se ejecuta JUSTO al publicar la V3.2 en el link oficial.
-- Quita el candado viejo "un presupuesto por área y año" para que cada
-- entidad (ASTRA, OAS, Patiño) tenga su propio presupuesto por área.
-- Se puede repetir.
-- =====================================================================

alter table public.fin_presupuestos drop constraint if exists fin_presupuestos_area_id_anio_key;

select count(*) as candados_de_presupuesto
from pg_indexes where schemaname = 'public' and tablename = 'fin_presupuestos' and indexdef ilike '%unique%';
