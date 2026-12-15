"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { after } from "next/server";
import { avisarMarketing } from "../correo";
import { fecha as fechaTexto, nombreDe } from "../formato";
import { obtenerMarketing } from "../marketing";
import {
  ESTADOS_PIEZA,
  FORMATOS,
  MOMENTOS,
  PILARES,
  PROMOCIONA,
  RATIOS,
  REDES,
  ROLES_MKT,
  esDe,
  op,
  type EstadoPieza,
} from "../marketing-opciones";
import { abrirSubida, actualizarDrivePieza, aLaPapelera, archivoSubido, subirPorServidor } from "../drive-marketing";
import { rutaRecibido } from "../enlace-recibido";
import { registrarRecibido } from "../recibido";
import { crearClienteAdmin } from "../supabase/server";
import type { Estado, PersonaResumen } from "../tipos";

/*
 * Marketing y Comunicación. Los permisos reales los aplica la base (RLS y triggers):
 * el jefe de Marketing (o el admin) crea, asigna y da el visto bueno;
 * el responsable mueve su publicación hasta "para visto bueno";
 * gestión de redes programa y publica; producción audiovisual escribe los guiones.
 */

const texto = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opcional = (fd: FormData, k: string) => texto(fd, k) || null;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^\d{2}:\d{2}(:\d{2})?$/;
const ID = /^[0-9a-f-]{36}$/i;
const idOpcional = (fd: FormData, k: string) => (ID.test(texto(fd, k)) ? texto(fd, k) : null);
const refrescar = () => revalidatePath("/", "layout");

type Destino = { email: string; nombre: string };

/** Jefes de Marketing y admins activos (quienes dan el visto bueno). */
async function aprobadores(excepto: string): Promise<Destino[]> {
  const admin = crearClienteAdmin();
  const [{ data: jefes }, { data: admins }] = await Promise.all([
    admin
      .from("miembros_area")
      .select("perfil:perfiles!inner(id, email, nombre, activo), area:areas!inner(clave)")
      .eq("rol_area", "jefe")
      .eq("area.clave", "marketing")
      .eq("perfil.activo", true),
    admin.from("perfiles").select("id, email, nombre").eq("rol", "admin").eq("activo", true),
  ]);
  const todos = [...((jefes ?? []) as unknown as { perfil: PersonaResumen }[]).map((j) => j.perfil), ...((admins ?? []) as PersonaResumen[])];
  const vistos = new Set<string>();
  return todos
    .filter((p) => p.email && p.id !== excepto && !vistos.has(p.id) && vistos.add(p.id))
    .map((p) => ({ email: p.email, nombre: nombreDe(p) }));
}

async function persona(id: string | null): Promise<(PersonaResumen & { activo: boolean }) | null> {
  if (!id) return null;
  const { data } = await crearClienteAdmin().from("perfiles").select("id, email, nombre, activo").eq("id", id).maybeSingle();
  return data as (PersonaResumen & { activo: boolean }) | null;
}

function enSegundoPlano(fn: () => Promise<void>) {
  after(async () => {
    try {
      await fn();
    } catch (e) {
      console.error("[correo] Error en aviso de Marketing:", e);
    }
  });
}

/** Mantiene al día la carpeta de Drive de la publicación (Word de detalles y nombre), sin hacer esperar. */
function alDrive(piezaId: string) {
  after(async () => {
    try {
      await actualizarDrivePieza(piezaId);
    } catch (e) {
      console.error("[drive] No se pudo actualizar la carpeta de la publicación:", e);
    }
  });
}

// ---------- Publicaciones ----------

