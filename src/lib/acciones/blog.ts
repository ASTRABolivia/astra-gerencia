"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { actualizarWeb, exigirEscritor, leerDeployHook } from "../blog";
import { limpiarHtml, tieneContenido } from "../blog-html";
import { CATEGORIAS_BLOG, SLUG_VALIDO, type CambiosArticulo } from "../blog-opciones";
import { exigirAdmin } from "../sesion";
import { crearClienteAdmin } from "../supabase/server";
import type { Estado } from "../tipos";

export type EstadoGuardado = { ok?: boolean; error?: string; actualizado_en?: string };

const corto = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
// En producción solo https; en la computadora también la Supabase local (http://127.0.0.1).
const url = (v: unknown) => {
  const s = corto(v, 600);
  return s.startsWith("https://") || (process.env.NODE_ENV !== "production" && s.startsWith("http://")) ? s : null;
};

/** Traduce los errores de la base a algo que se entienda. */
function mensajeError(e: { code?: string; message?: string } | null): string {
  if (!e) return "No se pudo guardar.";
  if (e.code === "23505") return "Esa dirección (slug) ya la usa otro artículo. Cámbiala en Ajustes.";
  if (e.code === "23514" && e.message?.includes("blog_articulos_listo"))
    return "Para publicar hace falta título, resumen (subtítulo) y texto.";
  if (e.code === "23514") return "Revisa la dirección del artículo: solo minúsculas, números y guiones, sin la palabra «volver».";
  if (e.code === "42501") return "No tienes permiso para escribir en el blog.";
  return "No se pudo guardar. Revisa tu conexión e intenta de nuevo.";
}

