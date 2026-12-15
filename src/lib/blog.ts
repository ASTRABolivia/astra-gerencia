import "server-only";
import { redirect } from "next/navigation";
import { obtenerSesion } from "./sesion";
import { crearClienteAdmin } from "./supabase/server";

type Cliente = Awaited<ReturnType<typeof obtenerSesion>>["supabase"];

/** ¿Puede escribir en el blog? (el admin o quien el admin eligió). */
export async function escribeBlog(supabase: Cliente): Promise<boolean> {
  const { data, error } = await supabase.rpc("blog_escritor");
  return !error && data === true;
}

/** Para las páginas del blog: si no puede escribir, vuelve al inicio. */
export async function exigirEscritor() {
  const sesion = await obtenerSesion();
  if (!(await escribeBlog(sesion.supabase))) redirect("/");
  return sesion;
}

/** Enlace "deploy hook" de Vercel guardado en el portal (solo lo lee el servidor). */
export async function leerDeployHook(): Promise<string | null> {
  try {
    const { data } = await crearClienteAdmin().from("blog_ajustes").select("deploy_hook").eq("id", 1).maybeSingle();
    return data?.deploy_hook || null;
  } catch {
    return null;
  }
}

/**
 * Pide a Vercel que vuelva a armar la web para que muestre los cambios del blog
 * (tarda 1 a 2 minutos). Devuelve false si no hay enlace o Vercel no respondió.
 */
export async function actualizarWeb(): Promise<boolean> {
  const hook = await leerDeployHook();
  if (!hook) return false;
  try {
    const r = await fetch(hook, { method: "POST" });
    if (!r.ok) console.error(`[blog] Vercel respondió ${r.status} al pedir actualizar la web.`);
    return r.ok;
  } catch (e) {
    console.error("[blog] No se pudo pedir a Vercel que actualice la web:", e);
    return false;
  }
}
