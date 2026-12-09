import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { esJefeDe, estaEnArea } from "./formato";
import { obtenerSesion } from "./sesion";
import type { Area } from "./tipos";

// Listas, tipos y formatos (se pueden usar también en el navegador).
export * from "./finanzas-opciones";

/**
 * Sesión dentro de Finanzas: exige pertenecer al área (o ser admin).
 * `jefe` = jefe de Finanzas o admin (aprueba solicitudes, fija presupuestos, borra).
 */
export const obtenerFinanzas = cache(async () => {
  const sesion = await obtenerSesion();
  const { data } = await sesion.supabase.from("areas").select("*").eq("clave", "finanzas").maybeSingle();
  const finanzas = data as Area | null;
  if (!finanzas) notFound();
  if (!estaEnArea(sesion.perfil, finanzas.id)) redirect("/");
  return { ...sesion, finanzas, jefe: esJefeDe(sesion.perfil, finanzas.id) };
});
