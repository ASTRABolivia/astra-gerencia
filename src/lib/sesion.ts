import { cache } from "react";
import { redirect } from "next/navigation";
import { crearCliente } from "./supabase/server";
import type { Perfil } from "./tipos";

/** Usuario actual con su perfil. Redirige al login si no hay sesión válida. */
export const obtenerSesion = cache(async (opciones?: { permitirCambioClave?: boolean }) => {
  const supabase = await crearCliente();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase.from("perfiles").select("*").eq("id", user.id).single();
  const perfil = data as Perfil | null;
  if (!perfil || !perfil.activo) redirect("/salir?motivo=inactivo");
  if (perfil.debe_cambiar_clave && !opciones?.permitirCambioClave) redirect("/cuenta/contrasena");

  return { supabase, user, perfil };
});

export async function exigirAdmin() {
  const sesion = await obtenerSesion();
  if (sesion.perfil.rol !== "admin") redirect("/");
  return sesion;
}
