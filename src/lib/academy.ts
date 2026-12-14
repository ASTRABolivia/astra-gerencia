import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { esJefeDe, estaEnArea } from "./formato";
import { obtenerSesion } from "./sesion";
import type { Area } from "./tipos";

/**
 * Sesión + área Academy. Entran los del área Academy (y el admin) y los mentores de algún grupo,
 * aunque no sean del área (estos solo ven sus grupos). Los permisos reales están en la base (RLS).
 */
export const obtenerAcademy = cache(async () => {
  const sesion = await obtenerSesion();
  const { data } = await sesion.supabase.from("areas").select("*").eq("clave", "academy").maybeSingle();
  const academy = data as Area | null;
  if (!academy) notFound();
  const delArea = estaEnArea(sesion.perfil, academy.id);
  const { data: mentor } = await sesion.supabase.rpc("ac_es_mentor");
  if (!delArea && mentor !== true) redirect("/");
  return { ...sesion, academy, delArea, jefe: esJefeDe(sesion.perfil, academy.id), mentor: mentor === true };
});

/** Links temporales (1 hora) de las fotos de los estudiantes: { inscripcion_id: url }. Respeta los permisos. */
export async function fotosDe(
  supabase: Awaited<ReturnType<typeof obtenerSesion>>["supabase"],
  inscripciones: { id: string; foto_path?: string | null }[],
): Promise<Record<string, string>> {
  const conFoto = inscripciones.filter((i) => i.foto_path);
  if (!conFoto.length) return {};
  const { data } = await supabase.storage.from("academy-fotos").createSignedUrls(conFoto.map((i) => i.foto_path!), 3600);
  const porRuta = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
  return Object.fromEntries(conFoto.map((i) => [i.id, porRuta.get(i.foto_path!) ?? ""]).filter(([, u]) => u));
}
