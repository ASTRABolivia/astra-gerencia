"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { obtenerSesion } from "../sesion";
import { crearClienteAdmin } from "../supabase/server";
import { BUCKET_ADJUNTOS, MAX_ARCHIVO, type Estado } from "../tipos";

/*
 * Fotos y videos de una tarea.
 * El archivo no pasa por Vercel (que solo acepta ~4 MB por envío): el navegador lo sube
 * directo a Supabase Storage con una URL firmada que entrega este servidor después de
 * revisar que la persona puede ver la tarea. Luego se registra su ficha en "adjuntos".
 */

const ID = /^[0-9a-f-]{36}$/i;
const tipoValido = (t: string) => /^(image|video)\/[\w.+-]+$/i.test(t);

function extension(nombre: string, tipo: string): string {
  const deNombre = nombre.split(".").pop()?.toLowerCase() ?? "";
  if (/^[a-z0-9]{2,5}$/.test(deNombre) && deNombre !== nombre.toLowerCase()) return deNombre;
  return tipo.split("/")[1]?.replace(/[^a-z0-9]/gi, "").slice(0, 5).toLowerCase() || "bin";
}

type Subida = { error: string } | { ruta: string; url: string };

export async function prepararSubida(tareaId: string, nombre: string, tipo: string, tamano: number): Promise<Subida> {
  const { supabase } = await obtenerSesion();
  if (!ID.test(tareaId)) return { error: "Tarea no válida." };
  if (!tipoValido(tipo)) return { error: "Solo se pueden subir fotos o videos." };
  if (!(tamano > 0)) return { error: "El archivo está vacío." };
  if (tamano > MAX_ARCHIVO) return { error: "El archivo pesa más de 50 MB. Súbelo a Drive o YouTube y pega el link." };

  // RLS: solo devuelve la tarea si la persona puede verla.
  const { data: tarea } = await supabase.from("tareas").select("id").eq("id", tareaId).maybeSingle();
  if (!tarea) return { error: "No tienes acceso a esta tarea." };

  const ruta = `${tareaId}/${randomUUID()}.${extension(nombre, tipo)}`;
  const { data, error } = await crearClienteAdmin().storage.from(BUCKET_ADJUNTOS).createSignedUploadUrl(ruta);
  if (error || !data) {
    console.error("[archivos] No se pudo preparar la subida:", error);
    return { error: "No se pudo preparar la subida. Intenta de nuevo." };
  }
  return { ruta, url: data.signedUrl };
}

export async function registrarAdjunto(tareaId: string, ruta: string, nombre: string): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  if (!ID.test(tareaId) || !ruta.startsWith(`${tareaId}/`) || ruta.includes("..")) return { error: "Archivo no válido." };

  // Se toma el tamaño y el tipo reales del archivo guardado, no lo que diga el navegador.
  const admin = crearClienteAdmin();
  const { data: info } = await admin.storage.from(BUCKET_ADJUNTOS).info(ruta);
  const tamano = Number(info?.size ?? 0);
  const tipo = String(info?.contentType ?? "");
  if (!info || !tipoValido(tipo) || !(tamano > 0) || tamano > MAX_ARCHIVO) {
    await admin.storage.from(BUCKET_ADJUNTOS).remove([ruta]);
    return { error: "El archivo no se guardó bien. Intenta de nuevo." };
  }

  const { error } = await supabase.from("adjuntos").insert({
    tarea_id: tareaId,
    autor_id: perfil.id,
    ruta,
    nombre: nombre.trim().slice(0, 200) || "archivo",
    tipo,
    tamano,
  });
  if (error) {
    await admin.storage.from(BUCKET_ADJUNTOS).remove([ruta]);
    return { error: "No tienes permiso para agregar archivos a esta tarea." };
  }

  revalidatePath(`/tareas/${tareaId}`);
  return { ok: "Archivo agregado." };
}

export async function borrarAdjunto(adjuntoId: string, tareaId: string): Promise<Estado> {
  const { supabase } = await obtenerSesion();
  // RLS decide si puede borrarlo (quien lo subió, el admin o el jefe del área).
  const { data } = await supabase.from("adjuntos").delete().eq("id", adjuntoId).select("ruta");
  if (!data?.length) return { error: "No puedes borrar este archivo." };
  await crearClienteAdmin().storage.from(BUCKET_ADJUNTOS).remove(data.map((d) => d.ruta));
  revalidatePath(`/tareas/${tareaId}`);
  return {};
}

/** Acepta "instagram.com/p/..." o "https://..."; devuelve null si no es un link web. */
function normalizarUrl(valor: string): string | null {
  const t = valor.trim();
  if (!t || /\s/.test(t)) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export async function agregarEnlace(tareaId: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  const url = normalizarUrl(String(fd.get("url") ?? ""));
  const titulo = String(fd.get("titulo") ?? "").trim().slice(0, 200) || null;
  if (!url) return { error: "Pega un link válido (por ejemplo https://instagram.com/...)." };
  if (url.length > 2000) return { error: "El link es demasiado largo." };

  const { error } = await supabase.from("enlaces").insert({ tarea_id: tareaId, autor_id: perfil.id, url, titulo });
  if (error) return { error: "No se pudo guardar el link." };

  revalidatePath(`/tareas/${tareaId}`);
  return { ok: "Link agregado." };
}

export async function borrarEnlace(enlaceId: string, tareaId: string): Promise<Estado> {
  const { supabase } = await obtenerSesion();
  await supabase.from("enlaces").delete().eq("id", enlaceId);
  revalidatePath(`/tareas/${tareaId}`);
  return {};
}