function leerPieza(fd: FormData) {
  const titulo = texto(fd, "titulo");
  const formato = texto(fd, "formato");
  const pilar = texto(fd, "pilar");
  const promociona = opcional(fd, "promociona");
  const momento = opcional(fd, "momento");
  const fecha = opcional(fd, "fecha");
  const hora = opcional(fd, "hora");
  const redes = fd.getAll("redes").map(String).filter((r) => esDe(REDES, r));
  const ratios = [...new Set(fd.getAll("ratios").map(String).filter((r) => esDe(RATIOS, r)))];
  const fechaEntrega = opcional(fd, "fecha_entrega");
  const referencia = opcional(fd, "referencia_link");
  // "fundacionpatino" → "@fundacionpatino"
  const colaboracion = opcional(fd, "colaboracion")?.replace(/^@?/, "@").slice(0, 80) ?? null;
  if (titulo.length < 2 || titulo.length > 160) return { error: "Escribe el título de la publicación." } as const;
  if (!esDe(FORMATOS, formato)) return { error: "Elige el formato." } as const;
  if (!esDe(PILARES, pilar)) return { error: "Elige el pilar de contenido." } as const;
  if (promociona && !esDe(PROMOCIONA, promociona)) return { error: "Elige qué se promociona." } as const;
  if (momento && !esDe(MOMENTOS, momento)) return { error: "Revisa el momento del evento." } as const;
  if (fecha && !FECHA.test(fecha)) return { error: "Revisa la fecha." } as const;
  if (hora && !HORA.test(hora)) return { error: "Revisa la hora." } as const;
  if (fechaEntrega && !FECHA.test(fechaEntrega)) return { error: "Revisa la fecha de entrega." } as const;
  if (referencia && !/^https?:\/\/\S+$/i.test(referencia)) return { error: "El link de referencia debe empezar con https://" } as const;
  return {
    datos: {
      titulo,
      formato,
      pilar,
      promociona,
      aliado: promociona === "institucional" ? opcional(fd, "aliado") : null,
      redes,
      iniciativa_id: idOpcional(fd, "iniciativa_id"),
      evento_id: idOpcional(fd, "evento_id"),
      momento: idOpcional(fd, "evento_id") ? momento : null,
      fecha,
      hora,
      ratios,
      fecha_entrega: fechaEntrega,
      colaboracion: colaboracion === "@" ? null : colaboracion,
      etiquetas: opcional(fd, "etiquetas")?.slice(0, 500) ?? null,
      referencia_link: referencia,
      responsable_id: idOpcional(fd, "responsable_id"),
      copy: opcional(fd, "copy"),
    },
  } as const;
}

function avisarAsignada(piezaId: string, responsableId: string | null, quien: string, yo: string) {
  if (!responsableId || responsableId === yo) return;
  enSegundoPlano(async () => {
    const admin = crearClienteAdmin();
    const [p, { data: pz }, { data: tarea }] = await Promise.all([
      persona(responsableId),
      admin.from("mkt_piezas").select("titulo, formato, pilar, fecha, fecha_entrega, ratios, copy, campana:iniciativas(nombre)").eq("id", piezaId).single(),
      admin.from("tareas").select("id").eq("pieza_id", piezaId).maybeSingle(),
    ]);
    if (!p?.activo || !p.email || !pz) return;
    const campana = (pz.campana as unknown as { nombre: string } | null)?.nombre;
    const recibido = tarea ? rutaRecibido(tarea.id, responsableId, yo) : undefined;
    await avisarMarketing({
      para: [{ email: p.email, nombre: nombreDe(p) }],
      asunto: `Nueva publicación para ti: ${pz.titulo}`,
      intro: `${quien} te asignó una **publicación de Marketing**.`,
      titulo: pz.titulo,
      descripcion: pz.copy,
      filas: [
        ["Formato", op(FORMATOS, pz.formato).texto + (pz.ratios?.length ? ` · ${pz.ratios.join(", ")}` : "")],
        ["Pilar", op(PILARES, pz.pilar).texto],
        ...(campana ? ([["Campaña", campana]] as [string, string][]) : []),
        ["Entregas el", pz.fecha_entrega ? fechaTexto(pz.fecha_entrega) : "Sin fecha"],
        ["Sale el", pz.fecha ? fechaTexto(pz.fecha) : "Sin fecha"],
      ],
      ...(recibido
        ? { boton: { texto: "✓ Marcar como recibida", ruta: recibido }, botonSecundario: { texto: "Ver la publicación", ruta: `/marketing/piezas/${piezaId}` } }
        : { boton: { texto: "Ver la publicación", ruta: `/marketing/piezas/${piezaId}` } }),
    });
  });
}

async function insertarPieza(fd: FormData): Promise<{ id?: string; error?: string }> {
  const { supabase, perfil } = await obtenerMarketing();
  const r = leerPieza(fd);
  if ("error" in r) return { error: r.error };
  const { data, error } = await supabase
    .from("mkt_piezas")
    .insert({ ...r.datos, estado: r.datos.responsable_id ? "produccion" : "idea", creado_por: perfil.id })
    .select("id")
    .single();
  if (error || !data) return { error: "No se pudo guardar. Solo el jefe de Marketing crea publicaciones." };
  avisarAsignada(data.id, r.datos.responsable_id, nombreDe(perfil), perfil.id);
  refrescar();
  return { id: data.id };
}

