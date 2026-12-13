-- =====================================================================
-- V4.5 (13 dic 2026) · Notas de los estudiantes de Academy
--
-- Cada estudiante presencial tiene su perfil en la vista Academy del portal. Ahí los mentores van anotando
-- sus notas: una evaluación o actividad con calificación (0 a 100, opcional) y un comentario.
-- · Las ve el área Academy y el mentor del grupo del estudiante (aunque no sea del área).
-- · Las escriben esas mismas personas; cada nota la corrige o borra quien la escribió o el jefe de Academy.
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

create table if not exists public.ac_notas (
  id             uuid primary key default gen_random_uuid(),
  inscripcion_id uuid not null references public.ac_inscripciones(id) on delete cascade,
  autor_id       uuid references public.perfiles(id) on delete set null,
  fecha          date not null default ((now() at time zone 'America/La_Paz')::date),
  titulo         text not null check (char_length(trim(titulo)) between 1 and 120), -- "Lanzamiento de cohete de agua"
  calificacion   numeric(5,2) check (calificacion is null or calificacion between 0 and 100),
  comentario     text not null default '',
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists ac_notas_inscripcion_idx on public.ac_notas (inscripcion_id, fecha desc);

-- ¿Puede ver (y anotar en) el perfil de este estudiante? Área Academy, o el mentor de su grupo.
create or replace function public.ac_ve_inscripcion(i uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select ac_equipo() or exists (
    select 1 from ac_inscripciones x where x.id = i and x.grupo_id is not null and ac_mentor_de(x.grupo_id))
$$;

-- El autor es siempre quien escribe; no cambia de estudiante.
create or replace function public.ac_antes_de_nota() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.autor_id := coalesce(auth.uid(), new.autor_id);
  else
    new.autor_id := old.autor_id;
    new.inscripcion_id := old.inscripcion_id;
    new.creado_en := old.creado_en;
  end if;
  new.actualizado_en := now();
  return new;
end $$;
drop trigger if exists ac_antes_de_nota on public.ac_notas;
create trigger ac_antes_de_nota before insert or update on public.ac_notas
  for each row execute function public.ac_antes_de_nota();

alter table public.ac_notas enable row level security;
drop policy if exists ac_notas_ver on public.ac_notas;
create policy ac_notas_ver on public.ac_notas for select to authenticated using (ac_ve_inscripcion(inscripcion_id));
drop policy if exists ac_notas_crear on public.ac_notas;
create policy ac_notas_crear on public.ac_notas for insert to authenticated with check (ac_ve_inscripcion(inscripcion_id));
drop policy if exists ac_notas_editar on public.ac_notas;
create policy ac_notas_editar on public.ac_notas for update to authenticated
  using (autor_id = auth.uid() or ac_jefe()) with check (ac_ve_inscripcion(inscripcion_id));
drop policy if exists ac_notas_borrar on public.ac_notas;
create policy ac_notas_borrar on public.ac_notas for delete to authenticated using (autor_id = auth.uid() or ac_jefe());

grant select, insert, update, delete on public.ac_notas to authenticated;
grant all on public.ac_notas to service_role;
grant execute on function public.ac_ve_inscripcion(uuid) to authenticated, service_role;
