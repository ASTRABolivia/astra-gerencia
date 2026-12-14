"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { obtenerAcademy } from "../academy";
import { CURSOS, ESTADOS_INSCRIPCION, NIVELES, textoDias, type EstadoInscripcion, type Inscripcion } from "../academy-opciones";
import { avisarFamiliaConfirmada, avisarInscripcion, avisarMentorAsignado } from "../avisos-academy";
import { respaldarAcademy } from "../google";
import type { Estado } from "../tipos";

const texto = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);
const numero = (fd: FormData, k: string) => {
  const v = texto(fd, k, 10);
  return v === "" ? null : Number.isFinite(Number(v)) ? Math.round(Number(v)) : NaN;
};

/** Después de cada cambio: se refresca la vista y se copia a la hoja de Google (si está conectada). */
function listo() {
  revalidatePath("/academy", "layout");
  after(() => respaldarAcademy().then(() => undefined));
}

function datosGrupo(fd: FormData) {
  const taller = texto(fd, "tipo", 10) === "taller";
  const nivel = taller ? null : texto(fd, "nivel", 20) || null;
  const d = {
    tipo: taller ? "taller" : "modular",
    cursos: taller ? CURSOS.filter((c) => fd.getAll("cursos").map(String).includes(c)) : [],
    para_todos: taller && fd.get("para_todos") === "on",
    programa: texto(fd, "programa", 120) || "ASTRA Academy",
    colegio: texto(fd, "colegio", 120),
    nivel,
    nombre: texto(fd, "nombre", 60),
    iniciativa_id: texto(fd, "iniciativa_id", 40) || null,
    sede: texto(fd, "sede", 80),
    dias: textoDias(fd.getAll("dias").map(String)),
    horario: texto(fd, "horario", 60),
    edad_min: numero(fd, "edad_min"),
    edad_max: numero(fd, "edad_max"),
    cupo: numero(fd, "cupo"),
    inicio: texto(fd, "inicio", 10) || null,
    fin: texto(fd, "fin", 10) || null,
    abierto: fd.get("abierto") === "on",
  };
  // Mentores: el primero es el principal (mentor_id); los demás van a ac_grupo_mentores.
  const mentores = [...new Set(fd.getAll("mentor_ids").map((m) => String(m).trim()).filter((m) => /^[0-9a-f-]{36}$/i.test(m)))].slice(0, 5);
  if (d.colegio.length < 2) return { error: taller ? "Escribe el colegio o lugar del taller." : "Escribe el colegio del grupo." } as const;
  if (taller && !d.cursos.length) return { error: "Elige los cursos que acepta el taller (uno o varios)." } as const;
  if (!taller && (!nivel || !NIVELES.some((n) => n.clave === nivel))) return { error: "Elige los cursos del grupo (ej.: 3° y 4° de primaria)." } as const;
  if (!d.dias) return { error: "Elige al menos un día de clase." } as const;
  if ([d.edad_min, d.edad_max, d.cupo].some((n) => Number.isNaN(n))) return { error: "Revisa las edades y el cupo: deben ser números." } as const;
  if (taller && (d.edad_min == null || d.edad_max == null)) return { error: "Escribe las edades del taller (desde y hasta)." } as const;
  if (d.edad_min != null && d.edad_max != null && d.edad_min > d.edad_max) return { error: "La edad mínima no puede ser mayor que la máxima." } as const;
  if (taller && d.nombre.length < 2) return { error: "Escribe el nombre del taller (ej.: Misión OAS al cosmos)." } as const;
  if (d.inicio && d.fin && d.fin < d.inicio) return { error: "La fecha de fin no puede ser antes del inicio." } as const;
  return { d: { ...d, mentor_id: mentores[0] ?? null }, mentores } as const;
}

type Supabase = Awaited<ReturnType<typeof obtenerAcademy>>["supabase"];