export async function crearPieza(_: Estado, fd: FormData): Promise<Estado> {
  const r = await insertarPieza(fd);
  if (!r.id) return { error: r.error };
  redirect(`/marketing/piezas/${r.id}`);
}

/** Crear desde el formulario con archivos: devuelve el id para que el navegador suba los archivos y luego abra la publicación. */
export async function crearPiezaConArchivos(fd: FormData): Promise<{ id?: string; error?: string }> {
  return insertarPieza(fd);
}

export async function editarPieza(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerMarketing();
  const r = leerPieza(fd);
  if ("error" in r) return { error: r.error };
  const { data: antes } = await supabase.from("mkt_piezas").select("responsable_id").eq("id", id).maybeSingle();
  const { data } = await supabase.from("mkt_piezas").update(r.datos).eq("id", id).select("id");
  if (!data?.length) return { error: "No se pudo guardar. Solo el jefe de Marketing edita los datos." };
  if (antes && antes.responsable_id !== r.datos.responsable_id) avisarAsignada(id, r.datos.responsable_id, nombreDe(perfil), perfil.id);
  alDrive(id);
  refrescar();
  return { ok: "Cambios guardados." };
}

/** Mover por el flujo: producción, para visto bueno, programado, publicado… */
export async function moverPieza(id: string, estado: EstadoPieza): Promise<Estado> {
  const { supabase, perfil } = await obtenerMarketing();
  if (!esDe(ESTADOS_PIEZA, estado)) return { error: "Estado no válido." };
  const { data, error } = await supabase.from("mkt_piezas").update({ estado }).eq("id", id).select("titulo, formato, pilar, fecha, copy");
  if (error || !data?.length) return { error: error?.message.includes("visto bueno") ? "Ese paso necesita tu visto bueno o el del jefe." : "No se pudo cambiar el estado." };
  if (estado === "revision") {
    const pz = data[0];
    enSegundoPlano(async () => {
      const para = await aprobadores(perfil.id);
      if (!para.length) return;
      await avisarMarketing({
        para,
        asunto: `Para tu visto bueno: ${pz.titulo}`,
        intro: `${nombreDe(perfil)} terminó una publicación y espera tu **visto bueno**.`,
        titulo: pz.titulo,
        descripcion: pz.copy,
        filas: [
          ["Formato", op(FORMATOS, pz.formato).texto],
          ["Pilar", op(PILARES, pz.pilar).texto],
          ["Sale el", pz.fecha ? fechaTexto(pz.fecha) : "Sin fecha"],
        ],
        boton: { texto: "Revisar y aprobar", ruta: `/marketing/piezas/${id}` },
      });
    });
  }
  alDrive(id);
  refrescar();
  return { ok: `Ahora está: ${op(ESTADOS_PIEZA, estado).texto}.` };
}

/** Visto bueno del jefe: aprobar o pedir cambios (con nota). */
export async function revisarPieza(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil, jefe } = await obtenerMarketing();
  if (!jefe) return { error: "El visto bueno es del jefe de Marketing." };
  const decision = texto(fd, "decision");
  const nota = opcional(fd, "nota");
  if (decision !== "aprobado" && decision !== "cambios") return { error: "Elige aprobar o pedir cambios." };
  if (decision === "cambios" && !nota) return { error: "Escribe qué hay que cambiar." };
  const { data } = await supabase
    .from("mkt_piezas")
    .update({ estado: decision, nota_revision: decision === "cambios" ? nota : null })
    .eq("id", id)
    .select("titulo, responsable_id");
  if (!data?.length) return { error: "No se pudo guardar." };
  const pz = data[0];
  enSegundoPlano(async () => {
    const p = await persona(pz.responsable_id);
    if (!p?.activo || !p.email || p.id === perfil.id) return;
    await avisarMarketing({
      para: [{ email: p.email, nombre: nombreDe(p) }],
      asunto: decision === "aprobado" ? `Aprobada: ${pz.titulo}` : `Con cambios: ${pz.titulo}`,
      intro: decision === "aprobado" ? `${nombreDe(perfil)} **aprobó** tu publicación. Ya se puede programar.` : `${nombreDe(perfil)} pidió **cambios** en tu publicación.`,
      titulo: pz.titulo,
      descripcion: decision === "cambios" ? `Qué cambiar: ${nota}` : null,
      filas: [["Revisó", nombreDe(perfil)]],
      boton: { texto: "Ver la publicación", ruta: `/marketing/piezas/${id}` },
    });
  });
  alDrive(id);
  refrescar();
  return { ok: decision === "aprobado" ? "Aprobada. Ya se puede programar." : "Se devolvió con tus cambios." };
}

