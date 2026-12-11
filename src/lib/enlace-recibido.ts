import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/*
 * Enlace firmado del correo de "tarea asignada" para confirmar que se recibió.
 * Lleva la tarea, la persona asignada y quién la asignó; la firma evita que alguien lo falsifique.
 * Se firma con CLAVE_ENLACES (si existe) o con la clave de servicio de Supabase, que solo vive en el servidor.
 */

const ID = /^[0-9a-f-]{36}$/i;
const clave = () => process.env.CLAVE_ENLACES || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const firmar = (t: string, p: string, a: string) => createHmac("sha256", clave()).update(`recibido:${t}:${p}:${a}`).digest("base64url").slice(0, 32);

/** Ruta (dentro del portal) que va en el botón del correo. */
export function rutaRecibido(tareaId: string, perfilId: string, asignadorId: string): string | undefined {
  if (!clave()) return undefined;
  const q = new URLSearchParams({ t: tareaId, p: perfilId, a: asignadorId, f: firmar(tareaId, perfilId, asignadorId) });
  return `/recibido?${q}`;
}

/** Comprueba el enlace. Devuelve los ids si la firma es válida. */
export function leerRecibido(q: { t?: string; p?: string; a?: string; f?: string }): { tareaId: string; perfilId: string; asignadorId: string } | null {
  const { t = "", p = "", a = "", f = "" } = q;
  if (!clave() || !ID.test(t) || !ID.test(p) || !ID.test(a)) return null;
  const esperada = Buffer.from(firmar(t, p, a));
  const recibida = Buffer.from(f);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return null;
  return { tareaId: t, perfilId: p, asignadorId: a };
}
