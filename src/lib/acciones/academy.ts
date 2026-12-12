"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obtenerAcademy } from "../academy";
import { crearClienteAdmin } from "../supabase/server";
import { ESTADOS_CURSO, NIVELES, TEMAS, TIPOS_LECCION, crearSlug, idYoutube, type EstadoCurso } from "../academy-opciones";
import type { Estado } from "../tipos";

// Los permisos reales están en la base (RLS y triggers de aca_*): aquí se valida y se da un mensaje claro.

type Supa = Awaited<ReturnType<typeof obtenerAcademy>>["supabase"];
const texto = (fd: FormData, k: string, max = 5000) => String(fd.get(k) ?? "").trim().slice(0, max);
const refrescar = () => revalidatePath("/academy", "layout");
const esUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

function datosCurso(fd: FormData) {
  const tema = texto(fd, "tema");
  const nivel = texto(fd, "nivel");
  const iniciativa = texto(fd, "iniciativa_id");
  return {
    titulo: texto(fd, "titulo", 140),
    resumen: texto(fd, "resumen", 400),
    descripcion: texto(fd, "descripcion", 20000),
    tema: TEMAS.some((t) => t.clave === tema) ? tema : "otro",
    nivel: NIVELES.some((n) => n.clave === nivel) ? nivel : "basico",
    duracion_texto: texto(fd, "duracion_texto", 60),
    iniciativa_id: esUuid(iniciativa) ? iniciativa : null,
  };
}

/** Dirección libre a partir del título: marte, marte-2, marte-3… */
async function slugLibre(supabase: Supa, base: string, excepto?: string) {
  const raiz = crearSlug(base) || "curso";
  for (let n = 1; n < 50; n++) {
    const slug = n === 1 ? raiz : `${raiz}-${n}`;
    let q = supabase.from("aca_cursos").select("id").eq("slug", slug);
    if (excepto) q = q.neq("id", excepto);
    const { data } = await q.maybeSingle();
    if (!data) return slug;
  }
  return `${raiz}-${Date.now()}`;
}

// ---------- Cursos ----------

export async function crearCurso(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const datos = datosCurso(fd);
  if (datos.titulo.length < 2) return { error: "Escribe el título del curso." };
  // Otro curso con el mismo título creado en el mismo instante podría tomar la dirección: se reintenta una vez.
  let slug = await slugLibre(supabase, datos.titulo);
  let { data, error } = await supabase.from("aca_cursos").insert({ ...datos, slug }).select("id").single();
  if (error?.code === "23505") {
    slug = await slugLibre(supabase, `${datos.titulo}-${Math.floor(Math.random() * 900 + 100)}`);
    ({ data, error } = await supabase.from("aca_cursos").insert({ ...datos, slug }).select("id").single());
  }
  if (error || !data) return { error: "No se pudo crear el curso. ¿Eres del área Academy?" };
  refrescar();
  redirect(`/academy/cursos/${data.id}`);
}

export async function editarCurso(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, jefe } = await obtenerAcademy();
  const datos = datosCurso(fd);
  if (datos.titulo.length < 2) return { error: "El curso necesita un título." };
  const slug = crearSlug(texto(fd, "slug", 80));
  if (!slug) return { error: "La dirección del curso no puede quedar vacía." };
  const cambios = { ...datos, slug, ...(jefe ? { destacado: fd.get("destacado") === "on" } : {}) };
  const { data, error } = await supabase.from("aca_cursos").update(cambios).eq("id", id).select("id");
  if (error?.code === "23505") return { error: "Ya hay otro curso con esa dirección. Cambia la dirección." };
  if (error || !data?.length) return { error: "No se pudo guardar. ¿Eres docente de este curso?" };
  refrescar();
  return { ok: "Cambios guardados." };
}

/** Borrador ⇄ revisión lo hace el docente; publicar, archivar o despublicar, solo el jefe de Academy (lo exige la base). */
export async function cambiarEstadoCurso(id: string, estado: EstadoCurso): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  if (!ESTADOS_CURSO.some((e) => e.clave === estado)) return { error: "Estado inválido." };
  if (estado === "publicado" || estado === "revision") {
    const { count } = await supabase.from("aca_lecciones").select("id", { count: "exact", head: true }).eq("curso_id", id);
    if (!count) return { error: "Agrega al menos una lección antes." };
  }
  const { data, error } = await supabase.from("aca_cursos").update({ estado }).eq("id", id).select("id");
  if (error?.message?.includes("jefe de Academy")) return { error: "Solo el jefe de Academy puede publicar, despublicar o archivar." };
  if (error || !data?.length) return { error: "No se pudo cambiar el estado." };
  refrescar();
  const mensajes: Record<EstadoCurso, string> = {
    borrador: "El curso volvió a borrador.",
    revision: "Enviado a revisión: el jefe de Academy lo verá y lo publicará.",
    publicado: "¡Curso publicado! Ya aparece en el catálogo de Academy.",
    archivado: "Curso archivado: salió del catálogo; sus inscritos lo siguen viendo.",
  };
  return { ok: mensajes[estado] };
}

