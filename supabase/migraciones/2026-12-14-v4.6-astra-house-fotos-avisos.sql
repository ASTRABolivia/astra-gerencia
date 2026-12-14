-- =====================================================================
-- V4.6 (14 dic 2026) · ASTRA House, fotos de estudiantes y avisos por correo
--
-- · ASTRA House (las oficinas de ASTRA Bolivia) funciona como un colegio más: sus grupos se crean con
--   colegio = "ASTRA House". Quien elige "Otro colegio" en el formulario va a los grupos de ASTRA House
--   de su nivel (su colegio real queda guardado en est_colegio).
-- · ac_inscripciones.foto_path: foto del estudiante en el bucket privado academy-fotos (<inscripcion_id>/<archivo>).
--   La suben el jefe de Academy y el admin; la ven quienes ven al estudiante. Sin foto, el portal muestra un avatar.
-- · ac_inscripciones.avisado_en: cuándo se avisó por correo al jefe de Academy y al mentor de la inscripción nueva.
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

alter table public.ac_inscripciones add column if not exists foto_path text;
alter table public.ac_inscripciones add column if not exists avisado_en timestamptz;
-- Las inscripciones que ya existían no generan correos de golpe.
update public.ac_inscripciones set avisado_en = creado_en where avisado_en is null and creado_en < now() - interval '1 minute';
create index if not exists ac_inscripciones_por_avisar_idx on public.ac_inscripciones (creado_en) where avisado_en is null;

-- ---------------------------------------------------------------------
-- Ubicar: su colegio y nivel; si su colegio no tiene grupos con ASTRA, los de ASTRA House de su nivel.
-- ---------------------------------------------------------------------
create or replace function public.ac_ubicar(i uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  r ac_inscripciones;
  anios int;
  g uuid;
  colegio_con_astra boolean;
begin
  select * into r from ac_inscripciones where id = i;
  if r.id is null or r.modalidad <> 'presencial' or r.grupo_id is not null or r.estado in ('confirmada', 'baja') then
    return r.grupo_id;
  end if;
  anios := ac_edad(r.est_fecha_nacimiento);
  colegio_con_astra := exists (select 1 from ac_grupos y where y.colegio <> '' and lower(trim(y.colegio)) = lower(trim(r.est_colegio)));
  select x.id into g
  from ac_grupos x
  where x.abierto
    and (
      x.id = r.grupo_preferido_id
      or (
        (case
           when x.colegio = '' then lower(trim(x.programa)) = lower(trim(r.programa))
           when colegio_con_astra then lower(trim(x.colegio)) = lower(trim(r.est_colegio))
           else lower(trim(x.colegio)) = 'astra house'
         end)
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

-- ---------------------------------------------------------------------
-- Fotos de estudiantes (bucket privado)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('academy-fotos', 'academy-fotos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create or replace function public.ac_inscripcion_de_ruta(ruta text) returns uuid
language plpgsql immutable as $$
begin
  return split_part(ruta, '/', 1)::uuid;
exception when others then
  return null;
end $$;
grant execute on function public.ac_inscripcion_de_ruta(text) to authenticated, service_role;

drop policy if exists ac_fotos_ver on storage.objects;
create policy ac_fotos_ver on storage.objects for select to authenticated
  using (bucket_id = 'academy-fotos' and ac_ve_inscripcion(ac_inscripcion_de_ruta(name)));
drop policy if exists ac_fotos_subir on storage.objects;
create policy ac_fotos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'academy-fotos' and ac_jefe() and ac_inscripcion_de_ruta(name) is not null);
drop policy if exists ac_fotos_cambiar on storage.objects;
create policy ac_fotos_cambiar on storage.objects for update to authenticated
  using (bucket_id = 'academy-fotos' and ac_jefe());
drop policy if exists ac_fotos_borrar on storage.objects;
create policy ac_fotos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'academy-fotos' and ac_jefe());