/** Programar o publicar (con hora y link). */
export async function publicarPieza(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerMarketing();
  const estado = texto(fd, "estado");
  const hora = opcional(fd, "hora");
  const link = opcional(fd, "link");
  if (estado !== "programado" && estado !== "publicado") return { error: "Elige programar o publicar." };
  if (hora && !HORA.test(hora)) return { error: "Revisa la hora." };
  if (link && !/^https?:\/\//i.test(link)) return { error: "El link debe empezar con https://" };
  const cambios: Record<string, string | null> = { estado };
  if (hora) cambios.hora = hora;
  if (link) cambios.link = link;
  const { data, error } = await supabase.from("mkt_piezas").update(cambios).eq("id", id).select("id");
  if (error || !data?.length) return { error: "No se pudo guardar. Primero necesita el visto bueno." };
  alDrive(id);
  refrescar();
  return { ok: estado === "publicado" ? "¡Publicada!" : "Programada." };
}

/** El responsable confirma que recibió la publicación (cuenta como su tarea recibida). */
export async function marcarPiezaRecibida(piezaId: string): Promise<Estado> {
  const { supabase, perfil } = await obtenerMarketing();
  const { data: t } = await supabase.from("tareas").select("id").eq("pieza_id", piezaId).maybeSingle();
  if (!t) return { error: "Esta publicación todavía no tiene responsable." };
  const r = await registrarRecibido(t.id, perfil.id, null);
  if (r === "error") return { error: "Solo el responsable la puede marcar como recibida." };
  refrescar();
  return { ok: r === "ya" ? "Ya la habías marcado como recibida." : "Listo: avisamos a quien te la asignó." };
}

// ---------- Archivos de referencia (carpeta de la publicación en Drive) ----------

const MAX_ARCHIVO = 5 * 1024 ** 3; // 5 GB
const MAX_POR_SERVIDOR = 4 * 1024 ** 2; // plan B: hasta 4 MB pasando por el portal

/** Solo el jefe de Marketing (o admin) y el responsable de la publicación suben archivos. */
async function puedeSubir(piezaId: string) {
  if (!ID.test(piezaId)) return null;
  const m = await obtenerMarketing();
  const { data } = await m.supabase.from("mkt_piezas").select("id, responsable_id").eq("id", piezaId).maybeSingle();
  if (!data || (!m.jefe && data.responsable_id !== m.perfil.id)) return null;
  return m;
}

/** Paso 1: abre la subida directa a Drive y devuelve el enlace para el navegador. */
export async function iniciarSubidaReferencia(
  piezaId: string,
  archivo: { nombre: string; tipo: string; tamano: number },
): Promise<{ url?: string; error?: string }> {
  const nombre = String(archivo.nombre ?? "").trim().slice(0, 200);
  const tamano = Number(archivo.tamano);
  if (!nombre) return { error: "El archivo no tiene nombre." };
  if (!Number.isFinite(tamano) || tamano <= 0) return { error: `“${nombre}” está vacío.` };
  if (tamano > MAX_ARCHIVO) return { error: `“${nombre}” pesa más de 5 GB.` };
  if (!(await puedeSubir(piezaId))) return { error: "Solo el jefe de Marketing o el responsable suben archivos a esta publicación." };
  const h = await headers();
  const origen = h.get("origin") ?? `https://${h.get("x-forwarded-host") ?? h.get("host")}`;
  try {
    return { url: await abrirSubida(piezaId, { nombre, tipo: String(archivo.tipo ?? ""), tamano }, origen) };
  } catch (e) {
    console.error("[drive] No se pudo abrir la subida:", e);
    return { error: e instanceof Error ? e.message : "No se pudo conectar con Google Drive." };
  }
}

/** Paso 2: el archivo ya está en Drive; se anota en la publicación y se actualiza el Word. */
export async function confirmarSubidaReferencia(piezaId: string, driveId: string): Promise<Estado> {
  const m = await puedeSubir(piezaId);
  if (!m) return { error: "Solo el jefe de Marketing o el responsable suben archivos a esta publicación." };
  if (!/^[\w-]{10,}$/.test(driveId)) return { error: "Google no devolvió el archivo." };
  try {
    const datos = await archivoSubido(piezaId, driveId);
    const { error } = await m.supabase.from("mkt_pieza_archivos").insert({ pieza_id: piezaId, ...datos, subido_por: m.perfil.id });
    if (error) {
      after(() => aLaPapelera(driveId).catch(() => {}));
      return { error: "No se pudo anotar el archivo en la publicación." };
    }
  } catch (e) {
    console.error("[drive] No se pudo confirmar la subida:", e);
    return { error: e instanceof Error ? e.message : "No se pudo leer el archivo en Drive." };
  }
  alDrive(piezaId);
  revalidatePath(`/marketing/piezas/${piezaId}`);
  return { ok: "Archivo subido." };
}

/** Plan B: archivos chicos (hasta 4 MB) pasan por el portal si el navegador no pudo subir directo. */
export async function subirReferenciaPorServidor(piezaId: string, fd: FormData): Promise<Estado> {
  const archivo = fd.get("archivo");
  if (!(archivo instanceof File) || !archivo.size) return { error: "Elige un archivo." };
  if (archivo.size > MAX_POR_SERVIDOR) return { error: `“${archivo.name}” no se pudo subir directo a Drive y pesa más de 4 MB.` };
  if (!(await puedeSubir(piezaId))) return { error: "Solo el jefe de Marketing o el responsable suben archivos a esta publicación." };
  try {
    const id = await subirPorServidor(piezaId, archivo);
    return await confirmarSubidaReferencia(piezaId, id);
  } catch (e) {
    console.error("[drive] No se pudo subir por el servidor:", e);
    return { error: e instanceof Error ? e.message : "No se pudo subir a Google Drive." };
  }
}

/** Quita un archivo de la publicación (en Drive queda en la papelera, se puede recuperar 30 días). */
export async function quitarReferencia(id: string): Promise<Estado> {
  const { supabase } = await obtenerMarketing();
  const { data } = await supabase.from("mkt_pieza_archivos").delete().eq("id", id).select("pieza_id, drive_id");
  if (!data?.length) return { error: "Solo el jefe de Marketing o quien lo subió lo puede quitar." };
  const { pieza_id, drive_id } = data[0];
  after(async () => {
    try {
      await aLaPapelera(drive_id);
      await actualizarDrivePieza(pieza_id);
    } catch (e) {
      console.error("[drive] No se pudo quitar el archivo de Drive:", e);
    }
  });
  revalidatePath(`/marketing/piezas/${pieza_id}`);
  return { ok: "Archivo quitado." };
}

export async function borrarPieza(id: string): Promise<Estado> {
  const { supabase } = await obtenerMarketing();
  const { data } = await supabase.from("mkt_piezas").delete().eq("id", id).select("id");
  if (!data?.length) return { error: "Solo el jefe de Marketing borra publicaciones." };
  refrescar();
  redirect("/marketing/produccion");
}

// ---------- Sesiones de grabación ----------

function leerReels(fd: FormData) {
  const titulos = fd.getAll("reel_titulo").map((v) => String(v).trim());
  const descripciones = fd.getAll("reel_descripcion").map((v) => String(v).trim());
  return titulos
    .map((titulo, i) => ({ titulo, descripcion: descripciones[i] || null }))
    .filter((r) => r.titulo.length >= 2)
    .map((r, i) => ({ ...r, titulo: r.titulo.slice(0, 160), orden: i + 1 }));
}

function leerGrabacion(fd: FormData) {
  const titulo = texto(fd, "titulo");
  const fecha = texto(fd, "fecha");
  const hora = opcional(fd, "hora");
  if (titulo.length < 2 || titulo.length > 120) return { error: "Escribe un nombre para la sesión." } as const;
  if (!FECHA.test(fecha)) return { error: "Elige la fecha de grabación." } as const;
  if (hora && !HORA.test(hora)) return { error: "Revisa la hora." } as const;
  return { datos: { titulo, fecha, hora, lugar: opcional(fd, "lugar"), notas: opcional(fd, "notas"), productor_id: idOpcional(fd, "productor_id") } } as const;
}

export async function crearGrabacion(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerMarketing();
  const r = leerGrabacion(fd);
  if ("error" in r) return { error: r.error };
  const reels = leerReels(fd);
  if (!reels.length) return { error: "Agrega al menos un reel con su título." };
  const { data, error } = await supabase.from("mkt_grabaciones").insert({ ...r.datos, creado_por: perfil.id }).select("id").single();
  if (error || !data) return { error: "No se pudo guardar. Solo el jefe de Marketing crea sesiones." };
  const { error: e2 } = await supabase.from("mkt_grabacion_videos").insert(reels.map((v) => ({ ...v, grabacion_id: data.id })));
  if (e2) return { error: "La sesión se creó, pero no se pudieron guardar los reels." };

  enSegundoPlano(async () => {
    const admin = crearClienteAdmin();
    const { data: conRol } = await admin
      .from("mkt_roles")
      .select("rol, perfil:perfiles!inner(id, email, nombre, activo)")
      .in("rol", ["produccion_audiovisual", "gestion_redes"])
      .eq("perfil.activo", true);
    const vistos = new Set<string>();
    const para = ((conRol ?? []) as unknown as { perfil: PersonaResumen }[])
      .map((x) => x.perfil)
      .filter((p) => p.email && p.id !== perfil.id && !vistos.has(p.id) && vistos.add(p.id))
      .map((p) => ({ email: p.email, nombre: nombreDe(p) }));
    if (!para.length) return;
    await avisarMarketing({
      para,
      asunto: `Nueva sesión de grabación: ${r.datos.titulo} (${fechaTexto(r.datos.fecha)})`,
      intro: `${nombreDe(perfil)} programó una **sesión de grabación** con ${reels.length} reel${reels.length === 1 ? "" : "s"}.`,
      titulo: r.datos.titulo,
      descripcion: reels.map((v) => `${v.orden}. ${v.titulo}${v.descripcion ? ` — ${v.descripcion}` : ""}`).join("\n"),
      filas: [
        ["Fecha", fechaTexto(r.datos.fecha) + (r.datos.hora ? ` · ${r.datos.hora.slice(0, 5)}` : "")],
        ["Lugar", r.datos.lugar ?? "Por definir"],
      ],
      boton: { texto: "Ver la sesión y escribir guiones", ruta: `/marketing/grabaciones/${data.id}` },
    });
  });
  refrescar();
  redirect(`/marketing/grabaciones/${data.id}`);
}

export async function editarGrabacion(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerMarketing();
  const r = leerGrabacion(fd);
  if ("error" in r) return { error: r.error };
  const { data } = await supabase.from("mkt_grabaciones").update(r.datos).eq("id", id).select("id");
  if (!data?.length) return { error: "No se pudo guardar." };
  refrescar();
  return { ok: "Cambios guardados." };
}

export async function borrarGrabacion(id: string): Promise<Estado> {
  const { supabase } = await obtenerMarketing();
  const { data } = await supabase.from("mkt_grabaciones").delete().eq("id", id).select("id");
  if (!data?.length) return { error: "Solo el jefe de Marketing borra sesiones." };
  refrescar();
  redirect("/marketing/grabaciones");
}

export async function agregarReel(grabacionId: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerMarketing();
  const titulo = texto(fd, "titulo");
  if (titulo.length < 2) return { error: "Escribe el título del reel." };
  const { count } = await supabase.from("mkt_grabacion_videos").select("id", { count: "exact", head: true }).eq("grabacion_id", grabacionId);
  const { error } = await supabase
    .from("mkt_grabacion_videos")
    .insert({ grabacion_id: grabacionId, titulo: titulo.slice(0, 160), descripcion: opcional(fd, "descripcion"), orden: (count ?? 0) + 1 });
  if (error) return { error: "No se pudo agregar." };
  refrescar();
  return { ok: "Reel agregado." };
}

export async function editarReel(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerMarketing();
  const titulo = texto(fd, "titulo");
  if (titulo.length < 2) return { error: "Escribe el título del reel." };
  const { data } = await supabase.from("mkt_grabacion_videos").update({ titulo: titulo.slice(0, 160), descripcion: opcional(fd, "descripcion") }).eq("id", id).select("id");
  if (!data?.length) return { error: "No se pudo guardar." };
  refrescar();
  return { ok: "Guardado." };
}

export async function borrarReel(id: string): Promise<Estado> {
  const { supabase } = await obtenerMarketing();
  const { data } = await supabase.from("mkt_grabacion_videos").delete().eq("id", id).select("id");
  if (!data?.length) return { error: "No se pudo borrar." };
  refrescar();
  return { ok: "Reel borrado." };
}

/** El productor guarda el guion; con "enviar" lo pasa a tu visto bueno. */
export async function guardarGuion(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerMarketing();
  const guion = texto(fd, "guion");
  const enviar = fd.get("enviar") === "1";
  if (enviar && !guion) return { error: "Escribe el guion antes de enviarlo." };
  const cambios: Record<string, string | null> = { guion: guion || null };
  if (enviar) cambios.estado_guion = "revision";
  const { data, error } = await supabase.from("mkt_grabacion_videos").update(cambios).eq("id", id).select("titulo, grabacion_id");
  if (error || !data?.length) return { error: error?.message.includes("revisión") ? "Este guion ya está en revisión o aprobado." : "No se pudo guardar el guion." };
  if (enviar) {
    const v = data[0];
    enSegundoPlano(async () => {
      const para = await aprobadores(perfil.id);
      if (!para.length) return;
      await avisarMarketing({
        para,
        asunto: `Guion para tu visto bueno: ${v.titulo}`,
        intro: `${nombreDe(perfil)} terminó un **guion** y espera tu visto bueno.`,
        titulo: v.titulo,
        descripcion: guion.length > 600 ? `${guion.slice(0, 600)}…` : guion,
        filas: [["Escribió", nombreDe(perfil)]],
        boton: { texto: "Revisar el guion", ruta: `/marketing/grabaciones/${v.grabacion_id}` },
      });
    });
  }
  refrescar();
  return { ok: enviar ? "Guion enviado para visto bueno." : "Guion guardado." };
}

export async function revisarGuion(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil, jefe } = await obtenerMarketing();
  if (!jefe) return { error: "El visto bueno es del jefe de Marketing." };
  const decision = texto(fd, "decision");
  const nota = opcional(fd, "nota");
  if (decision !== "aprobado" && decision !== "cambios") return { error: "Elige aprobar o pedir cambios." };
  if (decision === "cambios" && !nota) return { error: "Escribe qué hay que cambiar." };
  const { data } = await supabase
    .from("mkt_grabacion_videos")
    .update({ estado_guion: decision, nota_revision: decision === "cambios" ? nota : null })
    .eq("id", id)
    .select("titulo, grabacion:mkt_grabaciones(id, productor_id)");
  if (!data?.length) return { error: "No se pudo guardar." };
  const v = data[0] as unknown as { titulo: string; grabacion: { id: string; productor_id: string | null } };
  enSegundoPlano(async () => {
    const p = await persona(v.grabacion.productor_id);
    if (!p?.activo || !p.email || p.id === perfil.id) return;
    await avisarMarketing({
      para: [{ email: p.email, nombre: nombreDe(p) }],
      asunto: decision === "aprobado" ? `Guion aprobado: ${v.titulo}` : `Guion con cambios: ${v.titulo}`,
      intro: decision === "aprobado" ? `${nombreDe(perfil)} **aprobó** tu guion. ¡Listo para grabar!` : `${nombreDe(perfil)} pidió **cambios** en tu guion.`,
      titulo: v.titulo,
      descripcion: decision === "cambios" ? `Qué cambiar: ${nota}` : null,
      filas: [["Revisó", nombreDe(perfil)]],
      boton: { texto: "Ver la sesión", ruta: `/marketing/grabaciones/${v.grabacion.id}` },
    });
  });
  refrescar();
  return { ok: decision === "aprobado" ? "Guion aprobado." : "Se devolvió con tus cambios." };
}

