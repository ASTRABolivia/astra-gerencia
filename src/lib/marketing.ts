import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { esJefeDe, estaEnArea } from "./formato";
import type { RolMkt } from "./marketing-opciones";
import { obtenerSesion } from "./sesion";
import type { Area } from "./tipos";

/** Sesión + área de Marketing + permisos de la persona dentro de Marketing. */
export const obtenerMarketing = cache(async () => {
  const sesion = await obtenerSesion();
  const { data } = await sesion.supabase.from("areas").select("*").eq("clave", "marketing").maybeSingle();
  const marketing = data as Area | null;
  if (!marketing) notFound();
  if (!estaEnArea(sesion.perfil, marketing.id)) redirect("/");
  const { data: rolesData } = await sesion.supabase.from("mkt_roles").select("rol").eq("perfil_id", sesion.perfil.id);
  const roles = (rolesData ?? []).map((r) => r.rol as RolMkt);
  const jefe = esJefeDe(sesion.perfil, marketing.id);
  return {
    ...sesion,
    marketing,
    jefe,
    roles,
    productor: roles.includes("produccion_audiovisual"),
    gestor: roles.includes("gestion_redes"),
    veGrabaciones: jefe || roles.includes("produccion_audiovisual") || roles.includes("gestion_redes") || roles.includes("divulgador"),
  };
});

export type MiembroMkt = { id: string; nombre: string; email: string; rol_area: "jefe" | "miembro" | "admin"; roles: RolMkt[] };

/** Personas de Marketing (y admins) con sus roles, para asignar publicaciones y grabaciones. */
export async function equipoMarketing(
  supabase: Awaited<ReturnType<typeof obtenerSesion>>["supabase"],
  marketingId: string,
): Promise<MiembroMkt[]> {
  const [{ data: miembros }, { data: admins }, { data: roles }] = await Promise.all([
    supabase.from("miembros_area").select("rol_area, persona:perfiles!inner(id, nombre, email, activo)").eq("area_id", marketingId).eq("persona.activo", true),
    supabase.from("perfiles").select("id, nombre, email").eq("rol", "admin").eq("activo", true),
    supabase.from("mkt_roles").select("perfil_id, rol"),
  ]);
  const lista = new Map<string, MiembroMkt>();
  for (const m of (miembros ?? []) as unknown as { rol_area: "jefe" | "miembro"; persona: { id: string; nombre: string; email: string } }[]) {
    lista.set(m.persona.id, { ...m.persona, rol_area: m.rol_area, roles: [] });
  }
  for (const a of admins ?? []) if (!lista.has(a.id)) lista.set(a.id, { ...a, rol_area: "admin", roles: [] });
  for (const r of roles ?? []) lista.get(r.perfil_id)?.roles.push(r.rol as RolMkt);
  return [...lista.values()].sort((a, b) => (a.nombre || a.email).localeCompare(b.nombre || b.email));
}

/** Cuentas colaborativas ya usadas en publicaciones (para elegirlas de una lista). */
export async function cuentasColaborativas(supabase: Awaited<ReturnType<typeof obtenerSesion>>["supabase"]): Promise<string[]> {
  const { data } = await supabase.from("mkt_piezas").select("colaboracion").not("colaboracion", "is", null).order("creado_en", { ascending: false }).limit(500);
  return [...new Set((data ?? []).map((d) => String(d.colaboracion)))].sort((a, b) => a.localeCompare(b));
}
