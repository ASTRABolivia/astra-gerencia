import { notFound } from "next/navigation";
import { EditorArticulo } from "@/components/blog/editor-articulo";
import { fuentesBlog } from "@/components/blog/fuentes";
import "@/components/blog/articulo.css";
import { exigirEscritor } from "@/lib/blog";
import type { ArticuloBlog } from "@/lib/blog-opciones";
import { esAdmin } from "@/lib/formato";

export const metadata = { title: "Editar artículo" };

export default async function EditarArticuloPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await exigirEscritor();
  const { data } = await supabase.from("blog_articulos").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const articulo = data as ArticuloBlog;
  return (
    <div className={fuentesBlog}>
      <EditorArticulo articulo={articulo} puedeBorrar={esAdmin(perfil) || articulo.creado_por === perfil.id} />
    </div>
  );
}
