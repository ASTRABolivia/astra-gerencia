"use server";

import { leerRecibido } from "@/lib/enlace-recibido";
import { registrarRecibido } from "@/lib/recibido";
import type { Estado } from "@/lib/tipos";

/** Botón de la página del correo: confirma que se recibió la tarea (solo con un enlace firmado válido). */
export async function confirmarRecibido(_: Estado, fd: FormData): Promise<Estado> {
  const enlace = leerRecibido({ t: String(fd.get("t") ?? ""), p: String(fd.get("p") ?? ""), a: String(fd.get("a") ?? ""), f: String(fd.get("f") ?? "") });
  if (!enlace) return { error: "Este enlace no es válido." };
  const r = await registrarRecibido(enlace.tareaId, enlace.perfilId, enlace.asignadorId);
  if (r === "error") return { error: "No se pudo confirmar. Puede que la tarea ya no esté asignada a ti." };
  return { ok: r === "ya" ? "Ya la habías confirmado antes. ¡Gracias!" : "¡Listo! Avisamos a quien te la asignó." };
}
