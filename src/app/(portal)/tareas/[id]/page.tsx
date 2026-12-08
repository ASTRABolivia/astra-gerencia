import Link from "next/link";
import { notFound } from "next/navigation";
import { CamposTarea } from "@/components/campos-tarea";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { Avatar, Barra, FechaEntrega, InsigniaEstado, InsigniaPrioridad, Tarjeta, campo, etiqueta } from "@/components/ui";
import { SubirArchivos } from "@/components/subir-archivos";
import { actualizarAvance, agregarNota, borrarNota, borrarTarea, editarTarea } from "@/lib/acciones/tareas";
import { agregarEnlace, borrarAdjunto, borrarEnlace } from "@/lib/acciones/archivos";
import { ESTADOS, fecha, fechaHora, nombreDe, puedeGestionar } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteAdmin } from "@/lib/supabase/server";
import { BUCKET_ADJUNTOS, SELECT_TAREA, type Adjunto, type Enlace, type Nota, type PersonaResumen, type Tarea } from "@/lib/tipos";

const AUTOR = "autor:perfiles(id, nombre, email)";

function sitio(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export default async function TareaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, perfil } = await obtenerSesion();

  const { data } = await supabase.from("tareas").select(SELECT_TAREA).eq("id", id).maybeSingle();
  if (!data) notFound();
  const tarea = data as unknown as Tarea;

  const gestiona = puedeGestionar(perfil, tarea);
  const esResponsable = tarea.responsable_id === perfil.id;

  const [{ data: notasData }, { data: areas }, { data: personas }, { data: adjData }, { data: enlData }] = await Promise.all([
    supabase.from("notas").select(`id, tarea_id, autor_id, texto, creado_en, ${AUTOR}`).eq("tarea_id", id).order("creado_en"),
    gestiona ? supabase.from("areas").select("id, nombre").order("nombre") : Promise.resolve({ data: [] }),
    gestiona ? supabase.from("perfiles").select("id, nombre, email").eq("activo", true).order("nombre") : Promise.resolve({ data: [] }),
    supabase.from("adjuntos").select(`id, tarea_id, autor_id, ruta, nombre, tipo, tamano, creado_en, ${AUTOR}`).eq("tarea_id", id).order("creado_en"),
    supabase.from("enlaces").select(`id, tarea_id, autor_id, url, titulo, creado_en, ${AUTOR}`).eq("tarea_id", id).order("creado_en"),
  ]);
  const notas = (notasData ?? []) as unknown as Nota[];
  const enlaces = (enlData ?? []) as unknown as Enlace[];
  const adjuntos = (adjData ?? []) as unknown as Adjunto[];
  // Links temporales (1 hora) para ver los archivos del bucket privado.
  if (adjuntos.length) {
    const { data: firmadas } = await crearClienteAdmin()
      .storage.from(BUCKET_ADJUNTOS)
      .createSignedUrls(adjuntos.map((a) => a.ruta), 3600);
    const porRuta = new Map((firmadas ?? []).map((f) => [f.path, f.signedUrl]));
    adjuntos.forEach((a) => (a.url = porRuta.get(a.ruta) ?? null));
  }
  const puedeBorrar = (autorId: string | null) => gestiona || autorId === perfil.id;

  const datos = [
    { k: "Responsable", v: <span className="flex items-center gap-2"><Avatar persona={tarea.responsable} />{nombreDe(tarea.responsable)}</span> },
    { k: "Área", v: tarea.area?.nombre },
    { k: "Inicio", v: fecha(tarea.fecha_inicio) },
    { k: "Entrega", v: <FechaEntrega tarea={tarea} /> },
    { k: "Prioridad", v: <InsigniaPrioridad prioridad={tarea.prioridad} /> },
    { k: "Creada por", v: `${nombreDe(tarea.creador)} · ${fecha(tarea.creado_en)}` },
  ];

  return (
    <>
      <Link href="/tareas" className="text-sm font-medium text-rojo hover:underline">← Tareas</Link>
      <div className="mt-4 mb-8 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="titulo-astra text-3xl leading-tight">{tarea.titulo}</h1>
          <div className="mt-2 flex items-center gap-3">
            <InsigniaEstado estado={tarea.estado} />
            <span className="text-xs text-gris">Actualizada {fechaHora(tarea.actualizado_en)}</span>
          </div>
        </div>
        {gestiona && (
          <BotonConfirmar accion={borrarTarea.bind(null, tarea.id)} pregunta="¿Borrar esta tarea con sus notas, fotos, videos y links? No se puede deshacer.">
            Borrar tarea
          </BotonConfirmar>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <Tarjeta>
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {datos.map((d) => (
                <div key={d.k}>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-rojo">{d.k}</dt>
                  <dd className="mt-1 text-sm text-noche">{d.v}</dd>
                </div>
              ))}
            </dl>
            {tarea.descripcion && (
              <div className="mt-5 border-t border-linea pt-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-rojo">Detalle</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-noche">{tarea.descripcion}</p>
              </div>
            )}
          </Tarjeta>

          <Tarjeta>
            <h2 className="titulo-astra mb-5 text-sm tracking-wide">Fotos y videos</h2>
            {adjuntos.length === 0 && <p className="mb-4 text-sm text-gris">Aún no hay archivos.</p>}
            {adjuntos.length > 0 && (
              <ul className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {adjuntos.map((a) => (
                  <li key={a.id} className={a.tipo.startsWith("video/") ? "col-span-2 sm:col-span-3" : ""}>
                    {!a.url ? (
                      <div className="flex aspect-square items-center justify-center rounded-xl bg-fondo text-xs text-gris">No disponible</div>
                    ) : a.tipo.startsWith("video/") ? (
                      <video src={a.url} controls preload="metadata" playsInline className="w-full rounded-xl bg-noche" />
                    ) : (
                      <a href={a.url} target="_blank" rel="noopener noreferrer" title="Ver en grande">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={a.url} alt={a.nombre} loading="lazy" className="aspect-square w-full rounded-xl bg-fondo object-cover transition hover:opacity-90" />
                      </a>
                    )}
                    <div className="mt-1.5 flex items-baseline gap-2 text-xs text-gris">
                      <span className="min-w-0 flex-1 truncate" title={`${a.nombre} · ${nombreDe(a.autor)} · ${fechaHora(a.creado_en)}`}>
                        {nombreDe(a.autor)} · {fecha(a.creado_en)}
                      </span>
                      {puedeBorrar(a.autor_id) && (
                        <form action={async () => { "use server"; await borrarAdjunto(a.id, tarea.id); }}>
                          <button className="text-slate-400 hover:text-rojo">Borrar</button>
                        </form>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <SubirArchivos tareaId={tarea.id} />
          </Tarjeta>

          {gestiona && (
            <Tarjeta>
              <details>
                <summary className="titulo-astra cursor-pointer text-sm tracking-wide">Editar datos de la tarea</summary>
                <Formulario accion={editarTarea.bind(null, tarea.id)} className="mt-4">
                  <CamposTarea tarea={tarea} areas={areas ?? []} personas={(personas ?? []) as PersonaResumen[]} perfil={perfil} />
                  <div className="mt-5"><Boton>Guardar cambios</Boton></div>
                </Formulario>
              </details>
            </Tarjeta>
          )}

          <Tarjeta>
            <h2 className="titulo-astra mb-5 text-sm tracking-wide">Notas y seguimiento</h2>
            {notas.length === 0 && <p className="mb-4 text-sm text-gris">Aún no hay notas.</p>}
            <ol className="space-y-4">
              {notas.map((n) => (
                <li key={n.id} className="flex gap-3">
                  <Avatar persona={n.autor} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-sm font-medium">{nombreDe(n.autor)}</span>
                      <span className="text-xs text-gris">{fechaHora(n.creado_en)}</span>
                      {(n.autor_id === perfil.id || perfil.rol === "admin") && (
                        <form action={async () => { "use server"; await borrarNota(n.id, tarea.id); }} className="ml-auto">
                          <button className="text-xs text-slate-400 hover:text-rojo">Borrar</button>
                        </form>
                      )}
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap rounded-xl bg-fondo px-3.5 py-2.5 text-sm text-noche">{n.texto}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Formulario accion={agregarNota.bind(null, tarea.id)} className="mt-5 border-t border-linea pt-5">
              <label htmlFor="texto" className="sr-only">Nueva nota</label>
              <textarea id="texto" name="texto" rows={3} required maxLength={4000} className={campo} placeholder="Escribe un avance, una duda o una indicación…" />
              <div className="mt-3">
                <Boton variante="secundario">Agregar nota</Boton>
              </div>
            </Formulario>
          </Tarjeta>
        </div>

        <div className="space-y-6">
          {(gestiona || esResponsable) && (
            <Tarjeta>
              <h2 className="titulo-astra mb-5 text-sm tracking-wide">Actualizar avance</h2>
              <Formulario accion={actualizarAvance.bind(null, tarea.id)} className="space-y-4">
                <div>
                  <label htmlFor="estado" className={etiqueta}>Estado</label>
                  <select id="estado" name="estado" defaultValue={tarea.estado} className={campo}>
                    {ESTADOS.map((e) => (
                      <option key={e.valor} value={e.valor}>{e.texto}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="avance" className={etiqueta}>Avance (%)</label>
                  <input id="avance" name="avance" type="number" min={0} max={100} step={5} defaultValue={tarea.avance} className={campo} />
                  <div className="mt-3"><Barra valor={tarea.avance} /></div>
                </div>
                <Boton className="w-full">Guardar avance</Boton>
              </Formulario>
            </Tarjeta>
          )}

          <Tarjeta>
            <h2 className="titulo-astra mb-5 text-sm tracking-wide">Links de referencia</h2>
            {enlaces.length === 0 && <p className="mb-4 text-sm text-gris">Aún no hay links.</p>}
            {enlaces.length > 0 && (
              <ul className="mb-5 space-y-2">
                {enlaces.map((e) => (
                  <li key={e.id} className="group flex items-start gap-2 rounded-xl bg-fondo px-3.5 py-2.5">
                    <a href={e.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-noche group-hover:text-rojo">
                        {e.titulo || sitio(e.url)} <span aria-hidden>↗</span>
                      </span>
                      <span className="block truncate text-xs text-gris">{e.titulo ? sitio(e.url) : e.url}</span>
                    </a>
                    {puedeBorrar(e.autor_id) && (
                      <form action={async () => { "use server"; await borrarEnlace(e.id, tarea.id); }}>
                        <button className="text-xs text-slate-400 hover:text-rojo">Borrar</button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <Formulario accion={agregarEnlace.bind(null, tarea.id)} className="space-y-3">
              <div>
                <label htmlFor="url" className={etiqueta}>Link</label>
                <input id="url" name="url" type="text" inputMode="url" required placeholder="https://…" className={campo} />
              </div>
              <div>
                <label htmlFor="titulo-link" className={etiqueta}>Descripción (opcional)</label>
                <input id="titulo-link" name="titulo" type="text" maxLength={200} placeholder="Ej. Publicación de referencia" className={campo} />
              </div>
              <Boton variante="secundario">Agregar link</Boton>
            </Formulario>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