export async function marcarReel(id: string, campo: "grabado" | "editado", valor: boolean): Promise<Estado> {
  const { supabase } = await obtenerMarketing();
  const { data } = await supabase.from("mkt_grabacion_videos").update({ [campo]: valor }).eq("id", id).select("id");
  if (!data?.length) return { error: "No se pudo guardar." };
  refrescar();
  return { ok: "Guardado." };
}

/** Del reel grabado nace su publicación (video corto) en el calendario. */
export async function publicacionDesdeReel(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerMarketing();
  const pilar = texto(fd, "pilar");
  const fecha = opcional(fd, "fecha");
  if (!esDe(PILARES, pilar)) return { error: "Elige el pilar." };
  if (fecha && !FECHA.test(fecha)) return { error: "Revisa la fecha." };
  const { data: v } = await supabase.from("mkt_grabacion_videos").select("titulo, descripcion, guion").eq("id", id).maybeSingle();
  if (!v) return { error: "No se encontró el reel." };
  const responsable = idOpcional(fd, "responsable_id");
  const { data, error } = await supabase
    .from("mkt_piezas")
    .insert({
      titulo: v.titulo,
      formato: "video_corto",
      pilar,
      redes: ["instagram", "tiktok", "facebook"],
      fecha,
      estado: responsable ? "produccion" : "idea",
      responsable_id: responsable,
      copy: v.descripcion,
      video_id: id,
      creado_por: perfil.id,
    })
    .select("id")
    .single();
  if (error || !data) return { error: "No se pudo crear la publicación." };
  avisarAsignada(data.id, responsable, nombreDe(perfil), perfil.id);
  refrescar();
  redirect(`/marketing/piezas/${data.id}`);
}

