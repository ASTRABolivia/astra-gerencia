import Link from "next/link";
import { notFound } from "next/navigation";
import { CamposTarea } from "@/components/campos-tarea";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { Avatar, Barra, FechaEntrega, InsigniaEstado, InsigniaPrioridad, Tarjeta, campo, etiqueta } from "@/components/ui";
import { actualizarAvance, agregarNota, borrarNota, borrarTarea, editarTarea } from "@/lib/acciones/tareas";
import { ESTADOS, fecha, fechaHora, nombreDe, puedeGestionar } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { SELECT_TAREA, type Nota, type PersonaResumen, type Tarea } from "@/lib/tipos";

export default async function TareaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, perfil } = await obtenerSesion();

  const { data } = await supabase.from("tareas").select(SELECT_TAREA).eq("id", id).maybeSingle();
  if (!data) notFound();
  const tarea = data as unknown as Tarea;

  const gestiona = puedeGestionar(perfil, tarea);
  const esResponsable = tarea.responsable_id === perfil.id;

  const [{ data: notasData }, { data: areas }, { data: personas }] = await Promise.all([
    supabase.from("notas").select("id, tarea_id, autor_id, texto, creado_en, autor:perfiles(id, nombre, email)").eq("tarea_id", id).order("creado_en"),
    gestiona ? supabase.from("areas").select("id, nombre").order("nombre") : Promise.resolve({ data: [] }),
    gestiona ? supabase.from("perfiles").select("id, nombre, email").eq("activo", true).order("nombre") : Promise.resolve({ data: [] }),
  ]);
  const notas = (notasData ?? []) as unknown as Nota[];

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
      <Link href="/tareas" className="text-sm text-slate-500 hover:text-slate-800">← Tareas</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{tarea.titulo}</h1>
          <div className="mt-2 flex items-center gap-3">
            <InsigniaEstado estado={tarea.estado} />
            <span className="text-xs text-slate-400">Actualizada {fechaHora(tarea.actualizado_en)}</span>
          </div>
        </div>
        {gestiona && (
          <BotonConfirmar accion={borrarTarea.bind(null, tarea.id)} pregunta="¿Borrar esta tarea y todas sus notas? No se puede deshacer.">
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
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{d.k}</dt>
                  <dd className="mt-1 text-sm text-slate-800">{d.v}</dd>
                </div>
              ))}
            </dl>
            {tarea.descripcion && (
              <div className="mt-5 border-t border-slate-100 pt-5">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Detalle</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{tarea.descripcion}</p>
              </div>
            )}
          </Tarjeta>

          {gestiona && (
            <Tarjeta>
              <details>
                <summary className="cursor-pointer font-semibold">Editar datos de la tarea</summary>
                <Formulario accion={editarTarea.bind(null, tarea.id)} className="mt-4">
                  <CamposTarea tarea={tarea} areas={areas ?? []} personas={(personas ?? []) as PersonaResumen[]} perfil={perfil} />
                  <div className="mt-5"><Boton>Guardar cambios</Boton></div>
                </Formulario>
              </details>
            </Tarjeta>
          )}

          <Tarjeta>
            <h2 className="mb-4 font-semibold">Notas y seguimiento</h2>
            {notas.length === 0 && <p className="mb-4 text-sm text-slate-500">Aún no hay notas.</p>}
            <ol className="space-y-4">
              {notas.map((n) => (
                <li key={n.id} className="flex gap-3">
                  <Avatar persona={n.autor} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-sm font-medium">{nombreDe(n.autor)}</span>
                      <span className="text-xs text-slate-400">{fechaHora(n.creado_en)}</span>
                      {(n.autor_id === perfil.id || perfil.rol === "admin") && (
                        <form action={async () => { "use server"; await borrarNota(n.id, tarea.id); }} className="ml-auto">
                          <button className="text-xs text-slate-400 hover:text-rose-600">Borrar</button>
                        </form>
                      )}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{n.texto}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Formulario accion={agregarNota.bind(null, tarea.id)} className="mt-5 border-t border-slate-100 pt-5">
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
              <h2 className="mb-4 font-semibold">Actualizar avance</h2>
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

        </div>
      </div>
    </>
  );
}
