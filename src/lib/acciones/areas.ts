"use server";

import { revalidatePath } from "next/cache";
import { obtenerSesion, exigirAdmin } from "../sesion";
import type { Estado } from "../tipos";

export async function crearArea(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  const nombre = String(fd.get("nombre") ?? "").trim();
  const descripcion = String(fd.get("descripcion") ?? "").trim() || null;
  if (nombre.length < 2) return { error: "Escribe el nombre del área." };

  const { error } = await supabase.from("areas").insert({ nombre, descripcion, creado_por: perfil.id });
  if (error) {
    if (error.code === "23505") return { error: "Ya existe un área con ese nombre." };
    return { error: "No tienes permiso para crear áreas." };
  }
  revalidatePath("/", "layout");
  return { ok: `Área "${nombre}" creada.` };
}

export async function editarArea(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await exigirAdmin();
  const nombre = String(fd.get("nombre") ?? "").trim();
  const descripcion = String(fd.get("descripcion") ?? "").trim() || null;
  if (nombre.length < 2) return { error: "Escribe el nombre del área." };

  const { error } = await supabase.from("areas").update({ nombre, descripcion }).eq("id", id);
  if (error) return { error: error.code === "23505" ? "Ya existe un área con ese nombre." : "No se pudo guardar." };
  revalidatePath("/", "layout");
  return { ok: "Guardado." };
}

export async function borrarArea(id: string): Promise<Estado> {
  const { supabase } = await exigirAdmin();
  const { error } = await supabase.from("areas").delete().eq("id", id);
  if (error) return { error: "No se puede borrar: el área todavía tiene tareas. Muévelas o bórralas primero." };
  revalidatePath("/", "layout");
  return { ok: "Área borrada." };
}