// ---------- Campañas ----------

function leerCampana(fd: FormData) {
  const nombre = texto(fd, "nombre");
  const pilar = texto(fd, "pilar");
  const promociona = opcional(fd, "promociona");
  const inicio = opcional(fd, "fecha_inicio");
  const fin = opcional(fd, "fecha_fin");
  if (nombre.length < 2 || nombre.length > 120) return { error: "Escribe el nombre de la campaña." } as const;
  if (!esDe(PILARES, pilar)) return { error: "Elige el pilar." } as const;
  if (promociona && !esDe(PROMOCIONA, promociona)) return { error: "Elige qué se promociona." } as const;
  if ((inicio && !FECHA.test(inicio)) || (fin && !FECHA.test(fin))) return { error: "Revisa las fechas." } as const;
  if (inicio && fin && fin < inicio) return { error: "La fecha de fin no puede ser antes del inicio." } as const;
  return {
    datos: {
      nombre,
      pilar,
      promociona,
      aliado: promociona === "institucional" ? opcional(fd, "aliado") : null,
      evento_id: idOpcional(fd, "evento_id"),
      descripcion: opcional(fd, "descripcion"),
      fecha_inicio: inicio,
      fecha_fin: fin,
    },
  } as const;
}

export async function crearCampana(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil, marketing } = await obtenerMarketing();
  const r = leerCampana(fd);
  if ("error" in r) return { error: r.error };
  const { error } = await supabase.from("iniciativas").insert({ ...r.datos, tipo: "campana", area_id: marketing.id, creado_por: perfil.id });
  if (error) return { error: "No se pudo guardar. Solo el jefe de Marketing crea campañas." };
  refrescar();
  return { ok: `Campaña “${r.datos.nombre}” creada.` };
}

