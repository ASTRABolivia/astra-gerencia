-- =====================================================================
-- V3 · Publicación (9 dic 2026). Se ejecuta UNA vez, justo antes de
-- publicar la V3 en el link oficial. Requiere la migración
-- 2026-12-09-v3-areas-y-arl.sql ya aplicada.
-- =====================================================================

-- 1. Inventario de ARL: ¿el material tiene factura?
alter table public.arl_materiales add column if not exists factura text not null default 'sin'
  check (factura in ('con', 'sin'));

-- 2. Se quita el puente con la V2 (la V3 guarda las áreas solo en miembros_area).
drop trigger if exists puente_v2_areas on public.perfiles;
drop function if exists public.puente_v2_areas();

-- 3. El rol "jefe" ahora es por área (miembros_area). En perfiles queda admin o miembro,
--    y la columna area_id de la V2 ya no se usa.
update public.perfiles set rol = 'miembro' where rol = 'jefe';
update public.perfiles set area_id = null where area_id is not null;

select
  (select count(*) from public.perfiles where rol = 'jefe') as jefes_antiguos_restantes,
  (select count(*) from public.miembros_area) as asignaciones,
  (select count(*) from public.miembros_area where rol_area = 'jefe') as jefes_de_area,
  (select count(*) from information_schema.columns where table_name = 'arl_materiales' and column_name = 'factura') as columna_factura;