/** Crea un borrador vacío y abre el editor. */
export async function crearArticulo() {
  const { supabase, perfil } = await exigirEscritor();
  const { data, error } = await supabase
    .from("blog_articulos")
    .insert({
      slug: `borrador-${crypto.randomUUID().slice(0, 8)}`,
      autor_nombre: perfil.nombre || "",
      categoria: "astra",
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(mensajeError(error));
  redirect(`/blog/${data.id}`);
}

/** Guardado automático del editor. */
export async function guardarArticulo(id: string, c: CambiosArticulo): Promise<EstadoGuardado> {
  const { supabase } = await exigirEscritor();
  const slug = corto(c.slug, 90);
  if (!SLUG_VALIDO.test(slug) || slug.includes("volver"))
    return { error: "La dirección solo puede tener minúsculas, números y guiones (sin tildes ni la palabra «volver»)." };
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(c.fecha) ? c.fecha : undefined;
  const html = limpiarHtml(String(c.contenido_html ?? ""));
  const { data, error } = await supabase
    .from("blog_articulos")
    .update({
      titulo: corto(c.titulo, 200),
      bajada: corto(c.bajada, 400),
      categoria: CATEGORIAS_BLOG.some((x) => x.id === c.categoria) ? c.categoria : "astra",
      slug,
      ...(fecha ? { fecha } : {}),
      portada_url: url(c.portada_url),
      portada_alt: corto(c.portada_alt, 300),
      autor_nombre: corto(c.autor_nombre, 80),
      autor_cargo: corto(c.autor_cargo, 80),
      autor_foto_url: url(c.autor_foto_url),
      destacado: c.destacado === true,
      contenido_html: tieneContenido(html) ? html : "",
      contenido_json: c.contenido_json ?? null,
    })
    .eq("id", id)
    .select("actualizado_en")
    .maybeSingle();
  if (error) return { error: mensajeError(error) };
  if (!data) return { error: "No se encontró el artículo o ya no tienes permiso." };
  return { ok: true, actualizado_en: data.actualizado_en };
}

/** Publica (o vuelve a publicar) y pide a Vercel que actualice la web. */
export async function publicarArticulo(id: string): Promise<Estado> {
  const { supabase } = await exigirEscritor();
  const { data, error } = await supabase.from("blog_articulos").update({ estado: "publicado" }).eq("id", id).select("slug").maybeSingle();
  if (error || !data) return { error: mensajeError(error) };
  revalidatePath("/blog");
  const hay = Boolean(await leerDeployHook());
  after(() => actualizarWeb().then(() => undefined));
  return {
    ok: hay
      ? "¡Publicado! La web se actualiza en 1 a 2 minutos."
      : "Publicado. Falta conectar la actualización automática de la web (Blog → Actualización de la web).",
  };
}

/** Lo saca de la web (vuelve a borrador). */
export async function despublicarArticulo(id: string): Promise<Estado> {
  const { supabase } = await exigirEscritor();
  const { data, error } = await supabase.from("blog_articulos").update({ estado: "borrador" }).eq("id", id).select("id").maybeSingle();
  if (error || !data) return { error: mensajeError(error) };
  revalidatePath("/blog");
  after(() => actualizarWeb().then(() => undefined));
  return { ok: "Ya no está en la web. Quedó como borrador." };
}

/** Pide a Vercel que vuelva a armar la web con lo último guardado. */
export async function actualizarEnLaWeb(): Promise<Estado> {
  await exigirEscritor();
  if (!(await leerDeployHook())) return { error: "Falta conectar la actualización automática de la web (Blog → Actualización de la web)." };
  return (await actualizarWeb())
    ? { ok: "Listo: la web se actualiza en 1 a 2 minutos." }
    : { error: "Vercel no respondió. Intenta de nuevo en un rato." };
}

/** Borra el artículo y sus imágenes. */
export async function borrarArticulo(id: string) {
  const { supabase } = await exigirEscritor();
  const { data: antes } = await supabase.from("blog_articulos").select("estado").eq("id", id).maybeSingle();
  const { data, error } = await supabase.from("blog_articulos").delete().eq("id", id).select("id");
  if (error || !data?.length) throw new Error("No se pudo borrar: solo lo borra quien lo creó o el admin.");
  const { data: archivos } = await supabase.storage.from("blog").list(`articulos/${id}`, { limit: 1000 });
  if (archivos?.length) await supabase.storage.from("blog").remove(archivos.map((a) => `articulos/${id}/${a.name}`));
  if (antes?.estado === "publicado") after(() => actualizarWeb().then(() => undefined));
  revalidatePath("/blog");
  redirect("/blog");
}

/** El admin elige quién puede escribir en el blog. */
export async function guardarEditores(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await exigirAdmin();
  const elegidos = new Set(fd.getAll("editores").map(String));
  const { data: actuales, error } = await supabase.from("blog_editores").select("perfil_id");
  if (error) return { error: "No se pudo leer la lista. ¿Ya se ejecutó la migración V5.0 en Supabase?" };
  const ya = new Set((actuales ?? []).map((e) => e.perfil_id as string));
  const agregar = [...elegidos].filter((p) => !ya.has(p));
  const quitar = [...ya].filter((p) => !elegidos.has(p));
  if (agregar.length) {
    const { error: e } = await supabase.from("blog_editores").insert(agregar.map((perfil_id) => ({ perfil_id })));
    if (e) return { error: "No se pudo guardar la lista." };
  }
  if (quitar.length) {
    const { error: e } = await supabase.from("blog_editores").delete().in("perfil_id", quitar);
    if (e) return { error: "No se pudo guardar la lista." };
  }
  revalidatePath("/", "layout");
  return { ok: "Listo: se guardó quién puede escribir en el blog." };
}

/** El admin pega el "deploy hook" de Vercel del proyecto astra-web. */
export async function guardarDeployHook(_: Estado, fd: FormData): Promise<Estado> {
  await exigirAdmin();
  const hook = corto(fd.get("deploy_hook"), 400);
  if (hook && !hook.startsWith("https://api.vercel.com/v1/integrations/deploy/"))
    return { error: "Ese enlace no parece un Deploy Hook de Vercel (empieza con https://api.vercel.com/v1/integrations/deploy/)." };
  const { error } = await crearClienteAdmin()
    .from("blog_ajustes")
    .update({ deploy_hook: hook || null, actualizado_en: new Date().toISOString() })
    .eq("id", 1);
  if (error) return { error: "No se pudo guardar. ¿Ya se ejecutó la migración V5.0 en Supabase?" };
  revalidatePath("/blog");
  return { ok: hook ? "Conectado: al publicar, la web se actualizará sola." : "Se quitó el enlace." };
}
