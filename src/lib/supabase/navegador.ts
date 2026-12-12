"use client";

import { createBrowserClient } from "@supabase/ssr";

/** Cliente para el navegador (Academy lo usa para subir portadas y materiales directo a Storage). */
export function clienteNavegador() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}
