import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { limpiarHtml } from "@/lib/blog-html";

export const dynamic = "force-dynamic";

/**
 * Artículos PUBLICADOS del blog, para que la web (astra-web) los lea al armarse.
 * Ruta pública: usa la clave pública (anon), así que las reglas de Supabase solo
 * dejan ver lo publicado y las columnas que la web muestra.
 */
export async function GET() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase
    .from("blog_articulos")
    .select("slug, titulo, bajada, categoria, contenido_html, portada_url, portada_alt, autor_nombre, autor_cargo, autor_foto_url, destacado, fecha, actualizado_en")
    .eq("estado", "publicado")
    .order("fecha", { ascending: false });

  if (error) {
    // Sin la migración V5.0 todavía no hay tabla: la web sigue con sus artículos propios.
    const sinTabla = error.code === "PGRST205" || error.code === "42P01";
    if (!sinTabla) console.error("[blog] No se pudieron leer los artículos publicados:", error.message);
    return NextResponse.json({ ok: false, motivo: sinTabla ? "sin_tabla" : "error" }, { status: sinTabla ? 200 : 500 });
  }

  const articulos = (data ?? []).map((a) => ({ ...a, contenido_html: limpiarHtml(a.contenido_html ?? "") }));
  return NextResponse.json({ ok: true, articulos }, { headers: { "Cache-Control": "no-store" } });
}
