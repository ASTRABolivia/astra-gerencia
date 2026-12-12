"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { crearClienteAdmin } from "../supabase/server";
import { exigirAdmin } from "../sesion";
import { MAX_AREAS, type Estado, type RolArea } from "../tipos";

/** Contraseña temporal fácil de dictar: sin letras que se confunden (0/O, 1/l). */
function claveTemporal(): string {
  const letras = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let c = "";
  for (let i = 0; i < 12; i++) c += letras[randomInt(letras.length)];
  return `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8)}`;
}

/**
 * Lee el tipo de cuenta (admin o integrante) y hasta 2 áreas con su rol.
 * Campos: rol, area1, rol1, area2, rol2.
 */
function leerRolAreas(fd: FormData) {
  const rol = String(fd.get("rol") ?? "miembro") === "admin" ? ("admin" as const) : ("miembro" as const);
  const areas: { area_id: string; rol_area: RolArea }[] = [];
  for (let i = 1; i <= MAX_AREAS; i++) {
    const area_id = String(fd.get(`area${i}`) ?? "");
    const rol_area: RolArea = String(fd.get(`rol${i}`) ?? "miembro") === "jefe" ? "jefe" : "miembro";
    if (!area_id) continue;
    if (areas.some((a) => a.area_id === area_id)) return { error: "Elegiste la misma área dos veces." } as const;
    areas.push({ area_id, rol_area });
  }
  return { rol, areas } as const;
}

/**
 * Guarda tipo de cuenta y áreas. Primero el perfil (con area_id vacío, columna de la V2)
 * y luego las áreas: el puente con la V2 borra las áreas viejas al vaciar esa columna.
 */
async function guardarRolAreas(id: string, nombre: string, ra: { rol: "admin" | "miembro"; areas: { area_id: string; rol_area: RolArea }[] }, extra: Record<string, unknown> = {}) {
  const admin = crearClienteAdmin();
  const { error } = await admin.from("perfiles").update({ nombre, rol: ra.rol, area_id: null, ...extra }).eq("id", id);
  if (error) return false;
  const { error: e1 } = await admin.from("miembros_area").delete().eq("perfil_id", id);
  if (e1) return false;
  if (ra.areas.length) {
    const { error: e2 } = await admin.from("miembros_area").insert(ra.areas.map((a) => ({ perfil_id: id, ...a })));
    if (e2) return false;
  }
  return true;
}

export async function agregarPersona(_: Estado, fd: FormData): Promise<Estado> {
  await exigirAdmin();
  const nombre = String(fd.get("nombre") ?? "").trim();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const ra = leerRolAreas(fd);
  if ("error" in ra) return { error: ra.error };
  if (nombre.length < 2) return { error: "Escribe el nombre." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "El correo no es válido." };

  const admin = crearClienteAdmin();
  const clave = claveTemporal();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: clave,
    email_confirm: true,
    // "portal: gerencia" hace que la base cree su perfil del equipo (sin esto nacería como estudiante de Academy).
    user_metadata: { nombre, portal: "gerencia" },
  });
  if (error || !data.user) {
    if (error?.message.toLowerCase().includes("already")) return { error: "Ese correo ya tiene una cuenta." };
    return { error: "No se pudo crear la cuenta. Intenta de nuevo." };
  }

  const ok = await guardarRolAreas(data.user.id, nombre, ra, { activo: true, debe_cambiar_clave: true });
  if (!ok) return { error: "La cuenta se creó, pero no se pudieron asignar sus áreas. Edítala en la lista." };

  revalidatePath("/equipo");
  return { ok: `${nombre} ya puede entrar.`, clave, correo: email };
}

export async function editarPersona(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { perfil } = await exigirAdmin();
  const nombre = String(fd.get("nombre") ?? "").trim();
  const ra = leerRolAreas(fd);
  if ("error" in ra) return { error: ra.error };
  if (id === perfil.id && ra.rol !== "admin") return { error: "No puedes quitarte el rol de administrador a ti mismo." };

  const ok = await guardarRolAreas(id, nombre, ra);
  if (!ok) return { error: "No se pudo guardar." };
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