export async function borrarCurso(id: string): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const { data, error } = await supabase.from("aca_cursos").delete().eq("id", id).select("id");
  if (error || !data?.length) return { error: "No se pudo borrar. Un curso publicado o archivado solo lo borra el jefe de Academy." };
  // Después, sus archivos (la base ya borró lo demás en cascada). Lo hace el servidor porque ya no hay curso que dé permiso.
  await borrarCarpeta(id);
  refrescar();
  redirect("/academy");
}

async function borrarCarpeta(cursoId: string) {
  try {
    const admin = crearClienteAdmin();
    for (const bucket of ["academy-materiales", "academy-portadas"]) {
      const { data: archivos } = await admin.storage.from(bucket).list(cursoId, { limit: 1000 });
      if (archivos?.length) await admin.storage.from(bucket).remove(archivos.map((a) => `${cursoId}/${a.name}`));
    }
  } catch {
    // Si falla, quedan archivos sueltos en Storage; no afecta al portal.
  }
}

/** Se llama después de que el navegador subió la imagen a Storage. */
export async function fijarPortada(id: string, ruta: string | null): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  if (ruta && !ruta.startsWith(`${id}/`)) return { error: "Ruta de portada inválida." };
  const { data: antes } = await supabase.from("aca_cursos").select("portada_path").eq("id", id).maybeSingle();
  const { data, error } = await supabase.from("aca_cursos").update({ portada_path: ruta }).eq("id", id).select("id");
  if (error || !data?.length) return { error: "No se pudo guardar la portada." };
  if (antes?.portada_path && antes.portada_path !== ruta) await supabase.storage.from("academy-portadas").remove([antes.portada_path]);
  refrescar();
  return { ok: ruta ? "Portada actualizada." : "Portada quitada." };
}

// ---------- Docentes (los nombra el jefe de Academy) ----------

export async function sumarDocente(cursoId: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const perfilId = texto(fd, "perfil_id");
  if (!esUuid(perfilId)) return { error: "Elige a una persona." };
  const { error } = await supabase.from("aca_curso_docentes").insert({ curso_id: cursoId, perfil_id: perfilId });
  if (error && error.code !== "23505") return { error: "No se pudo sumar. Solo el jefe de Academy nombra docentes." };
  refrescar();
  return { ok: "Docente sumado al curso." };
}

export async function quitarDocente(cursoId: string, perfilId: string): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const { data, error } = await supabase.from("aca_curso_docentes").delete().eq("curso_id", cursoId).eq("perfil_id", perfilId).select("perfil_id");
  if (error || !data?.length) return { error: "No se pudo quitar." };
  refrescar();
  return {};
}

// ---------- Módulos ----------

export async function crearModulo(cursoId: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const titulo = texto(fd, "titulo", 140);
  if (!titulo) return { error: "Escribe el nombre del módulo." };
  const { error } = await supabase.from("aca_modulos").insert({ curso_id: cursoId, titulo });
  if (error) return { error: "No se pudo agregar el módulo." };
  refrescar();
  return { ok: "Módulo agregado." };
}

export async function renombrarModulo(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const titulo = texto(fd, "titulo", 140);
  if (!titulo) return { error: "El módulo necesita un nombre." };
  const { data, error } = await supabase.from("aca_modulos").update({ titulo }).eq("id", id).select("id");
  if (error || !data?.length) return { error: "No se pudo guardar." };
  refrescar();
  return { ok: "Guardado." };
}

export async function borrarModulo(id: string): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const { data: lecciones } = await supabase.from("aca_lecciones").select("id").eq("modulo_id", id);
  const rutas = await rutasDeMateriales(supabase, (lecciones ?? []).map((l) => l.id));
  const { data, error } = await supabase.from("aca_modulos").delete().eq("id", id).select("id");
  if (error || !data?.length) return { error: "No se pudo borrar el módulo." };
  if (rutas.length) await supabase.storage.from("academy-materiales").remove(rutas);
  refrescar();
  return {};
}

/** Sube o baja un elemento intercambiándolo con su vecino (y renumera 1, 2, 3…). */
async function mover(tabla: "aca_modulos" | "aca_lecciones", padre: "curso_id" | "modulo_id", id: string, direccion: -1 | 1): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const { data: yo } = await supabase.from(tabla).select(`id, ${padre}`).eq("id", id).maybeSingle();
  if (!yo) return { error: "No se encontró." };
  const padreId = (yo as unknown as Record<string, string>)[padre];
  const { data: hermanos } = await supabase.from(tabla).select("id, orden").eq(padre, padreId).order("orden");
  const lista = (hermanos ?? []) as { id: string; orden: number }[];
  const i = lista.findIndex((h) => h.id === id);
  const j = i + direccion;
  if (i < 0 || j < 0 || j >= lista.length) return {};
  [lista[i], lista[j]] = [lista[j], lista[i]];
  await Promise.all(lista.map((h, k) => (h.orden === k + 1 ? null : supabase.from(tabla).update({ orden: k + 1 }).eq("id", h.id))));
  refrescar();
  return {};
}

