"use client";

import Highlight from "@tiptap/extension-highlight";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  actualizarEnLaWeb,
  borrarArticulo,
  despublicarArticulo,
  guardarArticulo,
  publicarArticulo,
} from "@/lib/acciones/blog";
import {
  CATEGORIAS_BLOG,
  SLUG_VALIDO,
  URL_WEB,
  aSlug,
  categoriaBlog,
  minutosDeLectura,
  type ArticuloBlog,
  type CambiosArticulo,
} from "@/lib/blog-opciones";
import { BarraHerramientas } from "./barra-herramientas";
import { Destacado, Figura, SabiasQue } from "./extensiones";
import { subirImagenBlog } from "./subir-imagen";

type Meta = Omit<CambiosArticulo, "contenido_html" | "contenido_json">;
type Guardado = "guardado" | "pendiente" | "guardando" | "error";

/** Alto automático para los textos del título y el subtítulo. */
function ajustarAlto(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

export function EditorArticulo({ articulo, puedeBorrar }: { articulo: ArticuloBlog; puedeBorrar: boolean }) {
  const router = useRouter();
  const [meta, setMeta] = useState<Meta>({
    titulo: articulo.titulo,
    bajada: articulo.bajada,
    categoria: articulo.categoria,
    slug: articulo.slug,
    fecha: articulo.fecha,
    portada_url: articulo.portada_url,
    portada_alt: articulo.portada_alt,
    autor_nombre: articulo.autor_nombre,
    autor_cargo: articulo.autor_cargo,
    autor_foto_url: articulo.autor_foto_url,
    destacado: articulo.destacado,
  });
  const [publicado, setPublicado] = useState(articulo.estado === "publicado");
  // La dirección sigue al título hasta que alguien la cambie a mano o se publique.
  const [slugAuto, setSlugAuto] = useState(articulo.slug.startsWith("borrador-") && articulo.estado !== "publicado");
  const [guardado, setGuardado] = useState<Guardado>("guardado");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ ok?: string; error?: string } | null>(null);
  const [ajustes, setAjustes] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [subiendo, setSubiendo] = useState<null | "imagen" | "portada" | "autor">(null);
  const [ocupado, setOcupado] = useState(false);
  const [minutos, setMinutos] = useState(() => minutosDeLectura(articulo.contenido_html));

  const metaRef = useRef(meta);
  metaRef.current = meta;
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const guardando = useRef<Promise<boolean> | null>(null);
  const otraVez = useRef(false);
  const titulo = useRef<HTMLTextAreaElement>(null);
  const bajada = useRef<HTMLTextAreaElement>(null);
  const archivoImagen = useRef<HTMLInputElement>(null);
  const archivoPortada = useRef<HTMLInputElement>(null);
  const archivoAutor = useRef<HTMLInputElement>(null);

  const subirAlTexto = useRef<(archivos: File[], pos?: number) => void>(() => {});

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false,
        codeBlock: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
      }),
      Highlight,
      Placeholder.configure({ placeholder: "Escribe tu artículo… (puedes pegar o arrastrar imágenes aquí)" }),
      Destacado,
      SabiasQue,
      Figura,
    ],
    // Se abre desde el HTML guardado: es exactamente lo que muestra la web.
    content: articulo.contenido_html || "",
    editorProps: {
      attributes: { class: "cuerpo-blog mx-auto", "aria-label": "Texto del artículo" },
      handlePaste: (_vista, evento) => {
        const archivos = [...(evento.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (!archivos.length) return false;
        subirAlTexto.current(archivos);
        return true;
      },
      handleDrop: (vista, evento, _corte, movido) => {
        if (movido) return false;
        const archivos = [...(evento.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (!archivos.length) return false;
        evento.preventDefault();
        const pos = vista.posAtCoords({ left: evento.clientX, top: evento.clientY })?.pos;
        subirAlTexto.current(archivos, pos);
        return true;
      },
    },
    onUpdate: ({ editor: e }) => {
      setMinutos(minutosDeLectura(e.getHTML()));
      programar();
    },
  });

  /** Guarda ya (si hay algo pendiente). Devuelve si quedó guardado. */
  const guardar = useCallback(async (): Promise<boolean> => {
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = null;
    if (!editor) return false;
    if (guardando.current) {
      otraVez.current = true;
      return guardando.current;
    }
    setGuardado("guardando");
    const tarea = (async () => {
      const r = await guardarArticulo(articulo.id, {
        ...metaRef.current,
        contenido_html: editor.getHTML(),
        // Copia "plana": ProseMirror arma los atributos con Object.create(null) y el envío al
        // servidor los descartaba (se perdían la dirección de las imágenes y el nivel de los subtítulos).
        contenido_json: JSON.parse(JSON.stringify(editor.getJSON())),
      }).catch(() => ({ error: "No se pudo guardar. Revisa tu conexión." }) as const);
      if ("error" in r && r.error) {
        setError(r.error);
        setGuardado("error");
        return false;
      }
      setError(null);
      setGuardado("guardado");
      return true;
    })();
    guardando.current = tarea;
    const ok = await tarea;
    guardando.current = null;
    if (otraVez.current) {
      otraVez.current = false;
      return guardar();
    }
    return ok;
  }, [editor, articulo.id]);

  const guardarRef = useRef(guardar);
  guardarRef.current = guardar;

  /** Guardado automático: 1,2 s después del último cambio. */
  function programar() {
    setGuardado("pendiente");
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => guardarRef.current(), 1200);
  }

  function cambiar<K extends keyof Meta>(clave: K, valor: Meta[K]) {
    setMeta((m) => {
      const nuevo = { ...m, [clave]: valor };
      if (clave === "titulo" && slugAuto) nuevo.slug = aSlug(String(valor)) || m.slug;
      return nuevo;
    });
    programar();
  }

  // Imágenes dentro del texto (botón, pegar o arrastrar).
  subirAlTexto.current = async (archivos: File[], pos?: number) => {
    if (!editor) return;
    setSubiendo("imagen");
    setAviso(null);
    try {
      for (const archivo of archivos) {
        const src = await subirImagenBlog(archivo, `articulos/${articulo.id}`);
        const nodo = { type: "figura", attrs: { src, alt: "", pie: "" } };
        // Sin posición (botón o pegar): debajo del párrafo donde está el cursor, sin borrar texto.
        const { $to } = editor.state.selection;
        const destino = pos ?? ($to.depth > 0 ? $to.after(1) : $to.pos);
        editor.chain().focus().insertContentAt(destino, nodo).run();
        pos = undefined;
      }
    } catch (e) {
      setAviso({ error: (e as Error).message });
    } finally {
      setSubiendo(null);
    }
  };

  async function subirPortada(archivo?: File) {
    if (!archivo) return;
    setSubiendo("portada");
    setAviso(null);
    try {
      cambiar("portada_url", await subirImagenBlog(archivo, `articulos/${articulo.id}`, 2400));
    } catch (e) {
      setAviso({ error: (e as Error).message });
    } finally {
      setSubiendo(null);
      if (archivoPortada.current) archivoPortada.current.value = "";
    }
  }

  async function subirFotoAutor(archivo?: File) {
    if (!archivo) return;
    setSubiendo("autor");
    try {
      cambiar("autor_foto_url", await subirImagenBlog(archivo, `articulos/${articulo.id}`, 400));
    } catch (e) {
      setAviso({ error: (e as Error).message });
    } finally {
      setSubiendo(null);
      if (archivoAutor.current) archivoAutor.current.value = "";
    }
  }

  async function publicar() {
    setOcupado(true);
    setAviso(null);
    const ok = await guardar();
    if (!ok) {
      setOcupado(false);
      setConfirmar(false);
      return;
    }
    const r = await publicarArticulo(articulo.id);
    setOcupado(false);
    setConfirmar(false);
    setAviso(r);
    if (r.ok) {
      setPublicado(true);
      setSlugAuto(false);
      router.refresh();
    }
  }

  async function actualizar() {
    setOcupado(true);
    setAviso(null);
    if (await guardar()) setAviso(await actualizarEnLaWeb());
    setOcupado(false);
  }

  async function despublicar() {
    if (!window.confirm("¿Sacar este artículo de la web? Quedará como borrador.")) return;
    setOcupado(true);
    const r = await despublicarArticulo(articulo.id);
    setOcupado(false);
    setAviso(r);
    if (r.ok) {
      setPublicado(false);
      router.refresh();
    }
  }

  // Ctrl/Cmd + S guarda; avisa antes de salir si falta guardar.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        guardarRef.current();
      }
    };
    const salir = (e: BeforeUnloadEvent) => {
      if (temporizador.current || guardando.current) {
        e.preventDefault();
        guardarRef.current();
      }
    };
    window.addEventListener("keydown", tecla);
    window.addEventListener("beforeunload", salir);
    return () => {
      window.removeEventListener("keydown", tecla);
      window.removeEventListener("beforeunload", salir);
    };
  }, []);

  useEffect(() => {
    ajustarAlto(titulo.current);
    ajustarAlto(bajada.current);
  }, [meta.titulo, meta.bajada]);

  const cat = categoriaBlog(meta.categoria);
  const slugBien = SLUG_VALIDO.test(meta.slug) && !meta.slug.includes("volver");
  const textoGuardado = {
    guardado: "Guardado",
    pendiente: "Cambios sin guardar…",
    guardando: "Guardando…",
    error: "No se guardó",
  }[guardado];
  const iniciales = (meta.autor_nombre || "A").split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="-mx-4 -my-7 min-h-screen bg-white sm:-mx-6 lg:-mx-12 lg:-my-12">
      {/* Barra superior */}
      <div className="z-20 flex flex-wrap items-center gap-2 border-b border-[#e5e9f0] bg-white/95 px-4 py-2.5 backdrop-blur sm:px-6 lg:sticky lg:top-0">
        <Link href="/blog" className="mr-1 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900">
          ← Publicaciones
        </Link>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${publicado ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}
        >
          {publicado ? "Publicado" : "Borrador"}
        </span>
        <span className={`text-xs ${guardado === "error" ? "font-semibold text-red-700" : "text-slate-400"}`} role="status">
          {textoGuardado}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <a
            href={`/gerencia/vista-previa-blog/${articulo.id}`}
            target="_blank"
            rel="noopener"
            onClick={() => guardar()}
            className="rounded-xl px-3 py-2 text-sm font-semibold whitespace-nowrap text-slate-600 hover:bg-slate-100"
          >
            Vista previa
          </a>
          <button
            type="button"
            onClick={() => setAjustes((a) => !a)}
            aria-expanded={ajustes}
            className={`rounded-xl px-3 py-2 text-sm font-semibold ${ajustes ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
          >
            Ajustes
          </button>
          {publicado ? (
            <button
              type="button"
              disabled={ocupado}
              onClick={actualizar}
              className="rounded-xl bg-[#2F6FEB] px-4 py-2 text-sm font-semibold whitespace-nowrap text-white hover:bg-[#2256c2] disabled:opacity-60"
            >
              {ocupado ? "Un momento…" : "Actualizar en la web"}
            </button>
          ) : (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => setConfirmar(true)}
              className="rounded-xl bg-[#2F6FEB] px-4 py-2 text-sm font-semibold whitespace-nowrap text-white hover:bg-[#2256c2] disabled:opacity-60"
            >
              Publicar
            </button>
          )}
        </div>
        {/* Barra de formato */}
        {editor && (
          <div className="-mx-4 mt-1 w-[calc(100%+2rem)] border-t border-[#eef1f5] sm:-mx-6 sm:w-[calc(100%+3rem)]">
            <div className="mx-auto max-w-[900px]">
              <BarraHerramientas editor={editor} onImagen={() => archivoImagen.current?.click()} subiendo={subiendo === "imagen"} />
            </div>
          </div>
        )}
      </div>

      {(error || aviso) && (
        <div className="mx-auto max-w-[740px] px-4 pt-5">
          {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
          {aviso?.error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{aviso.error}</p>}
          {aviso?.ok && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{aviso.ok}</p>}
        </div>
      )}

      <div className="flex">
        <article className="min-w-0 flex-1 px-4 pt-10 pb-32 sm:px-8">
          <div className="mx-auto max-w-[740px]">
            {/* Portada */}
            <input ref={archivoPortada} type="file" accept="image/*" className="hidden" onChange={(e) => subirPortada(e.target.files?.[0])} />
            {meta.portada_url ? (
              <div className="group relative mb-8">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={meta.portada_url} alt={meta.portada_alt} className="aspect-[21/9] w-full rounded-[24px] object-cover" />
                <div className="absolute top-3 right-3 flex gap-2 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                  <button
                    type="button"
                    onClick={() => archivoPortada.current?.click()}
                    className="rounded-lg bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow"
                  >
                    {subiendo === "portada" ? "Subiendo…" : "Cambiar portada"}
                  </button>
                  <button
                    type="button"
                    onClick={() => cambiar("portada_url", null)}
                    className="rounded-lg bg-white/95 px-3 py-1.5 text-xs font-semibold text-red-700 shadow"
                  >
                    Quitar
                  </button>
                </div>
                <input
                  value={meta.portada_alt}
                  onChange={(e) => cambiar("portada_alt", e.target.value)}
                  placeholder="Describe la portada (para quien no ve la imagen y para Google)"
                  className="mt-2 w-full border-0 bg-transparent text-center text-sm text-slate-500 outline-none placeholder:text-slate-400"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => archivoPortada.current?.click()}
                className="mb-8 flex aspect-[21/9] w-full flex-col items-center justify-center gap-1 rounded-[24px] border-2 border-dashed border-[#d8dee8] text-slate-500 transition hover:border-[#2F6FEB] hover:bg-[#f6f9ff] hover:text-[#2256c2]"
              >
                <span className="text-sm font-semibold">{subiendo === "portada" ? "Subiendo portada…" : "+ Añadir portada"}</span>
                <span className="text-xs">Horizontal, idealmente de 2000 px de ancho</span>
              </button>
            )}

            {/* Proyecto (categoría) */}
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Proyecto">
              {CATEGORIAS_BLOG.map((c) => {
                const activa = meta.categoria === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={activa}
                    onClick={() => cambiar("categoria", c.id)}
                    className={`rounded-md px-2 py-1 font-[family-name:var(--font-blog-mono)] text-[10.5px] font-semibold tracking-[0.1em] uppercase transition ${
                      activa ? "ring-2 ring-offset-1" : "opacity-55 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: c.fondo, color: c.texto, ...(activa ? { ["--tw-ring-color" as string]: c.texto } : {}) }}
                  >
                    {c.etiqueta}
                  </button>
                );
              })}
            </div>

            {/* Título y subtítulo */}
            <textarea
              ref={titulo}
              rows={1}
              value={meta.titulo}
              onChange={(e) => cambiar("titulo", e.target.value.replace(/\n/g, " "))}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), bajada.current?.focus())}
              placeholder="Título"
              aria-label="Título"
              className="mt-5 w-full resize-none overflow-hidden border-0 bg-transparent p-0 font-[family-name:var(--font-blog-titulo)] text-[2.4rem] leading-[1.1] font-bold tracking-tight text-[#0b1220] outline-none placeholder:text-slate-300 sm:text-[2.8rem]"
            />
            <textarea
              ref={bajada}
              rows={1}
              value={meta.bajada}
              onChange={(e) => cambiar("bajada", e.target.value.replace(/\n/g, " "))}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), editor?.commands.focus("start"))}
              placeholder="Añade un subtítulo (es el resumen que se ve en el blog y en Google)…"
              aria-label="Subtítulo"
              className="mt-3 w-full resize-none overflow-hidden border-0 bg-transparent p-0 font-[family-name:var(--font-blog-texto)] text-xl leading-snug text-slate-500 outline-none placeholder:text-slate-300"
            />

            {/* Firma */}
            <div className="mt-6 flex items-center gap-3 border-y border-[#eef1f5] py-4">
              <input ref={archivoAutor} type="file" accept="image/*" className="hidden" onChange={(e) => subirFotoAutor(e.target.files?.[0])} />
              <button
                type="button"
                onClick={() => archivoAutor.current?.click()}
                title="Cambiar la foto del autor"
                className="relative size-11 shrink-0 overflow-hidden rounded-full bg-[#05070d] text-xs font-semibold text-white ring-1 ring-slate-200"
              >
                {meta.autor_foto_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={meta.autor_foto_url} alt="" className="size-full object-cover" />
                ) : (
                  <span>{subiendo === "autor" ? "…" : iniciales}</span>
                )}
              </button>
              <div className="min-w-0 flex-1 text-sm">
                <input
                  value={meta.autor_nombre}
                  onChange={(e) => cambiar("autor_nombre", e.target.value)}
                  placeholder="Nombre del autor (vacío = Equipo ASTRA)"
                  aria-label="Autor"
                  className="w-full border-0 bg-transparent p-0 font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400"
                />
                <div className="flex flex-wrap items-center gap-x-1.5 text-slate-500">
                  <input
                    value={meta.autor_cargo}
                    onChange={(e) => cambiar("autor_cargo", e.target.value)}
                    placeholder="Cargo (opcional)"
                    aria-label="Cargo del autor"
                    className="w-40 border-0 bg-transparent p-0 outline-none placeholder:text-slate-400"
                  />
                  <span>·</span>
                  <input
                    type="date"
                    value={meta.fecha}
                    onChange={(e) => e.target.value && cambiar("fecha", e.target.value)}
                    aria-label="Fecha del artículo"
                    className="border-0 bg-transparent p-0 text-slate-500 outline-none"
                  />
                  <span>· {minutos} min de lectura</span>
                </div>
              </div>
            </div>

            {/* Texto */}
            <input
              ref={archivoImagen}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const archivos = [...(e.target.files ?? [])];
                e.target.value = "";
                if (archivos.length) subirAlTexto.current(archivos);
              }}
            />
            <div className="mt-8">{editor ? <EditorContent editor={editor} /> : <p className="text-slate-400">Cargando el editor…</p>}</div>
          </div>
        </article>

        {/* Ajustes */}
        {ajustes && (
          <aside className="fixed inset-y-0 right-0 z-30 w-full max-w-sm overflow-y-auto border-l border-[#e5e9f0] bg-white p-6 shadow-2xl lg:sticky lg:top-[108px] lg:h-[calc(100vh-108px)] lg:shadow-none">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Ajustes del artículo</h2>
              <button type="button" onClick={() => setAjustes(false)} className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100">
                Cerrar
              </button>
            </div>

            <label className="mt-6 block text-sm font-medium text-slate-900">
              Dirección en la web
              <div className={`mt-1.5 flex rounded-xl border text-sm ${slugBien ? "border-[#e5e9f0]" : "border-red-400"}`}>
                <span className="shrink-0 rounded-l-xl bg-slate-50 px-2.5 py-2 text-slate-500">/blog/</span>
                <input
                  value={meta.slug}
                  onChange={(e) => {
                    setSlugAuto(false);
                    cambiar("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"));
                  }}
                  disabled={publicado}
                  className="min-w-0 flex-1 rounded-r-xl px-2.5 py-2 outline-none disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>
              <span className="mt-1 block text-xs font-normal text-slate-500">
                {publicado
                  ? "Ya está publicado: la dirección no se cambia para no romper los enlaces compartidos."
                  : "Solo minúsculas, números y guiones. Se arma sola con el título."}
              </span>
            </label>

            <label className="mt-5 flex items-start gap-3 text-sm text-slate-900">
              <input
                type="checkbox"
                checked={meta.destacado}
                onChange={(e) => cambiar("destacado", e.target.checked)}
                className="mt-0.5 size-4 accent-[#2F6FEB]"
              />
              <span>
                <span className="font-medium">Artículo destacado</span>
                <span className="block text-xs text-slate-500">Sale grande arriba del blog. Solo puede haber uno: al marcarlo, se desmarca el anterior.</span>
              </span>
            </label>

            <div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm">
              <p className="font-medium text-slate-900">Proyecto</p>
              <p className="mt-1 text-slate-500">
                <span className="rounded-md px-1.5 py-0.5 text-xs font-semibold" style={{ background: cat.fondo, color: cat.texto }}>
                  {cat.etiqueta}
                </span>{" "}
                {cat.descripcion}. Se cambia con las etiquetas de colores sobre el título.
              </p>
            </div>

            <div className="mt-5 text-sm">
              <p className="font-medium text-slate-900">Foto del autor</p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => archivoAutor.current?.click()}
                  className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:ring-[#2F6FEB]"
                >
                  {subiendo === "autor" ? "Subiendo…" : meta.autor_foto_url ? "Cambiar foto" : "Subir foto"}
                </button>
                {meta.autor_foto_url && (
                  <button type="button" onClick={() => cambiar("autor_foto_url", null)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-500 hover:text-red-700">
                    Quitar (usar el logo de ASTRA)
                  </button>
                )}
              </div>
            </div>

            {publicado && (
              <div className="mt-6 border-t border-slate-100 pt-5 text-sm">
                <a href={`${URL_WEB}/blog/${meta.slug}`} target="_blank" rel="noopener" className="font-semibold text-[#2256c2] hover:underline">
                  Ver en astrabolivia.org →
                </a>
                <button type="button" onClick={despublicar} disabled={ocupado} className="mt-3 block font-semibold text-slate-600 hover:text-red-700">
                  Sacar de la web (volver a borrador)
                </button>
              </div>
            )}

            {puedeBorrar && (
              <form
                action={borrarArticulo.bind(null, articulo.id)}
                onSubmit={(e) => {
                  if (!window.confirm("¿Borrar este artículo y sus imágenes? No se puede deshacer.")) e.preventDefault();
                }}
                className="mt-6 border-t border-slate-100 pt-5"
              >
                <button className="text-sm font-semibold text-red-700 hover:underline">Borrar artículo</button>
              </form>
            )}
          </aside>
        )}
      </div>

      {/* Confirmar publicación */}
      {confirmar && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true" aria-labelledby="titulo-publicar">
          <div className="w-full max-w-md rounded-[24px] bg-white p-6 shadow-2xl">
            <h2 id="titulo-publicar" className="text-lg font-semibold text-slate-900">
              ¿Publicar en astrabolivia.org?
            </h2>
            <dl className="mt-4 space-y-2 text-sm">
              <div>
                <dt className="text-slate-500">Título</dt>
                <dd className="font-medium text-slate-900">{meta.titulo || <span className="text-red-700">Falta el título</span>}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Resumen</dt>
                <dd className="text-slate-900">{meta.bajada || <span className="text-red-700">Falta el subtítulo</span>}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Dirección</dt>
                <dd className="break-all text-slate-900">astrabolivia.org/blog/{meta.slug}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Proyecto</dt>
                <dd className="text-slate-900">{cat.etiqueta}</dd>
              </div>
            </dl>
            {!meta.portada_url && <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">No tiene portada: en la web se verá el color del proyecto.</p>}
            <p className="mt-4 text-xs text-slate-500">La dirección ya no se podrá cambiar. La web se actualiza en 1 a 2 minutos.</p>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmar(false)} className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">
                Todavía no
              </button>
              <button
                type="button"
                onClick={publicar}
                disabled={ocupado || !meta.titulo.trim() || !meta.bajada.trim() || !slugBien}
                className="rounded-xl bg-[#2F6FEB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2256c2] disabled:opacity-50"
              >
                {ocupado ? "Publicando…" : "Publicar ahora"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