/** Deja en ac_grupo_mentores a los mentores que no son el principal. Devuelve los que se sumaron. */
async function guardarMentores(supabase: Supabase, grupoId: string, mentores: string[]) {
  const otros = mentores.slice(1);
  const { data: antes } = await supabase.from("ac_grupo_mentores").select("perfil_id").eq("grupo_id", grupoId);
  const habia = (antes ?? []).map((x) => x.perfil_id as string);
  const quitar = habia.filter((p) => !otros.includes(p));
  const poner = otros.filter((p) => !habia.includes(p));
  if (quitar.length) await supabase.from("ac_grupo_mentores").delete().eq("grupo_id", grupoId).in("perfil_id", quitar);
  if (poner.length) {
    const { error } = await supabase.from("ac_grupo_mentores").insert(poner.map((perfil_id) => ({ grupo_id: grupoId, perfil_id })));
    if (error) return { error: "El grupo se guardó, pero no se pudieron sumar los demás mentores." };
  }
  return { nuevos: poner };
}

export async function crearGrupo(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, jefe, perfil } = await obtenerAcademy();
  if (!jefe) return { error: "Solo el jefe de Academy crea grupos." };
  const r = datosGrupo(fd);
  if ("error" in r) return { error: r.error };
  const { data: nuevo, error } = await supabase.from("ac_grupos").insert({ ...r.d, creado_por: perfil.id }).select("id").single();
  if (error || !nuevo) return { error: "No se pudo crear el grupo." };
  const m = await guardarMentores(supabase, nuevo.id, r.mentores);
  // Quienes esperaban un grupo así se ubican solos.
  const { data: n } = await supabase.rpc("ac_ubicar_pendientes");
  // Cada mentor recibe por correo los datos del grupo (con los estudiantes que se acaban de ubicar).
  if (r.mentores.length) after(() => avisarMentorAsignado(nuevo.id, r.mentores, perfil.id));
  listo();
  // Al duplicar un grupo, se va directo al grupo nuevo.
  if (fd.get("ir_al_grupo") === "1") redirect(`/academy/grupos/${nuevo.id}`);
  if (m.error) return { error: m.error };
  const que = r.d.tipo === "taller" ? "Taller creado" : "Grupo creado";
  return { ok: n ? `${que}. Se ubicaron ${n} inscripciones que estaban en espera.` : `${que}.` };
}

export async function editarGrupo(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, jefe, perfil } = await obtenerAcademy();
  if (!jefe) return { error: "Solo el jefe de Academy cambia grupos." };
  const r = datosGrupo(fd);
  if ("error" in r) return { error: r.error };
  const { data: antes } = await supabase.from("ac_grupos").select("mentor_id").eq("id", id).maybeSingle();
  const { data: guardado, error } = await supabase.from("ac_grupos").update(r.d).eq("id", id).select("id");
  if (error || !guardado?.length) return { error: "No se pudo guardar el grupo." };
  const m = await guardarMentores(supabase, id, r.mentores);
  // Mentores nuevos (el principal o los demás): les llega un correo con los datos del grupo.
  const nuevos = [...(r.d.mentor_id && r.d.mentor_id !== antes?.mentor_id ? [r.d.mentor_id] : []), ...(m.nuevos ?? [])];
  if (nuevos.length) after(() => avisarMentorAsignado(id, nuevos, perfil.id));
  listo();
  if (m.error) return { error: m.error };
  return { ok: "Grupo guardado." };
}

export async function borrarGrupo(id: string): Promise<Estado> {
  const { supabase, jefe } = await obtenerAcademy();
  if (!jefe) return { error: "Solo el jefe de Academy borra grupos." };
  // Sus inscritos quedan sin grupo (en espera) para ubicarlos en otro.
  await supabase.from("ac_inscripciones").update({ grupo_id: null }).eq("grupo_id", id);
  const { error } = await supabase.from("ac_grupos").delete().eq("id", id);
  if (error) return { error: "No se pudo borrar el grupo." };
  listo();
  return { ok: "Grupo borrado. Sus inscritos quedaron en espera." };
}