export async function moverModulo(id: string, direccion: -1 | 1): Promise<Estado> {
  return mover("aca_modulos", "curso_id", id, direccion);
}

// ---------- Lecciones ----------

export async function crearLeccion(moduloId: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const titulo = texto(fd, "titulo", 160);
  const tipo = texto(fd, "tipo");
  if (!titulo) return { error: "Escribe el título de la lección." };
  const { data, error } = await supabase
    .from("aca_lecciones")
    .insert({ modulo_id: moduloId, titulo, tipo: TIPOS_LECCION.some((t) => t.clave === tipo) ? tipo : "video" })
    .select("id")
    .single();
  if (error || !data) return { error: "No se pudo agregar la lección." };
  refrescar();
  redirect(`/academy/lecciones/${data.id}`);
}

export async function editarLeccion(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const titulo = texto(fd, "titulo", 160);
  const tipo = texto(fd, "tipo");
  const video = texto(fd, "youtube_url", 500);
  const duracion = texto(fd, "duracion_min");
  if (!titulo) return { error: "La lección necesita un título." };
  if (video && !idYoutube(video)) return { error: "Ese enlace no es de un video de YouTube. Cópialo desde el botón «Compartir» del video." };
  const minutos = duracion ? Number.parseInt(duracion, 10) : null;
  if (minutos !== null && (!Number.isFinite(minutos) || minutos < 0 || minutos > 600)) return { error: "La duración va en minutos (de 0 a 600)." };

  const { data, error } = await supabase
    .from("aca_lecciones")
    .update({ titulo, tipo: TIPOS_LECCION.some((t) => t.clave === tipo) ? tipo : "video", duracion_min: minutos, vista_previa: fd.get("vista_previa") === "on" })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) return { error: "No se pudo guardar la lección. ¿Eres docente de este curso?" };
  const { error: e2 } = await supabase
    .from("aca_lecciones_contenido")
    .update({ texto: texto(fd, "texto", 50000), youtube_url: video || null })
    .eq("leccion_id", id);
  if (e2) return { error: "Se guardó el título, pero no el texto ni el video. Intenta de nuevo." };
  refrescar();
  return { ok: "Lección guardada." };
}

export async function borrarLeccion(id: string, cursoId: string): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const rutas = await rutasDeMateriales(supabase, [id]);
  const { data, error } = await supabase.from("aca_lecciones").delete().eq("id", id).select("id");
  if (error || !data?.length) return { error: "No se pudo borrar la lección." };
  if (rutas.length) await supabase.storage.from("academy-materiales").remove(rutas);
  refrescar();
  redirect(`/academy/cursos/${cursoId}`);
}

export async function moverLeccion(id: string, direccion: -1 | 1): Promise<Estado> {
  return mover("aca_lecciones", "modulo_id", id, direccion);
}

// ---------- Materiales ----------

/** Se llama después de que el navegador subió el archivo al bucket academy-materiales. */
export async function registrarArchivo(leccionId: string, ruta: string, nombre: string, tamano: number): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const { data: l } = await supabase.from("aca_lecciones").select("curso_id").eq("id", leccionId).maybeSingle();
  if (!l || !ruta.startsWith(`${l.curso_id}/`)) return { error: "Ruta de archivo inválida." };
  const { error } = await supabase
    .from("aca_recursos")
    .insert({ leccion_id: leccionId, nombre: nombre.slice(0, 160) || "Material", archivo_path: ruta, tamano_bytes: Math.max(0, Math.round(tamano)) || null });
  if (error) {
    await supabase.storage.from("academy-materiales").remove([ruta]);
    return { error: "No se pudo guardar el material." };
  }
  refrescar();
  return { ok: "Material agregado." };
}

export async function agregarEnlace(leccionId: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const nombre = texto(fd, "nombre", 160);
  const enlace = texto(fd, "enlace", 1000);
  if (!nombre) return { error: "Escribe cómo se llama el enlace." };
  let url: URL;
  try {
    url = new URL(enlace);
  } catch {
    return { error: "El enlace debe empezar con https://" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { error: "El enlace debe empezar con https://" };
  const { error } = await supabase.from("aca_recursos").insert({ leccion_id: leccionId, nombre, enlace: url.toString() });
  if (error) return { error: "No se pudo agregar el enlace." };
  refrescar();
  return { ok: "Enlace agregado." };
}

export async function borrarRecurso(id: string): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const { data, error } = await supabase.from("aca_recursos").delete().eq("id", id).select("archivo_path");
  if (error || !data?.length) return { error: "No se pudo quitar." };
  if (data[0].archivo_path) await supabase.storage.from("academy-materiales").remove([data[0].archivo_path]);
  refrescar();
  return {};
}

async function rutasDeMateriales(supabase: Supa, lecciones: string[]) {
  if (!lecciones.length) return [];
  const { data } = await supabase.from("aca_recursos").select("archivo_path").in("leccion_id", lecciones).not("archivo_path", "is", null);
  return (data ?? []).map((r) => r.archivo_path as string);
}
