-- =====================================================================
-- V4.8 (14 dic 2026) · Fecha de fin de los grupos (cursos modulares y talleres)
--
-- · ac_grupos.fin: último día de clases (opcional; no puede ser antes del inicio).
-- · Un grupo que ya terminó no recibe inscripciones nuevas (ac_ubicar lo salta; el formulario no lo muestra).
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

alter table public.ac_grupos add column if not exists fin date;
alter table public.ac_grupos drop constraint if exists ac_grupos_fin_check;
alter table public.ac_grupos add constraint ac_grupos_fin_check check (fin is null or inicio is null or fin >= inicio);

create or replace function public.ac_ubicar(i uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  r ac_inscripciones;
  anios int;
  g uuid;
  colegio_con_astra boolean;
  hoy date := (now() at time zone 'America/La_Paz')::date;
begin
  select * into r from ac_inscripciones where id = i;
  if r.id is null or r.modalidad <> 'presencial' or r.grupo_id is not null or r.estado in ('confirmada', 'baja') then
    return r.grupo_id;
  end if;
  anios := ac_edad(r.est_fecha_nacimiento);
  -- ¿Su colegio tiene grupos de ASTRA de lo que pidió? Si no, va a ASTRA House.
  colegio_con_astra := exists (select 1 from ac_grupos y
                               where y.tipo = r.oferta and y.colegio <> '' and lower(trim(y.colegio)) = lower(trim(r.est_colegio)));
  select x.id into g
  from ac_grupos x
  where x.abierto
    and x.tipo = r.oferta
    and (x.fin is null or x.fin >= hoy)
    and (
      x.id = r.grupo_preferido_id
      or (
        x.tipo = 'modular'
        and (case
               when x.colegio = '' then lower(trim(x.programa)) = lower(trim(r.programa))
               when colegio_con_astra then lower(trim(x.colegio)) = lower(trim(r.est_colegio))
               else lower(trim(x.colegio)) = 'astra house'
             end)
        and (x.nivel is null or x.nivel = ac_nivel(r.est_curso))
      )
      or (
        x.tipo = 'taller'
        and (x.para_todos or x.colegio = ''
             or lower(trim(x.colegio)) = lower(trim(r.est_colegio))
             or (not colegio_con_astra and lower(trim(x.colegio)) = 'astra house'))
        and (cardinality(x.cursos) = 0 or r.est_curso = any (x.cursos))
      )
    )
    and (anios is null or ((x.edad_min is null or anios >= x.edad_min) and (x.edad_max is null or anios <= x.edad_max)))
    and (x.cupo is null or (select count(*) from ac_inscripciones o
                            where o.grupo_id = x.id and o.estado in ('asignada', 'confirmada')) < x.cupo)
  order by (x.id = r.grupo_preferido_id) desc, x.inicio nulls last, x.creado_en
  limit 1;
  update ac_inscripciones
     set grupo_id = g, estado = case when g is null then 'espera' else 'asignada' end
   where id = i;
  return g;
end $$;
revoke execute on function public.ac_ubicar(uuid) from public, anon, authenticated;
grant execute on function public.ac_ubicar(uuid) to service_role;
