import { cache } from "react";
import { redirect } from "next/navigation";
import { crearCliente } from "./supabase/server";
import { SELECT_MIEMBROS, type MiembroArea, type Perfil } from "./tipos";

/** Usuario actual con su perfil. Redirige al login si no hay sesión válida. */
export const obtenerSesion = cache(async (opciones?: { permitirCambioClave?: boolean }) => {
  const supabase = await crearCliente();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data }, { data: areas }] = await Promise.all([
    supabase.from("perfiles").select("*").eq("id", user.id).single(),
    supabase.from("miembros_area").select(SELECT_MIEMBROS).eq("perfil_id", user.id),
  ]);
  // Sin perfil = cuenta de estudiante de ASTRA Academy: se le avisa sin cerrar su sesión (la comparte con ASTRA Academy).
  if (!data) redirect("/sin-acceso");
  if (!data.activo) redirect("/salir?motivo=inactivo");
  const perfil = { ...data, areas: (areas ?? []) as unknown as MiembroArea[] } as Perfil;
  if (perfil.debe_cambiar_clave && !opciones?.permitirCambioClave) redirect("/cuenta/contrasena");

  return { supabase, user, perfil };
});

export async function exigirAdmin() {
  const sesion = await obtenerSesion();
  if (sesion.perfil.rol !== "admin") redirect("/");
  return sesion;
}
