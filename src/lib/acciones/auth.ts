"use server";

import { redirect } from "next/navigation";
import { crearCliente, crearClienteAdmin } from "../supabase/server";
import { obtenerSesion } from "../sesion";
import type { Estado } from "../tipos";

export async function iniciarSesion(_: Estado, fd: FormData): Promise<Estado> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!email || !password) return { error: "Escribe tu correo y tu contraseña." };

  const supabase = await crearCliente();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Correo o contraseña incorrectos." };
  redirect("/");
}

export async function cambiarClave(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, user } = await obtenerSesion({ permitirCambioClave: true });
  const clave = String(fd.get("clave") ?? "");
  const repetir = String(fd.get("repetir") ?? "");
  if (clave.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres." };
  if (clave !== repetir) return { error: "Las contraseñas no coinciden." };

  const { error } = await supabase.auth.updateUser({ password: clave });
  if (error) {
    if (error.message.toLowerCase().includes("different")) {
      return { error: "La nueva contraseña debe ser distinta de la actual." };
    }
    return { error: "No se pudo cambiar la contraseña. Intenta de nuevo." };
  }

  await crearClienteAdmin().from("perfiles").update({ debe_cambiar_clave: false }).eq("id", user.id);
  redirect("/");
}

export async function cerrarSesion() {
  const supabase = await crearCliente();
  await supabase.auth.signOut();
  redirect("/login");
}