export async function moverInscripcion(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, jefe, perfil } = await obtenerAcademy();
  if (!jefe) return { error: "Solo el jefe de Academy cambia de grupo." };
  const grupo = texto(fd, "grupo_id", 40) || null;
  const { data: antes } = await supabase.from("ac_inscripciones").select("grupo_id").eq("id", id).maybeSingle();
  // Si pasa a un grupo del otro tipo (de curso modular a taller o al revés), lo que pidió cambia con él.
  const { data: destino } = grupo ? await supabase.from("ac_grupos").select("tipo").eq("id", grupo).maybeSingle() : { data: null };
  const cambios = destino ? { grupo_id: grupo, oferta: destino.tipo as string } : { grupo_id: grupo };
  const { data: ahora, error } = await supabase.from("ac_inscripciones").update(cambios).eq("id", id).select("*").single();
  if (error || !ahora) return { error: "No se pudo cambiar el grupo." };
  // El mentor del grupo nuevo se entera de que tiene un estudiante más.
  if (grupo && grupo !== antes?.grupo_id) after(() => avisarInscripcion(ahora as Inscripcion, [], true, perfil.id));
  listo();
  return { ok: grupo ? "Grupo cambiado." : "Quedó sin grupo (en espera)." };
}

export async function cambiarEstadoInscripcion(id: string, estado: EstadoInscripcion): Promise<Estado> {
  const { supabase, jefe } = await obtenerAcademy();
  if (!jefe) return { error: "Solo el jefe de Academy confirma o da de baja." };
  if (!ESTADOS_INSCRIPCION.some((e) => e.clave === estado)) return { error: "Estado no válido." };
  const { data: antes } = await supabase.from("ac_inscripciones").select("estado, tut_correo").eq("id", id).maybeSingle();
  const { error } = await supabase.from("ac_inscripciones").update({ estado }).eq("id", id);
  if (error) return { error: "No se pudo cambiar el estado." };
  listo();
  // Confirmado: a la familia le llega un correo con sus datos y los de la clase.
  if (estado === "confirmada" && antes?.estado !== "confirmada") {
    after(() => avisarFamiliaConfirmada(id));
    return { ok: antes?.tut_correo ? "Confirmado. Le enviamos un correo a la familia con los datos de la clase." : "Confirmado (no tiene correo registrado)." };
  }
  return { ok: "Listo." };
}

export async function guardarNotas(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const { data, error } = await supabase.from("ac_inscripciones").update({ notas: texto(fd, "notas", 1000) }).eq("id", id).select("id");
  if (error || !data?.length) return { error: "No se pudo guardar la nota." };
  listo();
  return { ok: "Nota guardada." };
}

export async function ubicarPendientes(): Promise<Estado> {
  const { supabase, jefe } = await obtenerAcademy();
  if (!jefe) return { error: "Solo el jefe de Academy ubica inscripciones." };
  const { data, error } = await supabase.rpc("ac_ubicar_pendientes");
  if (error) return { error: "No se pudo ubicar a nadie." };
  listo();
  return { ok: data ? `Se ubicaron ${data} inscripciones en un grupo.` : "No hay grupo con cupo para quienes esperan." };
}

// ---------- Perfil del estudiante: notas de los mentores ----------

function datosNota(fd: FormData) {
  const titulo = texto(fd, "titulo", 120);
  const fechaNota = texto(fd, "fecha", 10);
  const crudo = texto(fd, "calificacion", 6).replace(",", ".");
  const calificacion = crudo === "" ? null : Number(crudo);
  if (!titulo) return { error: "Escribe qué se evaluó (ej.: Lanzamiento del cohete de agua)." } as const;
  if (calificacion != null && (!Number.isFinite(calificacion) || calificacion < 0 || calificacion > 100)) return { error: "La nota va de 0 a 100." } as const;
  if (fechaNota && !/^\d{4}-\d{2}-\d{2}$/.test(fechaNota)) return { error: "Revisa la fecha." } as const;
  return { d: { titulo, calificacion, comentario: texto(fd, "comentario", 2000), ...(fechaNota ? { fecha: fechaNota } : {}) } } as const;
}

/** El mentor del grupo (o alguien del área Academy) anota una nota en el perfil del estudiante. */
export async function crearNota(inscripcionId: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const r = datosNota(fd);
  if ("error" in r) return { error: r.error };
  const { error } = await supabase.from("ac_notas").insert({ inscripcion_id: inscripcionId, ...r.d });
  if (error) return { error: "No se pudo guardar la nota. Solo el mentor del grupo o el área Academy pueden anotar." };
  revalidatePath(`/academy/estudiantes/${inscripcionId}`);
  revalidatePath("/academy/grupos", "layout");
  return { ok: "Nota guardada." };
}

