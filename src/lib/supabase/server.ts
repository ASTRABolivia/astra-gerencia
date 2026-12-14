import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/** Cliente con la sesión del usuario: respeta todos los permisos (RLS). */
export async function crearCliente() {
  const cookieStore = await cookies();
  return createServerClient(url, anon, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(lista) {
        try {
          lista.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Desde un Server Component no se pueden escribir cookies; el middleware las renueva.
        }
      },
    },
  });
}

/**
 * Cliente con la clave secreta (service role). Ignora los permisos:
 * úsalo SOLO en acciones del servidor después de comprobar que quien llama es admin.
 */
let claveRevisada = false;

/** Avisa en los registros (sin mostrar la clave) si SUPABASE_SERVICE_ROLE_KEY no es la clave secreta. */
function revisarClave(clave: string) {
  if (claveRevisada) return;
  claveRevisada = true;
  let tipo = "desconocida";
  if (clave.startsWith("sb_secret_")) tipo = "secreta";
  else if (clave.startsWith("sb_publishable_")) tipo = "pública (publishable)";
  else if (clave.split(".").length === 3) {
    try {
      tipo = JSON.parse(Buffer.from(clave.split(".")[1], "base64url").toString()).role === "service_role" ? "secreta" : "pública (anon)";
    } catch {}
  }
  if (/[^\x21-\x7e]/.test(clave)) tipo = "con caracteres inválidos";
  if (tipo !== "secreta") {
    console.error(`[supabase] SUPABASE_SERVICE_ROLE_KEY no es la clave secreta (es ${tipo}, largo ${clave.length}). Cópiala de Supabase → Project Settings → API Keys → secret/service_role.`);
  }
}

export function crearClienteAdmin() {
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!clave) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY en las variables de entorno.");
  revisarClave(clave);
  return createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
}
