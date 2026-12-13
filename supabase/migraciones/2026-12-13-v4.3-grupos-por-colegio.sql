-- =====================================================================
-- V4.3 (13 dic 2026) · Grupos presenciales por colegio y curso
--
-- Decisión de Victor: las clases presenciales de ASTRA Academy se dan en los colegios con los que ya trabajamos
-- (hoy: Despertar, Carachipampa y San Agustín). Cada grupo es de un colegio y de un nivel de dos cursos:
-- 1°–2°, 3°–4° y 5°–6° de primaria, y lo mismo en secundaria. En el formulario, el estudiante elige su colegio
-- y su curso, y ve solo los horarios de su colegio para su nivel.
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

alter table public.ac_grupos add column if not exists colegio text not null default '';
alter table public.ac_grupos add column if not exists nivel text;
alter table public.ac_grupos drop constraint if exists ac_grupos_nivel_check;
alter table public.ac_grupos add constraint ac_grupos_nivel_check
  check (nivel is null or nivel in ('primaria_1_2', 'primaria_3_4', 'primaria_5_6', 'secundaria_1_2', 'secundaria_3_4', 'secundaria_5_6'));
alter table public.ac_grupos alter column programa set default 'ASTRA Academy';
create index if not exists ac_grupos_colegio_idx on public.ac_grupos (lower(colegio), nivel) where abierto;

-- Nivel del grupo según el curso del estudiante: "3° de primaria" → primaria_3_4
create or replace function public.ac_nivel(curso text) returns text
language sql immutable as $$
  select case when curso ~* 'primaria' then 'primaria' when curso ~* 'secundaria' then 'secundaria' end
      || '_' ||
      case substring(curso from '([1-6])')::int when 1 then '1_2' when 2 then '1_2' when 3 then '3_4' when 4 then '3_4' when 5 then '5_6' when 6 then '5_6' end
$$;
grant execute on function public.ac_nivel(text) to anon, authenticated, service_role;

-- Ubicar: primero el grupo que eligió; si no, otro abierto de su colegio y nivel (o del mismo programa, en grupos
-- sin colegio) que acepte su edad y tenga cupo. Si no hay, queda "en espera".
create or replace function public.ac_ubicar(i uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  r ac_inscripciones;
  anios int;
  g uuid;
begin
  select * into r from ac_inscripciones where id = i;
  if r.id is null or r.modalidad <> 'presencial' or r.grupo_id is not null or r.estado in ('confirmada', 'baja') then
    return r.grupo_id;
  end if;
  anios := ac_edad(r.est_fecha_nacimiento);
  select x.id into g
  from ac_grupos x
  where x.abierto
    and (
      x.id = r.grupo_preferido_id
      or (
        (case when x.colegio <> '' then lower(trim(x.colegio)) = lower(trim(r.est_colegio))
              else lower(trim(x.programa)) = lower(trim(r.programa)) end)
        and (x.nivel is null or x.nivel = ac_nivel(r.est_curso))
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