export async function editarNota(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const r = datosNota(fd);
  if ("error" in r) return { error: r.error };
  const { data, error } = await supabase.from("ac_notas").update(r.d).eq("id", id).select("inscripcion_id");
  if (error || !data?.length) return { error: "No se pudo cambiar. Solo quien la escribió o el jefe de Academy la cambian." };
  revalidatePath(`/academy/estudiantes/${data[0].inscripcion_id}`);
  return { ok: "Nota actualizada." };
}

export async function borrarNota(id: string): Promise<Estado> {
  const { supabase } = await obtenerAcademy();
  const { data, error } = await supabase.from("ac_notas").delete().eq("id", id).select("inscripcion_id");
  if (error || !data?.length) return { error: "No se pudo borrar. Solo quien la escribió o el jefe de Academy la borran." };
  revalidatePath(`/academy/estudiantes/${data[0].inscripcion_id}`);
  return { ok: "Nota borrada." };
}

/** El jefe de Academy corrige los datos del estudiante o de su familia. */
export async function editarEstudiante(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, jefe } = await obtenerAcademy();
  if (!jefe) return { error: "Solo el jefe de Academy corrige los datos." };
  const d = {
    est_nombres: texto(fd, "est_nombres", 80),
    est_apellidos: texto(fd, "est_apellidos", 80),
    est_fecha_nacimiento: texto(fd, "est_fecha_nacimiento", 10) || null,
    est_colegio: texto(fd, "est_colegio", 120),
    est_curso: texto(fd, "est_curso", 60),
    est_ciudad: texto(fd, "est_ciudad", 80),
    tut_nombre: texto(fd, "tut_nombre", 120),
    tut_parentesco: texto(fd, "tut_parentesco", 30),
    tut_celular: texto(fd, "tut_celular", 30),
    tut_correo: texto(fd, "tut_correo").toLowerCase(),
    salud: texto(fd, "salud", 500),
    autoriza_fotos: fd.get("autoriza_fotos") === "on",
  };
  if (!d.est_nombres || !d.est_apellidos) return { error: "Escribe nombres y apellidos." };
  if (d.tut_celular.replace(/\D/g, "").length < 7) return { error: "Revisa el celular." };
  const { error } = await supabase.from("ac_inscripciones").update(d).eq("id", id);
  if (error) return { error: "No se pudo guardar." };
  listo();
  revalidatePath(`/academy/estudiantes/${id}`);
  return { ok: "Datos guardados." };
}

// ---------- Foto del estudiante ----------

/** Guarda la foto que el navegador ya subió al bucket academy-fotos (y borra la anterior). */
export async function guardarFoto(id: string, ruta: string): Promise<Estado> {
  const { supabase, jefe } = await obtenerAcademy();
  if (!jefe) return { error: "Solo el jefe de Academy cambia la foto." };
  if (!ruta.startsWith(`${id}/`)) return { error: "Foto no válida." };
  const { data: antes } = await supabase.from("ac_inscripciones").select("foto_path").eq("id", id).maybeSingle();
  const { error } = await supabase.from("ac_inscripciones").update({ foto_path: ruta }).eq("id", id);
  if (error) return { error: "No se pudo guardar la foto." };
  if (antes?.foto_path && antes.foto_path !== ruta) await supabase.storage.from("academy-fotos").remove([antes.foto_path]);
  revalidatePath("/academy", "layout");
  return { ok: "Foto guardada." };
}

export async function quitarFoto(id: string): Promise<Estado> {
  const { supabase, jefe } = await obtenerAcademy();
  if (!jefe) return { error: "Solo el jefe de Academy cambia la foto." };
  const { data: antes } = await supabase.from("ac_inscripciones").select("foto_path").eq("id", id).maybeSingle();
  const { error } = await supabase.from("ac_inscripciones").update({ foto_path: null }).eq("id", id);
  if (error) return { error: "No se pudo quitar la foto." };
  if (antes?.foto_path) await supabase.storage.from("academy-fotos").remove([antes.foto_path]);
  revalidatePath("/academy", "layout");
  return { ok: "Foto quitada." };
}
