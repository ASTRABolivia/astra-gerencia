import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SubirArchivo } from "@/components/academy/subir-archivo";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { Seccion, Tarjeta, campo, etiqueta } from "@/components/ui";
import { gestionaCurso, obtenerAcademy } from "@/lib/academy";
import { SELECT_LECCION, TIPOS_LECCION, URL_ACADEMY, idYoutube, urlReproductor, type Leccion, type Recurso } from "@/lib/academy-opciones";
import { agregarEnlace, borrarLeccion, borrarRecurso, editarLeccion, registrarArchivo } from "@/lib/acciones/academy";

export default async function LeccionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await obtenerAcademy();
  const { data } = await supabase
    .from("aca_lecciones")
    .select(`${SELECT_LECCION}, curso:aca_cursos(id, slug, titulo), modulo:aca_modulos(titulo), contenido:aca_lecciones_contenido(texto, youtube_url)`)
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const leccion = data as unknown as Leccion & {
    curso: { id: string; slug: string; titulo: string };
    modulo: { titulo: string };
    contenido: { texto: string; youtube_url: string | null } | null;
  };
  if (!(await gestionaCurso(leccion.curso.id))) redirect(`/academy/cursos/${leccion.curso.id}`);
  const { data: rec } = await supabase.from("aca_recursos").select("id, leccion_id, nombre, archivo_path, enlace").eq("leccion_id", id).order("creado_en");
  const recursos = (rec ?? []) as Recurso[];
  const video = idYoutube(leccion.contenido?.youtube_url);

  return (
    <>
      <Link href={`/academy/cursos/${leccion.curso.id}`} className="text-sm font-semibold text-rojo hover:underline">
        ← {leccion.curso.titulo}
      </Link>
      <div className="mt-3 mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-rojo">{leccion.modulo.titulo}</p>
          <h2 className="titulo-astra mt-1 text-3xl">{leccion.titulo}</h2>
        </div>
        <a href={`${URL_ACADEMY}/cursos/${leccion.curso.slug}/${leccion.id}`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-rojo hover:underline">
          Ver como estudiante ↗
        </a>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Tarjeta className="min-w-0">
          <Formulario accion={editarLeccion.bind(null, leccion.id)} className="flex flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-[1fr_170px_120px]">
              <label className={etiqueta}>
                Título
                <input name="titulo" defaultValue={leccion.titulo} required maxLength={160} className={campo} />
              </label>
              <label className={etiqueta}>
                Tipo
                <select name="tipo" defaultValue={leccion.tipo} className={campo}>
                  {TIPOS_LECCION.map((t) => (
                    <option key={t.clave} value={t.clave}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label className={etiqueta}>
                Minutos
                <input name="duracion_min" type="number" min={0} max={600} defaultValue={leccion.duracion_min ?? ""} className={campo} />
              </label>
            </div>
            <div>
              <label className={etiqueta}>
                Video de YouTube
                <input name="youtube_url" defaultValue={leccion.contenido?.youtube_url ?? ""} placeholder="https://youtu.be/…" className={campo} />
              </label>
              <p className="mt-1.5 text-xs text-gris">
                Súbelo al canal de ASTRA Bolivia como <strong>«No listado»</strong> (así no aparece en el canal ni en búsquedas) y pega aquí el enlace del botón
                «Compartir». El estudiante lo ve dentro de Academy.
              </p>
            </div>
            {video && (
              <div className="aspect-video max-w-xl overflow-hidden rounded-xl bg-noche">
                <iframe src={urlReproductor(video)} title="Vista previa del video" className="h-full w-full" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
              </div>
            )}
            <label className={etiqueta}>
              Texto de la lección{" "}
              <span className="font-normal text-gris">(deja una línea en blanco entre párrafos; «- » al inicio hace una lista y «# » un subtítulo)</span>
              <textarea name="texto" defaultValue={leccion.contenido?.texto ?? ""} rows={12} className={`${campo} leading-relaxed`} />
            </label>
            <label className="flex items-start gap-2.5 text-sm text-noche">
              <input type="checkbox" name="vista_previa" defaultChecked={leccion.vista_previa} className="mt-0.5 size-4 accent-noche" />
              <span>
                <strong>Vista previa:</strong> se puede ver sin inscribirse (sirve para que conozcan el curso).
              </span>
            </label>
            <Boton className="self-start">Guardar lección</Boton>
          </Formulario>
        </Tarjeta>

        <aside className="flex min-w-0 flex-col gap-6">
          <Tarjeta>
            <Seccion className="mb-1">Materiales</Seccion>
            <p className="mb-4 text-xs text-gris">PDF, guías, imágenes o enlaces. Los archivos solo los descargan los inscritos.</p>
            {recursos.length > 0 && (
              <ul className="mb-5 flex flex-col gap-2">
                {recursos.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 rounded-xl bg-fondo px-3.5 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{r.nombre}</span>
                      <span className="text-xs text-gris">{r.enlace ? "Enlace" : "Archivo"}</span>
                    </span>
                    <BotonConfirmar accion={borrarRecurso.bind(null, r.id)} pregunta={`¿Quitar «${r.nombre}»?`}>
                      Quitar
                    </BotonConfirmar>
                  </li>
                ))}
              </ul>
            )}
            <SubirArchivo bucket="academy-materiales" cursoId={leccion.curso.id} maxMb={50} texto="Subir archivo (hasta 50 MB)" alSubir={registrarArchivo.bind(null, leccion.id)} />
            <Formulario accion={agregarEnlace.bind(null, leccion.id)} className="mt-5 flex flex-col gap-3 border-t border-linea pt-5">
              <label className={etiqueta}>
                Nombre del enlace
                <input name="nombre" required placeholder="Ej.: Mapa interactivo de Marte" className={campo} />
              </label>
              <label className={etiqueta}>
                Enlace
                <input name="enlace" type="url" required placeholder="https://…" className={campo} />
              </label>
              <Boton variante="secundario" className="self-start">
                + Agregar enlace
              </Boton>
            </Formulario>
          </Tarjeta>
          <BotonConfirmar accion={borrarLeccion.bind(null, leccion.id, leccion.curso.id)} pregunta={`¿Borrar la lección «${leccion.titulo}» y sus materiales? No se puede deshacer.`}>
            Borrar la lección
          </BotonConfirmar>
        </aside>
      </div>
    </>
  );
}
