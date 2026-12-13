"use server";

import { revalidatePath } from "next/cache";
import { TIPOS_INICIATIVA } from "../contexto-tarea";
import { obtenerSesion } from "../sesion";
import type { Estado } from "../tipos";

/*
 * Campañas (Marketing), talleres y cursos (Academy). Los permisos los aplica la base:
 * todo el área las ve; las crea, edita y borra el jefe del área o el admin.
 */

const texto = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function leer(fd: FormData) {
  const tipo = texto(fd, "tipo");
  const nombre = texto(fd, "nombre");
  const inicio = texto(fd, "fecha_inicio");
  const fin = texto(fd, "fecha_fin");
  if (!TIPOS_INICIATIVA.some((t) => t.valor === tipo)) return { error: "Elige el tipo." } as const;
  if (nombre.length < 2 || nombre.length > 120) return { error: "Escribe un nombre (de 2 a 120 letras)." } as const;
  if ((inicio && !FECHA.test(inicio)) || (fin && !FECHA.test(fin))) return { error: "Revisa las fechas." } as const;
  if (inicio && fin && fin < inicio) return { error: "La fecha de fin no puede ser antes del inicio." } as const;
  return {
    datos: {
      tipo,
      nombre,
      descripcion: texto(fd, "descripcion") || null,
      fecha_inicio: inicio || null,
      fecha_fin: fin || null,
    },
  } as const;
}

export async function crearIniciativa(areaId: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  const r = leer(fd);
  if ("error" in r) return { error: r.error };
  const { error } = await supabase.from("iniciativas").insert({ ...r.datos, area_id: areaId, creado_por: perfil.id });
  if (error) return { error: "No se pudo guardar. Solo el jefe del área puede crearlas." };
  revalidatePath(`/area/${areaId}`);
  revalidatePath("/academy/tareas");
  return { ok: `Listo: “${r.datos.nombre}” creada.` };
}

export async function editarIniciativa(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerSesion();
  const r = leer(fd);
  if ("error" in r) return { error: r.error };
  const estado = texto(fd, "estado") === "terminada" ? "terminada" : "activa";
  const { data } = await supabase.from("iniciativas").update({ ...r.datos, estado }).eq("id", id).select("area_id");
  if (!data?.length) return { error: "No se pudo guardar. Solo el jefe del área puede editarlas." };
  revalidatePath(`/area/${data[0].area_id}`);
  revalidatePath("/academy/tareas");
  return { ok: "Cambios guardados." };
}

export async function borrarIniciativa(id: string): Promise<Estado> {
  const { supabase } = await obtenerSesion();
  const { data } = await supabase.from("iniciativas").delete().eq("id", id).select("area_id");
  if (!data?.length) return { error: "Solo el jefe del área puede borrarlas." };
  revalidatePath(`/area/${data[0].area_id}`);
  revalidatePath("/academy/tareas");
  return { ok: "Borrada. Sus tareas se conservan." };
}
