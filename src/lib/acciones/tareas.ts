"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obtenerSesion } from "../sesion";
import { ESTADOS, PRIORIDADES, puedeGestionar } from "../formato";
import type { Estado, EstadoTarea, Prioridad } from "../tipos";

const texto = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opcional = (fd: FormData, k: string) => texto(fd, k) || null;

function leerTarea(fd: FormData) {
  const datos = {
    titulo: texto(fd, "titulo"),
    descripcion: opcional(fd, "descripcion"),
    area_id: texto(fd, "area_id"),
    responsable_id: opcional(fd, "responsable_id"),
    fecha_inicio: opcional(fd, "fecha_inicio"),
    fecha_entrega: opcional(fd, "fecha_entrega"),
    prioridad: (texto(fd, "prioridad") || "media") as Prioridad,
  };
  if (datos.titulo.length < 2) return { error: "Ponle un nombre a la tarea." } as const;
  if (!datos.area_id) return { error: "Elige el área." } as const;
  if (!PRIORIDADES.some((p) => p.valor === datos.prioridad)) return { error: "Prioridad no válida." } as const;
  if (datos.fecha_inicio && datos.fecha_entrega && datos.fecha_entrega < datos.fecha_inicio) {
    return { error: "La fecha de entrega no puede ser antes del inicio." } as const;
  }
  return { datos } as const;
}

export async function crearTarea(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  const r = leerTarea(fd);
  if ("error" in r) return { error: r.error };
  if (!puedeGestionar(perfil, r.datos)) return { error: "Solo puedes crear tareas de tu área." };

  const { data, error } = await supabase
    .from("tareas")
    .insert({ ...r.datos, creado_por: perfil.id })
    .select("id")
    .single();
  if (error || !data) return { error: "No se pudo crear la tarea. Revisa los datos." };

  revalidatePath("/", "layout");
  redirect(`/tareas/${data.id}`);
}

export async function editarTarea(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerSesion();
  const r = leerTarea(fd);
  if ("error" in r) return { error: r.error };

  const { error } = await supabase.from("tareas").update(r.datos).eq("id", id);
  if (error) return { error: "No se pudo guardar. Puede que no tengas permiso para mover la tarea a esa área." };

  revalidatePath("/", "layout");
  return { ok: "Cambios guardados." };
}

export async function actualizarAvance(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerSesion();
  const estado = texto(fd, "estado") as EstadoTarea;
  let avance = Math.round(Number(texto(fd, "avance")));
  if (!ESTADOS.some((e) => e.valor === estado)) return { error: "Estado no válido." };
  if (!Number.isFinite(avance)) avance = 0;
  avance = Math.min(100, Math.max(0, avance));
  if (estado === "completada") avance = 100;

  const { data, error } = await supabase.from("tareas").update({ estado, avance }).eq("id", id).select("id");
  if (error || !data?.length) return { error: "No se pudo actualizar el avance." };

  revalidatePath("/", "layout");
  return { ok: "Avance actualizado." };
}

export async function borrarTarea(id: string): Promise<Estado> {
  const { supabase } = await obtenerSesion();
  const { data, error } = await supabase.from("tareas").delete().eq("id", id).select("id");
  if (error || !data?.length) return { error: "No tienes permiso para borrar esta tarea." };
  revalidatePath("/", "layout");
  redirect("/tareas");
}

export async function agregarNota(tareaId: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  const nota = texto(fd, "texto");
  if (!nota) return { error: "Escribe la nota." };
  if (nota.length > 4000) return { error: "La nota es demasiado larga." };

  const { error } = await supabase.from("notas").insert({ tarea_id: tareaId, autor_id: perfil.id, texto: nota });
  if (error) return { error: "No se pudo guardar la nota." };

  revalidatePath(`/tareas/${tareaId}`);
  return { ok: "Nota agregada." };
}

export async function borrarNota(notaId: string, tareaId: string): Promise<Estado> {
  const { supabase } = await obtenerSesion();
  await supabase.from("notas").delete().eq("id", notaId);
  revalidatePath(`/tareas/${tareaId}`);
  return {};
}