export async function editarCampana(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerMarketing();
  const r = leerCampana(fd);
  if ("error" in r) return { error: r.error };
  const estado = texto(fd, "estado") === "terminada" ? "terminada" : "activa";
  const { data } = await supabase.from("iniciativas").update({ ...r.datos, estado }).eq("id", id).select("id");
  if (!data?.length) return { error: "No se pudo guardar." };
  refrescar();
  return { ok: "Cambios guardados." };
}

export async function borrarCampana(id: string): Promise<Estado> {
  const { supabase } = await obtenerMarketing();
  const { data } = await supabase.from("iniciativas").delete().eq("id", id).select("id");
  if (!data?.length) return { error: "Solo el jefe de Marketing borra campañas." };
  refrescar();
  return { ok: "Campaña borrada. Sus publicaciones se conservan." };
}

// ---------- Roles del equipo ----------

export async function guardarRoles(perfilId: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, jefe } = await obtenerMarketing();
  if (!jefe) return { error: "Solo el jefe de Marketing asigna roles." };
  const roles = fd.getAll("rol").map(String).filter((r) => esDe(ROLES_MKT, r));
  const { error: e1 } = await supabase.from("mkt_roles").delete().eq("perfil_id", perfilId);
  if (e1) return { error: "No se pudo guardar." };
  if (roles.length) {
    const { error } = await supabase.from("mkt_roles").insert(roles.map((rol) => ({ perfil_id: perfilId, rol })));
    if (error) return { error: "No se pudo guardar." };
  }
  refrescar();
  return { ok: "Roles guardados." };
}
