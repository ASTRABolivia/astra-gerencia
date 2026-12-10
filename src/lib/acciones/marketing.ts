"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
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
  REDES,
  ROLES_MKT,
  esDe,
  op,
  type EstadoPieza,
} from "../marketing-opciones";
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
  if (titulo.length < 2 || titulo.length > 160) return { error: "Escribe el título de la publicación." } as const;
  if (!esDe(FORMATOS, formato)) return { error: "Elige el formato." } as const;
  if (!esDe(PILARES, pilar)) return { error: "Elige el pilar de contenido." } as const;
  if (promociona && !esDe(PROMOCIONA, promociona)) return { error: "Elige qué se promociona." } as const;
  if (momento && !esDe(MOMENTOS, momento)) return { error: "Revisa el momento del evento." } as const;
  if (fecha && !FECHA.test(fecha)) return { error: "Revisa la fecha." } as const;
  if (hora && !HORA.test(hora)) return { error: "Revisa la hora." } as const;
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
      responsable_id: idOpcional(fd, "responsable_id"),
      copy: opcional(fd, "copy"),
    },
  } as const;
}

function avisarAsignada(piezaId: string, responsableId: string | null, quien: string, yo: string) {
  if (!responsableId || responsableId === yo) return;
  enSegundoPlano(async () => {
    const [p, { data: pz }] = await Promise.all([
      persona(responsableId),
      crearClienteAdmin().from("mkt_piezas").select("titulo, formato, pilar, fecha, copy").eq("id", piezaId).single(),
    ]);
    if (!p?.activo || !p.email || !pz) return;
    await avisarMarketing({
      para: [{ email: p.email, nombre: nombreDe(p) }],
      asunto: `Nueva publicación para ti: ${pz.titulo}`,
      intro: `${quien} te asignó una **publicación de Marketing**.`,
      titulo: pz.titulo,
      descripcion: pz.copy,
      filas: [
        ["Formato", op(FORMATOS, pz.formato).texto],
        ["Pilar", op(PILARES, pz.pilar).texto],
        ["Sale el", pz.fecha ? fechaTexto(pz.fecha) : "Sin fecha"],
      ],
      boton: { texto: "Ver la publicación", ruta: `/marketing/piezas/${piezaId}` },
    });
  });
}

export async function crearPieza(_: Estado, fd: FormData): Promise<Estado> {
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
  redirect(`/marketing/piezas/${data.id}`);
}

export async function editarPieza(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerMarketing();
  const r = leerPieza(fd);
  if ("error" in r) return { error: r.error };
  const { data: antes } = await supabase.from("mkt_piezas").select("responsable_id").eq("id", id).maybeSingle();
  const { data } = await supabase.from("mkt_piezas").update(r.datos).eq("id", id).select("id");
  if (!data?.length) return { error: "No se pudo guardar. Solo el jefe de Marketing edita los datos." };
  if (antes && antes.responsable_id !== r.datos.responsable_id) avisarAsignada(id, r.datos.responsable_id, nombreDe(perfil), perfil.id);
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
  refrescar();
  return { ok: estado === "publicado" ? "¡Publicada!" : "Programada." };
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
