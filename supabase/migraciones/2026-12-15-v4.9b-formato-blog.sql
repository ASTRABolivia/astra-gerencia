-- =====================================================================
-- V4.9b · Marketing: formato "Blog" en las publicaciones (15 dic 2026)
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================
alter table public.mkt_piezas drop constraint if exists mkt_piezas_formato_check;
alter table public.mkt_piezas add constraint mkt_piezas_formato_check
  check (formato in ('grafica', 'carrusel', 'post', 'divulgativo', 'blog', 'video_corto', 'video_largo'));

select pg_get_constraintdef(oid) as formatos
from pg_constraint where conname = 'mkt_piezas_formato_check';
