import Link from "next/link";
import { notFound } from "next/navigation";
import { fuentesBlog } from "@/components/blog/fuentes";
import "@/components/blog/articulo.css";
import { exigirEscritor } from "@/lib/blog";
import { limpiarHtml } from "@/lib/blog-html";
import { categoriaBlog, fechaArticulo, minutosDeLectura, type ArticuloBlog } from "@/lib/blog-opciones";

export const metadata = { title: "Vista previa del artículo", robots: { index: false } };

/** El artículo tal como se verá en astrabolivia.org/blog (cabecera, portada, texto y barra lateral). */
export default async function VistaPreviaBlog({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await exigirEscritor();
  const { data } = await supabase.from("blog_articulos").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const a = data as ArticuloBlog;
  const c = categoriaBlog(a.categoria);
  const html = limpiarHtml(a.contenido_html);
  const titulo = "font-[family-name:var(--font-blog-titulo)]";

  return (
    <div className={`${fuentesBlog} min-h-screen bg-[#f6f8fb] font-[family-name:var(--font-blog-texto)]`}>
      <div className="sticky top-0 z-20 flex flex-wrap items-center gap-3 bg-[#2256c2] px-4 py-2 text-sm text-white">
        <span className="font-semibold">Vista previa</span>
        <span className="text-white/80">Así se verá en astrabolivia.org/blog/{a.slug}{a.estado === "borrador" ? " (todavía es un borrador)" : ""}</span>
        <Link href={`/blog/${a.id}`} className="ml-auto rounded-lg bg-white/15 px-3 py-1 font-semibold hover:bg-white/25">
          ← Volver al editor
        </Link>
      </div>

      <section className="relative isolate overflow-hidden bg-[#05070d] px-5 pt-16 pb-16 sm:px-8 lg:pt-20">
        <div className="pointer-events-none absolute -top-24 right-[-10%] -z-10 h-[28rem] w-[28rem] rounded-full bg-[#4dd9e8]/15 blur-[120px]" />
        <div className="mx-auto max-w-4xl">
          <p className="text-sm text-slate-400">Blog / {c.etiqueta}</p>
          <span
            className="mt-6 inline-flex rounded-md px-2 py-1 font-[family-name:var(--font-blog-mono)] text-[10.5px] leading-none font-semibold tracking-[0.1em] uppercase"
            style={{ background: c.fondo, color: c.texto }}
          >
            {c.etiqueta}
          </span>
          <h1 className={`${titulo} mt-4 text-[2rem] leading-[1.1] font-bold text-[#f5f7fb] sm:text-5xl`}>{a.titulo || "Sin título"}</h1>
          {a.bajada && <p className="mt-5 max-w-2xl text-lg leading-relaxed text-[#c9d3e6]">{a.bajada}</p>}
          <div className="mt-8 flex items-center gap-3 text-sm">
            <span className="flex size-12 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-white/5 text-xs font-semibold text-white">
              {a.autor_foto_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={a.autor_foto_url} alt="" className="size-full object-cover" />
              ) : (
                "ASTRA"
              )}
            </span>
            <div>
              <p className="font-semibold text-white">{a.autor_nombre || "Equipo ASTRA"}</p>
              <p className="text-slate-400">
                {a.autor_cargo || "ASTRA Bolivia"} · {fechaArticulo(a.fecha)} · {minutosDeLectura(html)} min de lectura
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="px-5 pb-20 sm:px-8">
        {a.portada_url && (
          <div className="mx-auto max-w-[1180px] pt-10 lg:pt-14">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.portada_url} alt={a.portada_alt} className="aspect-[21/9] w-full rounded-[24px] object-cover shadow-[0_24px_60px_-24px_rgba(2,6,23,0.55)]" />
          </div>
        )}
        <div className="mx-auto mt-12 grid max-w-[1180px] gap-12 lg:grid-cols-[minmax(0,740px)_300px] lg:justify-center xl:gap-16">
          <article className="cuerpo-blog min-w-0" dangerouslySetInnerHTML={{ __html: html || "<p><em>Todavía no hay texto.</em></p>" }} />
          <aside className="space-y-5">
            <section className="rounded-[20px] border border-[#e5e9f0] bg-white p-6">
              <h2 className="font-[family-name:var(--font-blog-mono)] text-[11px] font-semibold tracking-[0.16em] text-[#475569] uppercase">Sobre este proyecto</h2>
              <span className="mt-3 inline-flex rounded-md px-2 py-1 text-[10.5px] font-semibold tracking-[0.1em] uppercase" style={{ background: c.fondo, color: c.texto }}>
                {c.etiqueta}
              </span>
              <p className="mt-3 text-sm leading-relaxed text-[#475569]">{c.descripcion}.</p>
            </section>
            <p className="px-1 text-xs text-slate-400">En la web también salen «Cómo se conecta con ASTRA», los botones para compartir y «Sigue leyendo».</p>
          </aside>
        </div>
      </div>
    </div>
  );
}
