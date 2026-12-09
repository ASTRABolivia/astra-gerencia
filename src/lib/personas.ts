import type { crearCliente } from "./supabase/server";
import { nombreDe } from "./formato";
import type { PersonaOpcion } from "./participantes";

type Cliente = Awaited<ReturnType<typeof crearCliente>>;

/** Personas activas con sus áreas y si son admin (para elegir responsables y participantes). */
export async function personasConAreas(supabase: Cliente): Promise<PersonaOpcion[]> {
  const [{ data: perfiles }, { data: miembros }] = await Promise.all([
    supabase.from("perfiles").select("id, nombre, email, rol").eq("activo", true),
    supabase.from("miembros_area").select("perfil_id, area_id"),
  ]);
  return (perfiles ?? [])
    .map((p) => ({
      id: p.id as string,
      nombre: p.nombre as string,
      email: p.email as string,
      admin: p.rol === "admin",
      areas: (miembros ?? []).filter((m) => m.perfil_id === p.id).map((m) => m.area_id as string),
    }))
    .sort((a, b) => nombreDe(a).localeCompare(nombreDe(b)));
}
