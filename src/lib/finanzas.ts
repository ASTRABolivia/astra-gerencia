import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { esJefeDe, estaEnArea } from "./formato";
import { obtenerSesion } from "./sesion";
import { HERRAMIENTAS, esCaja, type Caja, type EventoFin } from "./finanzas-opciones";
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

/** Entidad de la ruta /finanzas/[entidad]. Las rutas viejas (/finanzas/movimientos…) van a ASTRA. */
export function entidadDeRuta(param: string): Caja {
  if (esCaja(param)) return param;
  if ((HERRAMIENTAS as readonly string[]).includes(param)) redirect(`/finanzas/astra/${param}`);
  notFound();
}

/**
 * Eventos que se pueden vincular a un registro de dinero (el último año y los que vienen).
 * Cada persona ve los de sus áreas; Finanzas y el admin ven todos (RLS).
 * Con `areas`, solo los de esas áreas (para quien pide fondos).
 */
export async function eventosParaElegir(
  supabase: Awaited<ReturnType<typeof obtenerSesion>>["supabase"],
  areas?: string[],
): Promise<EventoFin[]> {
  const desde = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  let consulta = supabase.from("eventos").select("id, titulo, fecha, area:areas(nombre)").gte("fecha", desde).order("fecha", { ascending: false }).limit(300);
  if (areas) {
    if (!areas.length) return [];
    consulta = consulta.in("area_id", areas);
  }
  const { data } = await consulta;
  return (data ?? []) as unknown as EventoFin[];
}
