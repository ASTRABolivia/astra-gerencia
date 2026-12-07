"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { crearClienteAdmin } from "../supabase/server";
import { exigirAdmin } from "../sesion";
import { ROLES } from "../formato";
import type { Estado, Rol } from "../tipos";

/** Contraseña temporal fácil de dictar: sin letras que se confunden (0/O, 1/l). */
function claveTemporal(): string {
  const letras = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let c = "";
  for (let i = 0; i < 12; i++) c += letras[randomInt(letras.length)];
  return `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8)}`;
}

function leerRolArea(fd: FormData) {
  const rol = String(fd.get("rol") ?? "miembro") as Rol;
  const area_id = String(fd.get("area_id") ?? "") || null;
  if (!ROLES.some((r) => r.valor === rol)) return { error: "Rol no válido." } as const;
  if (rol === "jefe" && !area_id) return { error: "Un jefe de área necesita un área asignada." } as const;
  return { rol, area_id } as const;
}

export async function agregarPersona(_: Estado, fd: FormData): Promise<Estado> {
  await exigirAdmin();
  const nombre = String(fd.get("nombre") ?? "").trim();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const ra = leerRolArea(fd);
  if ("error" in ra) return { error: ra.error };
  if (nombre.length < 2) return { error: "Escribe el nombre." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "El correo no es válido." };

  const admin = crearClienteAdmin();
  const clave = claveTemporal();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: clave,
    email_confirm: true,
    user_metadata: { nombre },
  });
  if (error || !data.user) {
    if (error?.message.toLowerCase().includes("already")) return { error: "Ese correo ya tiene una cuenta." };
    return { error: "No se pudo crear la cuenta. Intenta de nuevo." };
  }

  const { error: e2 } = await admin
    .from("perfiles")
    .update({ nombre, rol: ra.rol, area_id: ra.area_id, activo: true, debe_cambiar_clave: true })
    .eq("id", data.user.id);
  if (e2) return { error: "La cuenta se creó, pero no se pudo asignar el rol. Edítalo en la lista." };

  revalidatePath("/equipo");
  return { ok: `${nombre} ya puede entrar.`, clave, correo: email };
}

export async function editarPersona(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { perfil } = await exigirAdmin();
  const nombre = String(fd.get("nombre") ?? "").trim();
  const ra = leerRolArea(fd);
  if ("error" in ra) return { error: ra.error };
  if (id === perfil.id && ra.rol !== "admin") return { error: "No puedes quitarte el rol de administrador a ti mismo." };

  const { error } = await crearClienteAdmin()
    .from("perfiles")
    .update({ nombre, rol: ra.rol, area_id: ra.area_id })
    .eq("id", id);
  if (error) return { error: "No se pudo guardar." };
  revalidatePath("/", "layout");
  return { ok: "Guardado." };
}

export async function restablecerClave(id: string): Promise<Estado> {
  await exigirAdmin();
  const admin = crearClienteAdmin();
  const clave = claveTemporal();
  const { data, error } = await admin.auth.admin.updateUserById(id, { password: clave });
  if (error) return { error: "No se pudo restablecer la contraseña." };
  await admin.from("perfiles").update({ debe_cambiar_clave: true }).eq("id", id);
  return { ok: "Contraseña restablecida.", clave, correo: data.user?.email };
}

export async function cambiarAcceso(id: string, activo: boolean): Promise<Estado> {
  const { perfil } = await exigirAdmin();
  if (id === perfil.id) return { error: "No puedes desactivar tu propia cuenta." };
  const admin = crearClienteAdmin();
  // Bloquea (o desbloquea) también el inicio de sesión en Supabase.
  const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: activo ? "none" : "876000h" });
  if (error) return { error: "No se pudo cambiar el acceso." };
  await admin.from("perfiles").update({ activo }).eq("id", id);
  revalidatePath("/equipo");
  return { ok: activo ? "Acceso reactivado." : "Acceso desactivado." };
}

export async function cambiarAjustes(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await exigirAdmin();
  const valor = fd.get("miembros_pueden_crear_areas") === "on";
  const { error } = await supabase.from("ajustes").update({ miembros_pueden_crear_areas: valor }).eq("id", 1);
  if (error) return { error: "No se pudo guardar el ajuste." };
  revalidatePath("/", "layout");
  return { ok: valor ? "Ahora todos pueden crear áreas." : "Solo admin y jefes pueden crear áreas." };
}
