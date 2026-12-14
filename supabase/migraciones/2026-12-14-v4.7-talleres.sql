-- =====================================================================
-- V4.7 (14 dic 2026) · Talleres separados de los cursos modulares
--
-- · ac_grupos.tipo: 'modular' (los grupos de siempre: un colegio y un nivel de dos cursos) o 'taller'.
--   Los grupos que ya existen quedan como 'modular': no cambia nada de cómo se guardan.
-- · Talleres: funcionan por edades. Se eligen los cursos que acepta (ac_grupos.cursos, uno o varios, p. ej.
--   {"3° de primaria","4° de primaria","5° de primaria"}) y pueden ser de un colegio o abiertos a estudiantes
--   de cualquier colegio (ac_grupos.para_todos). Se enlazan con su taller del área (iniciativa_id).
-- · Varios mentores por grupo (modular o taller): mentor_id sigue siendo el principal y ac_grupo_mentores
--   guarda a los demás. Todos ven su grupo, sus estudiantes y escriben notas, igual que el principal.
-- · ac_inscripciones.oferta: lo que eligió la familia en el formulario ('modular' o 'taller').
-- · Un evento de Academy de tipo "taller" o "curso" (p. ej. Talleres de Verano - OAS) crea solo su taller o
--   curso en "Tareas y talleres" (iniciativas.evento_id), para que se reconozca como tal.
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tipo de grupo, cursos del taller y talleres abiertos a cualquier colegio
-- ---------------------------------------------------------------------
alter table public.ac_grupos add column if not exists tipo text not null default 'modular';
alter table public.ac_grupos drop constraint if exists ac_grupos_tipo_check;
alter table public.ac_grupos add constraint ac_grupos_tipo_check check (tipo in ('modular', 'taller'));
alter table public.ac_grupos add column if not exists cursos text[] not null default '{}';
alter table public.ac_grupos add column if not exists para_todos boolean not null default false;
create index if not exists ac_grupos_tipo_idx on public.ac_grupos (tipo, abierto);

alter table public.ac_inscripciones add column if not exists oferta text not null default 'modular';
alter table public.ac_inscripciones drop constraint if exists ac_inscripciones_oferta_check;
alter table public.ac_inscripciones add constraint ac_inscripciones_oferta_check check (oferta in ('modular', 'taller'));

-- ---------------------------------------------------------------------
-- 2. Más de un mentor por grupo
-- ---------------------------------------------------------------------
create table if not exists public.ac_grupo_mentores (
  grupo_id  uuid not null references public.ac_grupos(id) on delete cascade,
  perfil_id uuid not null references public.perfiles(id) on delete cascade,
  creado_en timestamptz not null default now(),
  primary key (grupo_id, perfil_id)
);
create index if not exists ac_grupo_mentores_perfil_idx on public.ac_grupo_mentores (perfil_id);

-- Mentor de este grupo (principal o uno más), aunque no sea del área Academy
create or replace function public.ac_mentor_de(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select es_activo() and (
    exists (select 1 from ac_grupos where id = g and mentor_id = auth.uid())
    or exists (select 1 from ac_grupo_mentores where grupo_id = g and perfil_id = auth.uid()))
$$;

create or replace function public.ac_es_mentor() returns boolean
language sql stable security definer set search_path = public as $$
  select es_activo() and (
    exists (select 1 from ac_grupos where mentor_id = auth.uid())
    or exists (select 1 from ac_grupo_mentores where perfil_id = auth.uid()))
$$;

drop policy if exists ac_grupos_ver on public.ac_grupos;
create policy ac_grupos_ver on public.ac_grupos for select to authenticated
  using (ac_equipo() or mentor_id = auth.uid() or ac_mentor_de(id));

alter table public.ac_grupo_mentores enable row level security;
drop policy if exists ac_grupo_mentores_ver on public.ac_grupo_mentores;
create policy ac_grupo_mentores_ver on public.ac_grupo_mentores for select to authenticated
  using (ac_equipo() or ac_mentor_de(grupo_id));
drop policy if exists ac_grupo_mentores_crear on public.ac_grupo_mentores;
create policy ac_grupo_mentores_crear on public.ac_grupo_mentores for insert to authenticated with check (ac_jefe());
drop policy if exists ac_grupo_mentores_borrar on public.ac_grupo_mentores;
create policy ac_grupo_mentores_borrar on public.ac_grupo_mentores for delete to authenticated using (ac_jefe());

grant select, insert, delete on public.ac_grupo_mentores to authenticated;
grant all on public.ac_grupo_mentores to service_role;
grant execute on function public.ac_mentor_de(uuid), public.ac_es_mentor() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 3. Ubicar según la oferta: curso modular (colegio + nivel) o taller (cursos que acepta + edad)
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
  -- ¿Su colegio tiene grupos de ASTRA de lo que pidió? Si no, va a ASTRA House.
  colegio_con_astra := exists (select 1 from ac_grupos y
                               where y.tipo = r.oferta and y.colegio <> '' and lower(trim(y.colegio)) = lower(trim(r.est_colegio)));
  select x.id into g
  from ac_grupos x
  where x.abierto
    and x.tipo = r.oferta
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

-- ---------------------------------------------------------------------
-- 4. Eventos de Academy de tipo taller o curso → su taller/curso en "Tareas y talleres"
-- ---------------------------------------------------------------------
create or replace function public.ac_iniciativa_de_evento() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.tipo not in ('taller', 'curso') or new.area_id is distinct from area_por_clave('academy') then
    return new;
  end if;
  if exists (select 1 from iniciativas where evento_id = new.id) then
    -- Si cambian las fechas del evento, el taller las sigue.
    update iniciativas set fecha_inicio = new.fecha, fecha_fin = coalesce(new.fecha_fin, new.fecha)
     where evento_id = new.id and (fecha_inicio is distinct from new.fecha or fecha_fin is distinct from coalesce(new.fecha_fin, new.fecha));
  else
    insert into iniciativas (area_id, tipo, nombre, descripcion, fecha_inicio, fecha_fin, creado_por, evento_id)
    values (new.area_id, new.tipo, left(new.titulo, 120), nullif(trim(coalesce(new.lugar, '')), ''),
            new.fecha, coalesce(new.fecha_fin, new.fecha), new.creado_por, new.id);
  end if;
  return new;
end $$;

drop trigger if exists ac_iniciativa_de_evento on public.eventos;
create trigger ac_iniciativa_de_evento after insert or update of tipo, fecha, fecha_fin, area_id on public.eventos
  for each row execute function public.ac_iniciativa_de_evento();

-- Eventos que ya existían: se enlazan con el taller/curso del área que tiene las mismas fechas, o se crea uno.
do $$
declare
  e record;
  ini uuid;
begin
  for e in select ev.* from eventos ev
           where ev.tipo in ('taller', 'curso') and ev.area_id = area_por_clave('academy')
             and not exists (select 1 from iniciativas i where i.evento_id = ev.id) loop
    select i.id into ini from iniciativas i
     where i.area_id = e.area_id and i.tipo = e.tipo and i.evento_id is null and i.fecha_inicio = e.fecha
     order by i.creado_en limit 1;
    if ini is not null then
      update iniciativas set evento_id = e.id where id = ini;
    else
      insert into iniciativas (area_id, tipo, nombre, descripcion, fecha_inicio, fecha_fin, creado_por, evento_id)
      values (e.area_id, e.tipo, left(e.titulo, 120), nullif(trim(coalesce(e.lugar, '')), ''),
              e.fecha, coalesce(e.fecha_fin, e.fecha), e.creado_por, e.id);
    end if;
  end loop;
end $$;
