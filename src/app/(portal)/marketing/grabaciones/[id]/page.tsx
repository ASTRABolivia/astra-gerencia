import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Boton, BotonAccion, BotonConfirmar, Formulario } from "@/components/formulario";
import { CamposGrabacion } from "@/components/marketing/campos-grabacion";
import { Chip, SeccionMkt } from "@/components/marketing/ui";
import { Tarjeta, campo, etiqueta } from "@/components/ui";
import {
  agregarReel,
  borrarGrabacion,
  borrarReel,
  editarGrabacion,
  editarReel,
  guardarGuion,
  marcarReel,
  publicacionDesdeReel,
  revisarGuion,
} from "@/lib/acciones/marketing";
import { fecha, nombreDe } from "@/lib/formato";
import { equipoMarketing, obtenerMarketing } from "@/lib/marketing";
import { ESTADOS_GUION, PILARES, SELECT_GRABACION, hora5, op, type Grabacion } from "@/lib/marketing-opciones";

/** Marketing · Una sesión de grabación: reels, guiones, visto bueno y avance. */
export default async function GrabacionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, jefe, productor, veGrabaciones, marketing } = await obtenerMarketing();
  if (!veGrabaciones) redirect("/marketing");
  const { data } = await supabase.from("mkt_grabaciones").select(SELECT_GRABACION).eq("id", id).maybeSingle();
  if (!data) notFound();
  const g = data as unknown as Grabacion;
  const videos = (g.videos ?? []).sort((a, b) => a.orden - b.orden);
  const [equipo, { data: piezasData }] = await Promise.all([
    jefe ? equipoMarketing(supabase, marketing.id) : Promise.resolve([]),
    videos.length ? supabase.from("mkt_piezas").select("id, video_id").in("video_id", videos.map((v) => v.id)) : Promise.resolve({ data: [] }),
  ]);
  const piezaDe = (vid: string) => (piezasData ?? []).find((p) => p.video_id === vid)?.id;
  const escribe = productor || jefe;
  const aprobados = videos.filter((v) => v.estado_guion === "aprobado").length;

  return (
    <>
      <Link href="/marketing/grabaciones" className="text-sm font-semibold text-violet-700 hover:underline">← Grabaciones</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-violet-700">{fecha(g.fecha)}{g.hora && ` · ${hora5(g.hora)}`}{g.lugar && ` · ${g.lugar}`}</p>
          <h1 className="titulo-astra mt-1 text-2xl sm:text-3xl">{g.titulo}</h1>
          <p className="mt-1 text-sm text-gris">Productor: <strong className="text-noche">{g.productor ? nombreDe(g.productor) : "por asignar"}</strong> · {aprobados} de {videos.length} guiones aprobados</p>
          {g.notas && <p className="mt-2 max-w-2xl whitespace-pre-line text-sm text-noche/80">{g.notas}</p>}
        </div>
      </div>

      <ol className="space-y-4">
        {videos.map((v) => {
          const est = op(ESTADOS_GUION, v.estado_guion);
          const editable = escribe && (v.estado_guion === "pendiente" || v.estado_guion === "cambios");
          const pieza = piezaDe(v.id);
          return (
            <li key={v.id}>
              <Tarjeta className={v.estado_guion === "revision" && jefe ? "!ring-2 !ring-violet-400" : ""}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-violet-600 font-bold text-white">{v.orden}</span>
                    <div className="min-w-0">
                      <p className="text-lg font-bold leading-snug text-noche">{v.titulo}</p>
                      {v.descripcion && <p className="mt-0.5 text-sm text-gris">{v.descripcion}</p>}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Chip clase={est.clase}>{est.texto}</Chip>
                    {v.grabado && <Chip clase="bg-sky-100 text-sky-800">Grabado</Chip>}
                    {v.editado && <Chip clase="bg-noche text-white">Editado</Chip>}
                  </div>
                </div>

                {v.estado_guion === "cambios" && v.nota_revision && (
                  <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200"><strong>Cambios pedidos:</strong> {v.nota_revision}</p>
                )}

                {editable ? (
                  <Formulario accion={guardarGuion.bind(null, v.id)} className="mt-4 space-y-3">
                    <label className="block">
                      <span className={etiqueta}>Guion</span>
                      <textarea name="guion" rows={6} defaultValue={v.guion ?? ""} placeholder="Escenas, texto a cámara, tomas, duración…" className={campo} />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button name="enviar" value="0" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-noche ring-1 ring-linea hover:bg-fondo">Guardar borrador</button>
                      <button name="enviar" value="1" className="rounded-full bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700">Enviar a visto bueno</button>
                    </div>
                  </Formulario>
                ) : (
                  <div className="mt-4 rounded-xl bg-fondo p-4 ring-1 ring-linea">
                    <p className="text-xs font-bold uppercase tracking-wide text-gris">Guion</p>
                    <p className="mt-1 whitespace-pre-line text-sm text-noche">{v.guion || <span className="text-gris">Todavía no hay guion.</span>}</p>
                  </div>
                )}

                {jefe && v.estado_guion === "revision" && (
                  <Formulario accion={revisarGuion.bind(null, v.id)} className="mt-4 space-y-3 rounded-xl bg-violet-50 p-4 ring-1 ring-violet-200">
                    <p className="text-sm font-semibold text-violet-900">Tu visto bueno</p>
                    <textarea name="nota" rows={2} placeholder="Comentario (obligatorio si pides cambios)" className={`${campo} !mt-0`} />
                    <div className="flex flex-wrap gap-2">
                      <button name="decision" value="aprobado" className="rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">✓ Aprobar guion</button>
                      <button name="decision" value="cambios" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-noche ring-1 ring-linea hover:bg-fondo">Pedir cambios</button>
                    </div>
                  </Formulario>
                )}

                {(escribe || jefe) && (
                  <div className="mt-4 flex flex-wrap items-start gap-2 border-t border-linea pt-4">
                    <BotonAccion accion={marcarReel.bind(null, v.id, "grabado", !v.grabado)} variante="secundario">
                      {v.grabado ? "Desmarcar grabado" : "Marcar grabado"}
                    </BotonAccion>
                    <BotonAccion accion={marcarReel.bind(null, v.id, "editado", !v.editado)} variante="secundario">
                      {v.editado ? "Desmarcar editado" : "Marcar editado"}
                    </BotonAccion>
                    {pieza && <Link href={`/marketing/piezas/${pieza}`} className="self-center text-sm font-semibold text-violet-700 hover:underline">Ver su publicación →</Link>}
                  </div>
                )}

                {jefe && (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs font-semibold text-violet-700">Más opciones del reel</summary>
                    <div className="mt-3 grid gap-4 lg:grid-cols-2">
                      <Formulario accion={editarReel.bind(null, v.id)} className="space-y-2">
                        <input name="titulo" required defaultValue={v.titulo} className={campo} aria-label="Título" />
                        <textarea name="descripcion" rows={2} defaultValue={v.descripcion ?? ""} className={campo} aria-label="Descripción" />
                        <div className="flex flex-wrap items-center gap-2">
                          <Boton variante="secundario">Guardar</Boton>
                          <BotonConfirmar accion={borrarReel.bind(null, v.id)} pregunta={`¿Borrar el reel “${v.titulo}”?`}>Borrar reel</BotonConfirmar>
                        </div>
                      </Formulario>
                      {!pieza && (
                        <Formulario accion={publicacionDesdeReel.bind(null, v.id)} className="space-y-2 rounded-xl bg-fondo p-3 ring-1 ring-linea">
                          <p className="text-sm font-semibold text-noche">Llevar al calendario como video corto</p>
                          <select name="pilar" defaultValue="divulgacion" className={campo} aria-label="Pilar">
                            {PILARES.map((p) => <option key={p.valor} value={p.valor}>{p.texto}</option>)}
                          </select>
                          <input type="date" name="fecha" className={campo} aria-label="Fecha de publicación" />
                          <select name="responsable_id" defaultValue={g.productor_id ?? ""} className={campo} aria-label="Responsable de la edición">
                            <option value="">Sin asignar</option>
                            {equipo.map((m) => <option key={m.id} value={m.id}>{m.nombre || m.email}</option>)}
                          </select>
                          <Boton>Crear publicación</Boton>
                        </Formulario>
                      )}
                    </div>
                  </details>
                )}
              </Tarjeta>
            </li>
          );
        })}
      </ol>

      {jefe && (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Tarjeta>
            <SeccionMkt>Agregar un reel</SeccionMkt>
            <Formulario accion={agregarReel.bind(null, g.id)} className="space-y-3">
              <input name="titulo" required maxLength={160} placeholder="Título del reel" className={campo} aria-label="Título del reel" />
              <textarea name="descripcion" rows={2} placeholder="De qué trata (opcional)" className={campo} aria-label="Descripción" />
              <Boton>Agregar</Boton>
            </Formulario>
          </Tarjeta>
          <details className="rounded-2xl bg-white p-5 ring-1 ring-linea">
            <summary className="cursor-pointer text-sm font-semibold text-noche">Editar datos de la sesión</summary>
            <Formulario accion={editarGrabacion.bind(null, g.id)} className="mt-4 space-y-4">
              <CamposGrabacion g={g} equipo={equipo} />
              <Boton>Guardar</Boton>
            </Formulario>
            <div className="mt-4 border-t border-linea pt-4">
              <BotonConfirmar accion={borrarGrabacion.bind(null, g.id)} pregunta={`¿Borrar la sesión “${g.titulo}” y sus reels?`}>Borrar sesión</BotonConfirmar>
            </div>
          </details>
        </div>
      )}
    </>
  );
}
