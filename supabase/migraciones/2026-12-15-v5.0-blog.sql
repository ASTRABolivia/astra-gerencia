-- =====================================================================
-- V5.0 · Blog de la web (astrabolivia.org/blog) escrito desde el portal (15 dic 2026)
-- · blog_editores: quién puede escribir (lo elige el admin en Portal → Blog).
-- · blog_articulos: artículos (borrador | publicado). La web lee solo los publicados
--   con la clave pública (anon) y solo las columnas que muestra.
-- · blog_ajustes: enlace "deploy hook" de Vercel para que la web se actualice al publicar
--   (solo lo lee el servidor con la service role).
-- · Bucket público "blog": portadas e imágenes de los artículos.
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

create table if not exists public.blog_editores (
  perfil_id uuid primary key references public.perfiles (id) on delete cascade,
  agregado_por uuid references public.perfiles (id) on delete set null default auth.uid(),
  agregado_en timestamptz not null default now()
);

-- ¿Puede escribir en el blog? El admin siempre; los demás, si el admin los eligió y están activos.
create or replace function public.blog_escritor() returns boolean
language sql stable security definer set search_path = public as $$
  select es_admin() or exists (
    select 1 from blog_editores e join perfiles p on p.id = e.perfil_id
    where e.perfil_id = auth.uid() and p.activo
  )
$$;
grant execute on function public.blog_escritor() to authenticated, service_role;

create table if not exists public.blog_articulos (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and position('volver' in slug) = 0),
  titulo text not null default '',
  bajada text not null default '',
  categoria text not null default 'astra'
    check (categoria in ('sector', 'astra', 'academy', 'rocket-lab', 'world', 'oas')),
  contenido_html text not null default '',
  contenido_json jsonb,
  portada_url text,
  portada_alt text not null default '',
  autor_nombre text not null default '',
  autor_cargo text not null default '',
  autor_foto_url text,
  destacado boolean not null default false,
  estado text not null default 'borrador' check (estado in ('borrador', 'publicado')),
  fecha date not null default ((now() at time zone 'America/La_Paz')::date),
  publicado_en timestamptz,
  creado_por uuid references public.perfiles (id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now(),
  actualizado_por uuid references public.perfiles (id) on delete set null,
  actualizado_en timestamptz not null default now(),
  -- Para publicar hace falta título, resumen y texto.
  constraint blog_articulos_listo check (
    estado = 'borrador'
    or (length(btrim(titulo)) > 0 and length(btrim(bajada)) > 0 and length(btrim(contenido_html)) > 0)
  )
);
create index if not exists blog_articulos_estado_fecha on public.blog_articulos (estado, fecha desc);

-- Fechas de edición y de publicación; un solo artículo destacado a la vez.
create or replace function public.blog_al_guardar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.actualizado_en := now();
  new.actualizado_por := coalesce(auth.uid(), new.actualizado_por);
  if new.estado = 'publicado' and new.publicado_en is null then
    new.publicado_en := now();
  end if;
  if new.destacado and (tg_op = 'INSERT' or not old.destacado) then
    update blog_articulos set destacado = false where id <> new.id and destacado;
  end if;
  return new;
end;
$$;
drop trigger if exists blog_al_guardar on public.blog_articulos;
create trigger blog_al_guardar before insert or update on public.blog_articulos
  for each row execute function public.blog_al_guardar();

create table if not exists public.blog_ajustes (
  id int primary key default 1 check (id = 1),
  deploy_hook text,
  actualizado_en timestamptz not null default now()
);
insert into public.blog_ajustes (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------
alter table public.blog_editores enable row level security;
alter table public.blog_articulos enable row level security;
alter table public.blog_ajustes enable row level security;

drop policy if exists blog_editores_ver on public.blog_editores;
create policy blog_editores_ver on public.blog_editores for select to authenticated
  using (es_admin() or perfil_id = auth.uid());
drop policy if exists blog_editores_agregar on public.blog_editores;
create policy blog_editores_agregar on public.blog_editores for insert to authenticated
  with check (es_admin());
drop policy if exists blog_editores_quitar on public.blog_editores;
create policy blog_editores_quitar on public.blog_editores for delete to authenticated
  using (es_admin());

-- La web (anon) solo ve lo publicado; el equipo del blog ve y edita todo.
drop policy if exists blog_publicados on public.blog_articulos;
create policy blog_publicados on public.blog_articulos for select to anon, authenticated
  using (estado = 'publicado');
drop policy if exists blog_ver on public.blog_articulos;
create policy blog_ver on public.blog_articulos for select to authenticated
  using (blog_escritor());
drop policy if exists blog_crear on public.blog_articulos;
create policy blog_crear on public.blog_articulos for insert to authenticated
  with check (blog_escritor());
drop policy if exists blog_editar on public.blog_articulos;
create policy blog_editar on public.blog_articulos for update to authenticated
  using (blog_escritor()) with check (blog_escritor());
-- Borra el admin o quien lo creó.
drop policy if exists blog_borrar on public.blog_articulos;
create policy blog_borrar on public.blog_articulos for delete to authenticated
  using (blog_escritor() and (es_admin() or creado_por = auth.uid()));

grant select, insert, delete on public.blog_editores to authenticated;
grant all on public.blog_editores to service_role;
grant select, insert, update, delete on public.blog_articulos to authenticated;
grant all on public.blog_articulos to service_role;
-- La web solo puede leer las columnas que muestra (no el borrador del editor ni quién lo creó).
revoke all on public.blog_articulos from anon;
grant select (id, slug, titulo, bajada, categoria, contenido_html, portada_url, portada_alt,
              autor_nombre, autor_cargo, autor_foto_url, destacado, estado, fecha, publicado_en, actualizado_en)
  on public.blog_articulos to anon;
grant all on public.blog_ajustes to service_role;

-- ---------------------------------------------------------------------
-- Imágenes (bucket público: la web las muestra sin iniciar sesión)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('blog', 'blog', true, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

drop policy if exists blog_imagenes_subir on storage.objects;
create policy blog_imagenes_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'blog' and blog_escritor());
drop policy if exists blog_imagenes_cambiar on storage.objects;
create policy blog_imagenes_cambiar on storage.objects for update to authenticated
  using (bucket_id = 'blog' and blog_escritor());
drop policy if exists blog_imagenes_borrar on storage.objects;
create policy blog_imagenes_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'blog' and blog_escritor());

select 'blog listo' as resultado,
       (select count(*) from public.blog_articulos) as articulos,
       (select count(*) from public.blog_editores) as editores;
