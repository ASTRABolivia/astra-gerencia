"use server";

import { revalidatePath } from "next/cache";
import { leerConexion, respaldarAcademy } from "../google";
import { exigirAdmin } from "../sesion";
import { crearClienteAdmin } from "../supabase/server";
import type { Estado } from "../tipos";

/** "Respaldar ahora": copia ya las inscripciones de Academy a la hoja de Google. */
export async function respaldarAhora(): Promise<Estado> {
  await exigirAdmin();
  const r = await respaldarAcademy({ forzar: true });
  revalidatePath("/equipo");
  return r.ok ? { ok: r.mensaje } : { error: r.mensaje };
}

/** Desconecta Google: Google retira el permiso y el portal borra el token. Las carpetas y hojas quedan en el Drive. */
export async function desconectarGoogle(): Promise<Estado> {
  await exigirAdmin();
  const c = await leerConexion();
  if (c) {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(c.refresh_token)}`, { method: "POST" }).catch(() => undefined);
    const admin = crearClienteAdmin();
    await admin.from("google_conexion").delete().eq("id", 1);
    await admin.from("google_carpetas").delete().neq("clave", "");
  }
  revalidatePath("/equipo");
  return { ok: "Google quedó desconectado. Las carpetas y hojas siguen en el Drive de ASTRA." };
}
