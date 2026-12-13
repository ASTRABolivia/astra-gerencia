import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { esJefeDe, estaEnArea } from "./formato";
import { obtenerSesion } from "./sesion";
import type { Area } from "./tipos";

/**
 * Sesión + área Academy + permisos para los cursos en línea (código interno "nexus", tablas nx_*).
 * Los permisos reales están en la base (nx_jefe, nx_gestiona_curso); esto es para mostrar u ocultar botones.
 */
export const obtenerNexus = cache(async () => {
  const sesion = await obtenerSesion();
  const { data } = await sesion.supabase.from("areas").select("*").eq("clave", "academy").maybeSingle();
  const academy = data as Area | null;
  if (!academy) notFound();
  if (!estaEnArea(sesion.perfil, academy.id)) redirect("/");
  return { ...sesion, academy, jefe: esJefeDe(sesion.perfil, academy.id) };
});

/** ¿Puede esta persona editar el curso? (jefe/admin, o docente del curso) */
export async function gestionaCurso(cursoId: string) {
  const { supabase, jefe, perfil } = await obtenerNexus();
  if (jefe) return true;
  const { data } = await supabase.from("nx_curso_docentes").select("perfil_id").eq("curso_id", cursoId).eq("perfil_id", perfil.id).maybeSingle();
  return !!data;
}
