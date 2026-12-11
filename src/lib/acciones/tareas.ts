"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { obtenerSesion } from "../sesion";
import { avisarTareaAsignada } from "../correo";
import { registrarRecibido } from "../recibido";
import { rutaRecibido } from "../enlace-recibido";
import { crearClienteAdmin } from "../supabase/server";
import { ESTADOS, PRIORIDADES, nombreDe, puedeGestionar } from "../formato";
import { FASES } from "../contexto-tarea";
import { reemplazarParticipantes } from "../guardar-participantes";
import { etiquetaGrado, leerParticipantes } from "../participantes";
import type { Estado, EstadoTarea, Perfil, Prioridad } from "../tipos";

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
    proyecto_id: opcional(fd, "proyecto_id"),
    fase: opcional(fd, "fase"),
    iniciativa_id: opcional(fd, "iniciativa_id"),
  };
  if (!datos.proyecto_id) datos.fase = null;
  if (datos.fase && !FASES.some((f) => f.valor === datos.fase)) return { error: "Etapa no válida." } as const;
  if (datos.titulo.length < 2) return { error: "Ponle un nombre a la tarea." } as const;
  if (!datos.area_id) return { error: "Elige el área." } as const;
  if (!PRIORIDADES.some((p) => p.valor === datos.prioridad)) return { error: "Prioridad no válida." } as const;
  if (datos.fecha_inicio && datos.fecha_entrega && datos.fecha_entrega < datos.fecha_inicio) {
    return { error: "La fecha de entrega no puede ser antes del inicio." } as const;
  }
  return { datos } as const;
}

/**
 * Envía por correo el aviso de "tarea asignada" después de responder al usuario,
 * para que guardar la tarea no tenga que esperar al correo.
 * No avisa si la persona se asigna la tarea a sí misma o si su cuenta está inactiva.
 */
function avisarAsignacion(tareaId: string, responsableId: string | null, quien: Perfil, grado?: string) {
  if (!responsableId || responsableId === quien.id) return;
  after(async () => {
    try {
      const admin = crearClienteAdmin();
      const [{ data: persona }, { data: tarea }] = await Promise.all([
        admin.from("perfiles").select("email, nombre, activo").eq("id", responsableId).single(),
        admin
          .from("tareas")
          .select("id, titulo, descripcion, fecha_entrega, prioridad, area:areas(nombre)")
          .eq("id", tareaId)
          .single(),
      ]);
      if (!persona?.email || !persona.activo || !tarea) return;
      const area = tarea.area as unknown as { nombre: string } | null;
      await avisarTareaAsignada({
        para: persona.email,
        nombre: nombreDe(persona),
        asignadoPor: nombreDe(quien),
        grado,
        tarea: { ...tarea, area: area?.nombre ?? null },
        rutaRecibido: rutaRecibido(tareaId, responsableId, quien.id),
      });
    } catch (e) {
      console.error("[correo] Error preparando el aviso:", e);
    }
  });
}

export async function crearTarea(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  const r = leerTarea(fd);
  if ("error" in r) return { error: r.error };
  const participantes = leerParticipantes(fd, r.datos.responsable_id);
  if ("error" in participantes) return { error: participantes.error };
  if (!puedeGestionar(perfil, r.datos)) return { error: "Solo puedes crear tareas de las áreas que diriges." };

  const { data, error } = await supabase
    .from("tareas")
    .insert({ ...r.datos, creado_por: perfil.id })
    .select("id")
    .single();
  if (error || !data) {
    if (error?.message.includes("ARL")) return { error: "Solo las tareas de ARL Investigación se pueden vincular a un proyecto." };
    if (error?.message.includes("campaña")) return { error: "La campaña, taller o curso debe ser del área de la tarea." };
    return { error: "No se pudo crear la tarea. Revisa los datos." };
  }

  avisarAsignacion(data.id, r.datos.responsable_id, perfil);
  const nuevos = await reemplazarParticipantes(supabase, "tarea", data.id, participantes);
  for (const p of nuevos ?? []) avisarAsignacion(data.id, p.perfil_id, perfil, etiquetaGrado(p));
  revalidatePath("/", "layout");
  redirect(`/tareas/${data.id}`);
}

export async function editarTarea(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  const r = leerTarea(fd);
  if ("error" in r) return { error: r.error };
  const participantes = leerParticipantes(fd, r.datos.responsable_id);
  if ("error" in participantes) return { error: participantes.error };

  const { data: antes } = await supabase.from("tareas").select("responsable_id").eq("id", id).maybeSingle();

  const { data: guardada, error } = await supabase.from("tareas").update(r.datos).eq("id", id).select("id");
  if (error || !guardada?.length) {
    if (error?.message.includes("ARL")) return { error: "Solo las tareas de ARL Investigación se pueden vincular a un proyecto." };
    if (error?.message.includes("campaña")) return { error: "La campaña, taller o curso debe ser del área de la tarea." };
    return { error: "No se pudo guardar. Puede que no tengas permiso para mover la tarea a esa área." };
  }

  // Solo se avisa si la tarea cambió de responsable.
  if (antes && antes.responsable_id !== r.datos.responsable_id) {
    avisarAsignacion(id, r.datos.responsable_id, perfil);
  }
  const nuevos = await reemplazarParticipantes(supabase, "tarea", id, participantes);
  if (!nuevos) return { error: "Se guardó la tarea, pero no los participantes. Intenta de nuevo." };
  for (const p of nuevos) avisarAsignacion(id, p.perfil_id, perfil, etiquetaGrado(p));

  revalidatePath("/", "layout");
  return { ok: "Cambios guardados." };
}

/** Botón "Marcar como recibida" dentro del portal. */
export async function marcarRecibida(tareaId: string): Promise<Estado> {
  const { perfil } = await obtenerSesion();
  const r = await registrarRecibido(tareaId, perfil.id, null);
  if (r === "error") return { error: "No se pudo marcar. Solo quien tiene asignada la tarea la puede marcar." };
  revalidatePath(`/tareas/${tareaId}`);
  return { ok: r === "ya" ? "Ya la habías marcado como recibida." : "Listo: avisamos a quien te la asignó." };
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
