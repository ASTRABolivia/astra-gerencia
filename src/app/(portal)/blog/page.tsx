import Link from "next/link";
import { BotonAccion, Boton, Formulario } from "@/components/formulario";
import { Tarjeta, Titulo, campo, etiqueta } from "@/components/ui";
import { actualizarEnLaWeb, crearArticulo, guardarDeployHook, guardarEditores } from "@/lib/acciones/blog";
import { exigirEscritor, leerDeployHook } from "@/lib/blog";
import { URL_WEB, categoriaBlog, fechaArticulo, minutosDeLectura, type ArticuloBlog } from "@/lib/blog-opciones";
import { esAdmin, fechaHora, nombreDe } from "@/lib/formato";

export const metadata = { title: "Blog" };

type Fila = Pick<
  ArticuloBlog,
  "id" | "slug" | "titulo" | "bajada" | "categoria" | "portada_url" | "estado" | "fecha" | "destacado" | "actualizado_en" | "contenido_html" | "autor_nombre"
>;

export default async function BlogPage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver } = await searchParams;
  const { supabase, perfil } = await exigirEscritor();
  const admin = esAdmin(perfil);
  const verBorradores = ver === "borradores";

  const { data, error } = await supabase
    .from("blog_articulos")
    .select("id, slug, titulo, bajada, categoria, portada_url, estado, fecha, destacado, actualizado_en, contenido_html, autor_nombre")
    .order("fecha", { ascending: false })
    .order("actualizado_en", { ascending: false });
  const todos = (data ?? []) as Fila[];
  const publicados = todos.filter((a) => a.estado === "publicado");
  const borradores = todos.filter((a) => a.estado === "borrador");
  const lista = verBorradores ? borradores : publicados;

  // Solo el admin: quién puede escribir y el enlace para actualizar la web.
  const [personas, editores, hook] = admin
    ? await Promise.all([
        supabase.from("perfiles").select("id, nombre, email, rol").eq("activo", true).order("nombre"),
        supabase.from("blog_editores").select("perfil_id"),
        leerDeployHook(),
      ])
    : [null, null, null];
  const elegidos = new Set((editores?.data ?? []).map((e) => e.perfil_id as string));

  const pestana = (activa: boolean) =>
    `rounded-full px-4 py-1.5 text-sm font-medium transition ${activa ? "bg-noche text-white" : "text-gris hover:bg-white hover:text-noche"}`;

  return (
    <>
      <Titulo
        subtitulo="Lo que escribimos para astrabolivia.org/blog"
        accion={
          <div className="flex flex-wrap items-center gap-2">
            <a href={`${URL_WEB}/blog`} target="_blank" rel="noopener" className="rounded-full px-4 py-2.5 text-sm font-medium text-noche ring-1 ring-linea hover:bg-white">
              Ver el blog
            </a>
            <form action={crearArticulo}>
              <Boton>+ Nuevo artículo</Boton>
            </form>
          </div>
        }
      >
        Blog
      </Titulo>

      {error && (
        <p className="mb-6 rounded-xl bg-[#f7e3e1] px-4 py-3 text-sm text-[#8a2a24]">
          No se pudieron leer los artículos. Falta ejecutar la migración V5.0 (blog) en Supabase.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <nav className="mb-4 flex gap-1" aria-label="Publicaciones">
            <Link href="/blog" className={pestana(!verBorradores)} aria-current={!verBorradores ? "page" : undefined}>
              Publicados ({publicados.length})
            </Link>
            <Link href="/blog?ver=borradores" className={pestana(verBorradores)} aria-current={verBorradores ? "page" : undefined}>
              Borradores ({borradores.length})
            </Link>
          </nav>

          {lista.length === 0 ? (
            <Tarjeta className="text-center">
              <p className="font-medium text-noche">{verBorradores ? "No hay borradores." : "Todavía no hay artículos publicados."}</p>
              <p className="mt-1 text-sm text-gris">Pulsa «+ Nuevo artículo» para empezar a escribir.</p>
            </Tarjeta>
          ) : (
            <ul className="divide-y divide-linea overflow-hidden rounded-2xl bg-white ring-1 ring-linea">
              {lista.map((a) => {
                const c = categoriaBlog(a.categoria);
                return (
                  <li key={a.id}>
                    <Link href={`/blog/${a.id}`} className="flex gap-4 p-4 transition hover:bg-fondo sm:p-5">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 text-xs text-gris">
                          <span className="rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold tracking-wide uppercase" style={{ background: c.fondo, color: c.texto }}>
                            {c.etiqueta}
                          </span>
                          {a.destacado && <span className="rounded-md bg-noche px-1.5 py-0.5 text-[10.5px] font-semibold text-dorado uppercase">Destacado</span>}
                          <span>
                            {fechaArticulo(a.fecha)} · {minutosDeLectura(a.contenido_html)} min · {a.autor_nombre || "Equipo ASTRA"}
                          </span>
                        </p>
                        <p className="mt-1.5 text-lg leading-snug font-semibold text-noche">{a.titulo || "Sin título"}</p>
                        {a.bajada && <p className="mt-1 line-clamp-2 text-sm text-gris">{a.bajada}</p>}
                        <p className="mt-2 text-xs text-slate-400">Editado {fechaHora(a.actualizado_en)}</p>
                      </div>
                      {a.portada_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.portada_url} alt="" className="hidden h-24 w-36 shrink-0 rounded-xl object-cover sm:block" />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="space-y-6">
          <Tarjeta>
            <p className="text-sm font-semibold text-noche">Cómo funciona</p>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-gris">
              <li>Escribe: se guarda solo mientras escribes.</li>
              <li>Mira la «Vista previa»: es igual a la web.</li>
              <li>Pulsa «Publicar». En 1 a 2 minutos sale en astrabolivia.org/blog.</li>
            </ol>
            <div className="mt-4">
              <BotonAccion accion={actualizarEnLaWeb} variante="secundario">
                Actualizar la web ahora
              </BotonAccion>
            </div>
          </Tarjeta>

          {admin && personas && (
            <>
              <Tarjeta>
                <p className="text-sm font-semibold text-noche">Quién puede escribir</p>
                <p className="mt-1 text-xs text-gris">Los administradores siempre pueden. Marca a las demás personas.</p>
                <Formulario accion={guardarEditores} className="mt-4">
                  <ul className="max-h-80 space-y-1 overflow-y-auto">
                    {(personas.data ?? []).map((p) => (
                      <li key={p.id}>
                        <label className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-fondo">
                          <input
                            type="checkbox"
                            name="editores"
                            value={p.id}
                            defaultChecked={p.rol === "admin" || elegidos.has(p.id)}
                            disabled={p.rol === "admin"}
                            className="size-4 accent-[#000422]"
                          />
                          <span className="min-w-0 flex-1 truncate text-noche">{nombreDe(p)}</span>
                          {p.rol === "admin" && <span className="text-xs text-gris">admin</span>}
                        </label>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4">
                    <Boton>Guardar</Boton>
                  </div>
                </Formulario>
              </Tarjeta>

              <Tarjeta>
                <p className="text-sm font-semibold text-noche">Actualización de la web</p>
                <p className="mt-1 text-xs text-gris">
                  {hook
                    ? "Conectada: al publicar, la web se vuelve a armar sola."
                    : "Sin conectar: pega aquí el «Deploy Hook» del proyecto astra-web de Vercel (Settings → Git → Deploy Hooks)."}
                </p>
                <Formulario accion={guardarDeployHook} className="mt-3">
                  <label className={etiqueta}>
                    Deploy Hook de Vercel
                    <input
                      name="deploy_hook"
                      type="url"
                      defaultValue={hook ?? ""}
                      placeholder="https://api.vercel.com/v1/integrations/deploy/…"
                      className={campo}
                    />
                  </label>
                  <div className="mt-3">
                    <Boton variante="secundario">Guardar enlace</Boton>
                  </div>
                </Formulario>
              </Tarjeta>
            </>
          )}
        </div>
      </div>
    </>
  );
}
