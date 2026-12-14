-- =====================================================================
-- V4.7b (14 dic 2026) · Los eventos de tipo taller se reconocen como talleres de Academy
--
-- Corrige V4.7: si el evento ya tenía una iniciativa de OTRA área (p. ej. la campaña de Marketing
-- "Talleres de Verano - OAS"), no se creaba ni se enlazaba su taller de Academy. Ahora solo cuenta la de Academy.
-- · Enlaza los eventos de Academy de tipo taller/curso con el taller/curso de Academy de las mismas fechas
--   (p. ej. "Taller oas"); si no hay, lo crea. Así no hay que crear el taller dos veces.
-- · Los grupos que estaban enlazados a un taller pero guardados como curso modular pasan a ser grupos de taller
--   (sus cursos salen de su nivel; sus inscripciones quedan con oferta "taller").
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

create or replace function public.ac_iniciativa_de_evento() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.tipo not in ('taller', 'curso') or new.area_id is distinct from area_por_clave('academy') then
    return new;
  end if;
  if exists (select 1 from iniciativas where evento_id = new.id and area_id = new.area_id) then
    -- Si cambian las fechas del evento, el taller las sigue.
    update iniciativas set fecha_inicio = new.fecha, fecha_fin = coalesce(new.fecha_fin, new.fecha)
     where evento_id = new.id and area_id = new.area_id
       and (fecha_inicio is distinct from new.fecha or fecha_fin is distinct from coalesce(new.fecha_fin, new.fecha));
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

-- Eventos de Academy sin su taller/curso de Academy: se enlaza el de las mismas fechas, o se crea uno.
do $$
declare
  e record;
  ini uuid;
begin
  for e in select ev.* from eventos ev
           where ev.tipo in ('taller', 'curso') and ev.area_id = area_por_clave('academy')
             and not exists (select 1 from iniciativas i where i.evento_id = ev.id and i.area_id = ev.area_id) loop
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

-- Grupos enlazados a un taller pero guardados como curso modular → grupo de taller.
with pasan as (
  update ac_grupos g
     set tipo = 'taller',
         cursos = case when g.nivel ~ '^(primaria|secundaria)_[1-6]_[1-6]$'
                       then array[split_part(g.nivel, '_', 2) || '° de ' || split_part(g.nivel, '_', 1),
                                  split_part(g.nivel, '_', 3) || '° de ' || split_part(g.nivel, '_', 1)]
                       else g.cursos end,
         nivel = null
    from iniciativas i
   where i.id = g.iniciativa_id and i.tipo = 'taller' and g.tipo = 'modular'
  returning g.id
)
update ac_inscripciones s set oferta = 'taller'
  from pasan where s.grupo_id = pasan.id and s.oferta <> 'taller';
