import Link from "next/link";
import { notFound } from "next/navigation";
import { CamposCurso } from "@/components/academy/campos-curso";
import { Portada } from "@/components/academy/portada";
import { SubirArchivo } from "@/components/academy/subir-archivo";
import { Boton, BotonAccion, BotonConfirmar, Formulario } from "@/components/formulario";
import { Barra, Seccion, Tarjeta, campo, etiqueta } from "@/components/ui";
import { obtenerAcademy } from "@/lib/academy";
import {
  SELECT_TEMARIO,
  TIPOS_LECCION,
  URL_ACADEMY,
  estadoCurso,
  idYoutube,
  ordenarTemario,
  textoTipo,
  type CursoConTemario,
  type EstadoCurso,
} from "@/lib/academy-opciones";
import {
  borrarCurso,
  borrarModulo,
  cambiarEstadoCurso,
  crearLeccion,
  crearModulo,
  editarCurso,
  fijarPortada,
  moverLeccion,
  moverModulo,
  quitarDocente,
  renombrarModulo,
  sumarDocente,
} from "@/lib/acciones/academy";
import { fecha, nombreDe } from "@/lib/formato";

const chico = "[&_button]:!px-3 [&_button]:!py-1.5 [&_button]:text-xs";

export default async function CursoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, perfil, jefe, academy } = await obtenerAcademy();

  const [{ data }, { data: docData }, { data: contenidos }] = await Promise.all([
    supabase.from("aca_cursos").select(SELECT_TEMARIO).eq("id", id).maybeSingle(),
    supabase.from("aca_curso_docentes").select("perfil_id, persona:perfiles(nombre, email)").eq("curso_id", id),
    supabase.from("aca_lecciones_contenido").select("leccion_id, youtube_url").eq("curso_id", id),
  ]);
  if (!data) notFound();
  const curso = ordenarTemario(data as unknown as CursoConTemario);
  const docentes = (docData ?? []) as unknown as { perfil_id: string; persona: { nombre: string; email: string } | null }[];
  const gestiona = jefe || docentes.some((d) => d.perfil_id === perfil.id);
  const conVideo = new Set((contenidos ?? []).filter((c) => idYoutube(c.youtube_url)).map((c) => c.leccion_id as string));
  const lecciones = curso.modulos.flatMap((m) => m.lecciones);
  const e = estadoCurso(curso.estado);
  const verComoEstudiante = `${URL_ACADEMY}/cursos/${curso.slug}`;

  // Inscritos con su avance (la base solo los muestra a quien gestiona el curso).
  const [{ data: avData }, { data: iniData }, { data: miembros }, { data: admins }] = await Promise.all([
    gestiona ? supabase.from("aca_avance").select("estudiante_id, inscrito_en, completado_en, lecciones, completadas").eq("curso_id", id).order("inscrito_en", { ascending: false }) : Promise.resolve({ data: [] }),
    supabase.from("iniciativas").select("id, nombre").eq("area_id", academy.id).eq("tipo", "curso").order("nombre"),
    jefe ? supabase.from("miembros_area").select("persona:perfiles!inner(id, nombre, email, activo)").eq("area_id", academy.id).eq("persona.activo", true) : Promise.resolve({ data: [] }),
    jefe ? supabase.from("perfiles").select("id, nombre, email").eq("rol", "admin").eq("activo", true) : Promise.resolve({ data: [] }),
  ]);
  const avance = (avData ?? []) as { estudiante_id: string; inscrito_en: string; completado_en: string | null; lecciones: number; completadas: number }[];
  const { data: alumnosData } = avance.length
    ? await supabase.from("aca_estudiantes").select("id, nombre, email, ciudad").in("id", avance.map((a) => a.estudiante_id))
    : { data: [] };
  const alumnos = new Map((alumnosData ?? []).map((a) => [a.id as string, a as { id: string; nombre: string; email: string; ciudad: string | null }]));
  const candidatos = new Map<string, { id: string; nombre: string; email: string }>();
  for (const m of (miembros ?? []) as unknown as { persona: { id: string; nombre: string; email: string } }[]) candidatos.set(m.persona.id, m.persona);
  for (const a of (admins ?? []) as { id: string; nombre: string; email: string }[]) candidatos.set(a.id, a);
  for (const d of docentes) candidatos.delete(d.perfil_id);

  // Botones de estado según quién eres (la base vuelve a comprobarlo).
  const acciones: { estado: EstadoCurso; texto: string; variante: "primario" | "secundario" }[] = [];
  if (gestiona) {
    if (curso.estado === "borrador") acciones.push(jefe ? { estado: "publicado", texto: "Publicar curso", variante: "primario" } : { estado: "revision", texto: "Enviar a revisión", variante: "primario" });
    if (curso.estado === "revision") {
      if (jefe) acciones.push({ estado: "publicado", texto: "Aprobar y publicar", variante: "primario" });
      acciones.push({ estado: "borrador", texto: "Volver a borrador", variante: "secundario" });
    }
    if (jefe && curso.estado === "publicado") acciones.push({ estado: "archivado", texto: "Archivar", variante: "secundario" }, { estado: "borrador", texto: "Pasar a borrador", variante: "secundario" });
    if (jefe && curso.estado === "archivado") acciones.push({ estado: "publicado", texto: "Volver a publicar", variante: "primario" });
  }

  return (
    <>
      <Link href="/academy" className="text-sm font-semibold text-rojo hover:underline">
        ← Cursos en línea
      </Link>
      <div className="mt-3 mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${e.clase}`}>{e.nombre}</span>
          <span className="ml-2 text-xs text-gris">{e.detalle}</span>
          <h2 className="titulo-astra mt-3 text-3xl">{curso.titulo}</h2>
          <p className="mt-2 text-sm text-gris">
            {lecciones.length} lecciones · {avance.length || "—"} inscritos ·{" "}
            <a href={verComoEstudiante} target="_blank" rel="noreferrer" className="font-semibold text-rojo hover:underline">
              Ver como estudiante ↗
            </a>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {acciones.map((a) => (
            <BotonAccion key={a.estado + a.texto} accion={cambiarEstadoCurso.bind(null, curso.id, a.estado)} variante={a.variante}>
              {a.texto}
            </BotonAccion>
          ))}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* Temario */}
        <section className="min-w-0" aria-labelledby="temario">
          <Seccion className="mb-4">
            <span id="temario">Temario</span>
          </Seccion>
          {curso.modulos.length === 0 && (
            <p className="mb-4 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-gris">
              El curso aún no tiene módulos. {gestiona && "Agrega el primero aquí abajo: un módulo agrupa varias lecciones."}
            </p>
          )}
          <ol className="flex flex-col gap-4">
            {curso.modulos.map((m, mi) => (
              <li key={m.id} className="overflow-hidden rounded-2xl bg-white ring-1 ring-linea">
                <div className="flex flex-wrap items-center gap-2 bg-noche px-4 py-3">
                  <span className="text-sm font-semibold text-dorado">Módulo {mi + 1}</span>
                  {gestiona ? (
                    <>
                      <Formulario accion={renombrarModulo.bind(null, m.id)} className="flex min-w-[12rem] flex-1 items-center gap-2">
                        <label className="sr-only" htmlFor={`m-${m.id}`}>
                          Nombre del módulo {mi + 1}
                        </label>
                        <input id={`m-${m.id}`} name="titulo" defaultValue={m.titulo} className="min-w-0 flex-1 rounded-lg border-0 bg-white/10 px-3 py-2 text-sm text-white focus:ring-2 focus:ring-dorado focus:outline-none" />
                        <button className="rounded-full px-3 py-2 text-xs font-semibold text-dorado hover:bg-white/10">Guardar</button>
                      </Formulario>
                      <div className="flex gap-1">
                        <BotonAccion accion={moverModulo.bind(null, m.id, -1)} variante="secundario" className={chico}>
                          ↑
                        </BotonAccion>
                        <BotonAccion accion={moverModulo.bind(null, m.id, 1)} variante="secundario" className={chico}>
                          ↓
                        </BotonAccion>
                        <BotonConfirmar accion={borrarModulo.bind(null, m.id)} pregunta={`¿Borrar el módulo «${m.titulo}» con sus ${m.lecciones.length} lecciones y materiales? No se puede deshacer.`}>
                          Borrar
                        </BotonConfirmar>
                      </div>
                    </>
                  ) : (
                    <span className="text-sm font-medium text-white">{m.titulo}</span>
                  )}
                </div>
                <ul className="divide-y divide-linea">
                  {m.lecciones.map((l, li) => (
                    <li key={l.id} className="flex items-center gap-3 px-4 py-2">
                      <span className="w-6 text-center text-xs font-bold tabular-nums text-gris">{li + 1}</span>
                      {gestiona ? (
                        <Link href={`/academy/lecciones/${l.id}`} className="min-w-0 flex-1 py-1.5 text-sm font-medium text-noche hover:text-rojo">
                          {l.titulo}
                          <span className="ml-2 text-xs font-normal text-gris">
                            {textoTipo(l.tipo)}
                            {l.duracion_min ? ` · ${l.duracion_min} min` : ""}
                            {l.tipo === "video" && !conVideo.has(l.id) && <span className="text-rojo"> · falta el video</span>}
                            {l.vista_previa && " · vista previa"}
                          </span>
                        </Link>
                      ) : (
                        <span className="min-w-0 flex-1 py-1.5 text-sm text-noche">{l.titulo}</span>
                      )}
                      {gestiona && (
                        <div className="flex gap-1">
                          <BotonAccion accion={moverLeccion.bind(null, l.id, -1)} variante="secundario" className={chico}>
                            ↑
                          </BotonAccion>
                          <BotonAccion accion={moverLeccion.bind(null, l.id, 1)} variante="secundario" className={chico}>
                            ↓
                          </BotonAccion>
                        </div>
                      )}
                    </li>
                  ))}
                  {gestiona && (
                    <li className="bg-fondo/60 px-4 py-3">
                      <Formulario accion={crearLeccion.bind(null, m.id)} className="flex flex-wrap items-center gap-2">
                        <label className="sr-only" htmlFor={`l-${m.id}`}>
                          Título de la nueva lección
                        </label>
                        <input id={`l-${m.id}`} name="titulo" required placeholder="Título de la nueva lección" className="min-w-0 flex-[1_1_220px] rounded-xl border-0 bg-white px-3.5 py-2 text-sm ring-1 ring-linea focus:ring-2 focus:ring-noche focus:outline-none" />
                        <label className="sr-only" htmlFor={`t-${m.id}`}>
                          Tipo
                        </label>
                        <select id={`t-${m.id}`} name="tipo" className="rounded-xl border-0 bg-white px-3 py-2 text-sm ring-1 ring-linea">
                          {TIPOS_LECCION.map((t) => (
                            <option key={t.clave} value={t.clave}>
                              {t.nombre}
                            </option>
                          ))}
                        </select>
                        <Boton variante="secundario">+ Lección</Boton>
                      </Formulario>
                    </li>
                  )}
                </ul>
              </li>
            ))}
          </ol>
          {gestiona && (
            <Tarjeta className="mt-4 !p-5">
              <Formulario accion={crearModulo.bind(null, curso.id)} className="flex flex-wrap items-end gap-3">
                <label className={`${etiqueta} min-w-0 flex-[1_1_260px]`}>
                  {curso.modulos.length ? "Nuevo módulo" : "Primer módulo"}
                  <input name="titulo" required placeholder="Ej.: Conociendo Marte" className={campo} />
                </label>
                <Boton>+ Agregar módulo</Boton>
              </Formulario>
            </Tarjeta>
          )}

          {gestiona && (
            <section className="mt-10">
              <Seccion className="mb-4">Estudiantes inscritos ({avance.length})</Seccion>
              {avance.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-gris">
                  {curso.estado === "publicado" ? "Aún nadie se inscribió." : "Cuando el curso esté publicado, aquí verás a quienes se inscriban y su avance."}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-linea">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-linea text-xs uppercase tracking-wide text-gris">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Estudiante</th>
                        <th className="px-4 py-3 font-semibold">Inscrito</th>
                        <th className="w-48 px-4 py-3 font-semibold">Avance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-linea">
                      {avance.map((a) => {
                        const al = alumnos.get(a.estudiante_id);
                        const pct = a.lecciones ? Math.round((a.completadas / a.lecciones) * 100) : 0;
                        return (
                          <tr key={a.estudiante_id}>
                            <td className="px-4 py-3">
                              <p className="font-medium text-noche">{al ? nombreDe(al) : "Estudiante"}</p>
                              <p className="text-xs text-gris">
                                {al?.email}
                                {al?.ciudad ? ` · ${al.ciudad}` : ""}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-gris">{fecha(a.inscrito_en.slice(0, 10))}</td>
                            <td className="px-4 py-3">
                              {a.completado_en ? <span className="text-xs font-semibold text-emerald-700">✓ Completó el curso</span> : <Barra valor={pct} />}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </section>

        {/* Datos del curso */}
        <aside className="flex min-w-0 flex-col gap-6">
          <Tarjeta>
            <Seccion className="mb-4">Portada</Seccion>
            <div className="overflow-hidden rounded-xl">
              <Portada curso={curso} className="aspect-[16/9] h-auto" />
            </div>
            {gestiona && (
              <>
                <p className="mt-3 text-xs text-gris">Si no subes una foto, se dibuja un planeta con el color del tema. JPG, PNG o WebP, hasta 5 MB, horizontal.</p>
                <div className="mt-3 flex flex-wrap items-start gap-2">
                  <SubirArchivo bucket="academy-portadas" cursoId={curso.id} aceptar="image/jpeg,image/png,image/webp" maxMb={5} texto={curso.portada_path ? "Cambiar foto" : "Subir foto"} alSubir={fijarPortada.bind(null, curso.id)} />
                  {curso.portada_path && (
                    <BotonAccion accion={fijarPortada.bind(null, curso.id, null)} variante="peligro">
                      Quitar foto
                    </BotonAccion>
                  )}
                </div>
              </>
            )}
          </Tarjeta>

          {gestiona && (
            <Tarjeta>
              <Seccion className="mb-4">Datos del curso</Seccion>
              <Formulario accion={editarCurso.bind(null, curso.id)} className="flex flex-col gap-4">
                <CamposCurso curso={curso} iniciativas={iniData ?? []} />
                <label className={etiqueta}>
                  Dirección <span className="font-normal text-gris">(astrabolivia.org/academy/cursos/…)</span>
                  <input name="slug" defaultValue={curso.slug} required className={campo} />
                </label>
                {jefe && (
                  <label className="flex items-center gap-2.5 text-sm text-noche">
                    <input type="checkbox" name="destacado" defaultChecked={curso.destacado} className="size-4 accent-noche" />
                    Destacado: se muestra primero en el catálogo
                  </label>
                )}
                <Boton className="self-start">Guardar datos</Boton>
              </Formulario>
            </Tarjeta>
          )}

          <Tarjeta>
            <Seccion className="mb-3">Docentes</Seccion>
            <ul className="flex flex-col gap-2 text-sm">
              {docentes.map((d) => (
                <li key={d.perfil_id} className="flex items-center justify-between gap-3">
                  <span>{d.persona ? nombreDe(d.persona) : "Docente"}</span>
                  {jefe && docentes.length > 1 && (
                    <BotonConfirmar accion={quitarDocente.bind(null, curso.id, d.perfil_id)} pregunta="¿Quitar a esta persona como docente del curso?">
                      Quitar
                    </BotonConfirmar>
                  )}
                </li>
              ))}
              {docentes.length === 0 && <li className="text-gris">Sin docentes.</li>}
            </ul>
            {jefe && candidatos.size > 0 && (
              <Formulario accion={sumarDocente.bind(null, curso.id)} className="mt-4 flex flex-wrap items-end gap-2">
                <label className={`${etiqueta} min-w-0 flex-[1_1_200px]`}>
                  Sumar docente
                  <select name="perfil_id" required defaultValue="" className={campo}>
                    <option value="" disabled>
                      Elige del área Academy…
                    </option>
                    {[...candidatos.values()].map((p) => (
                      <option key={p.id} value={p.id}>
                        {nombreDe(p)}
                      </option>
                    ))}
                  </select>
                </label>
                <Boton variante="secundario">Sumar</Boton>
              </Formulario>
            )}
            {jefe && <p className="mt-3 text-xs text-gris">Los docentes editan el curso mientras sigan en el área Academy.</p>}
          </Tarjeta>

          {gestiona && (jefe || curso.estado === "borrador" || curso.estado === "revision") && (
            <BotonConfirmar accion={borrarCurso.bind(null, curso.id)} pregunta={`¿Borrar el curso «${curso.titulo}» con todo su temario, materiales, inscripciones y avances? No se puede deshacer.`}>
              Borrar el curso
            </BotonConfirmar>
          )}
        </aside>
      </div>
    </>
  );
}
