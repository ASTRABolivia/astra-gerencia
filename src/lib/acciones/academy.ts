"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { obtenerAcademy } from "../academy";
import { ESTADOS_INSCRIPCION, NIVELES, type EstadoInscripcion } from "../academy-opciones";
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
  const nivel = texto(fd, "nivel", 20) || null;
  const d = {
    programa: texto(fd, "programa", 120) || "ASTRA Academy",
    colegio: texto(fd, "colegio", 120),
    nivel,
    nombre: texto(fd, "nombre", 60),
    iniciativa_id: texto(fd, "iniciativa_id", 40) || null,
    sede: texto(fd, "sede", 80),
    dias: texto(fd, "dias", 60),
    horario: texto(fd, "horario", 60),
    edad_min: numero(fd, "edad_min"),
    edad_max: numero(fd, "edad_max"),
    cupo: numero(fd, "cupo"),
    inicio: texto(fd, "inicio", 10) || null,
    mentor_id: texto(fd, "mentor_id", 40) || null,
    abierto: fd.get("abierto") === "on",
  };
  if (d.colegio.length < 2) return { error: "Escribe el colegio del grupo." } as const;
  if (!nivel || !NIVELES.some((n) => n.clave === nivel)) return { error: "Elige los cursos del grupo (ej.: 3° y 4° de primaria)." } as const;
  if ([d.edad_min, d.edad_max, d.cupo].some((n) => Number.isNaN(n))) return { error: "Revisa las edades y el cupo: deben ser números." } as const;
  if (d.edad_min != null && d.edad_max != null && d.edad_min > d.edad_max) return { error: "La edad mínima no puede ser mayor que la máxima." } as const;
  return { d } as const;
}

export async function crearGrupo(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, jefe } = await obtenerAcademy();
  if (!jefe) return { error: "Solo el jefe de Academy crea grupos." };
  const r = datosGrupo(fd);
  if ("error" in r) return { error: r.error };
  const { error } = await supabase.from("ac_grupos").insert(r.d);
  if (error) return { error: "No se pudo crear el grupo." };
  // Quienes esperaban un grupo de ese programa se ubican solos.
  const { data: n } = await supabase.rpc("ac_ubicar_pendientes");
  listo();
  return { ok: n ? `Grupo creado. Se ubicaron ${n} inscripciones que estaban en espera.` : "Grupo creado." };
}

export async function editarGrupo(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, jefe } = await obtenerAcademy();
  if (!jefe) return { error: "Solo el jefe de Academy cambia grupos." };
  const r = datosGrupo(fd);
  if ("error" in r) return { error: r.error };
  const { error } = await supabase.from("ac_grupos").update(r.d).eq("id", id);
  if (error) return { error: "No se pudo guardar el grupo." };
  listo();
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
  const { supabase, jefe } = await obtenerAcademy();
  if (!jefe) return { error: "Solo el jefe de Academy cambia de grupo." };
  const grupo = texto(fd, "grupo_id", 40) || null;
  const { error } = await supabase.from("ac_inscripciones").update({ grupo_id: grupo }).eq("id", id);
  if (error) return { error: "No se pudo cambiar el grupo." };
  listo();
  return { ok: grupo ? "Grupo cambiado." : "Quedó sin grupo (en espera)." };
}

export async function cambiarEstadoInscripcion(id: string, estado: EstadoInscripcion): Promise<Estado> {
  const { supabase, jefe } = await obtenerAcademy();
  if (!jefe) return { error: "Solo el jefe de Academy confirma o da de baja." };
  if (!ESTADOS_INSCRIPCION.some((e) => e.clave === estado)) return { error: "Estado no válido." };
  const { error } = await supabase.from("ac_inscripciones").update({ estado }).eq("id", id);
  if (error) return { error: "No se pudo cambiar el estado." };
  listo();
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
