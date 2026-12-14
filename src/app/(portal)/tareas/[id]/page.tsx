import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CamposTarea } from "@/components/campos-tarea";
import { Participantes } from "@/components/participantes";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { Avatar, Barra, FechaEntrega, InsigniaEstado, InsigniaPrioridad, Tarjeta, campo, etiqueta } from "@/components/ui";
import { actualizarAvance, agregarNota, borrarNota, borrarTarea, editarTarea, marcarRecibida } from "@/lib/acciones/tareas";
import { ESTADOS, fecha, fechaHora, nombreDe, puedeGestionar } from "@/lib/formato";
import { textoFase, textoTipoIniciativa } from "@/lib/contexto-tarea";
import { personasConAreas } from "@/lib/personas";
import { obtenerSesion } from "@/lib/sesion";
import { SELECT_TAREA, type Nota, type Tarea } from "@/lib/tipos";

export default async function TareaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, perfil } = await obtenerSesion();

  const { data } = await supabase.from("tareas").select(SELECT_TAREA).eq("id", id).maybeSingle();
  if (!data) notFound();
  const tarea = data as unknown as Tarea;
  // Las publicaciones de Marketing se trabajan en su propia página (la tarea se actualiza sola).
  if (tarea.pieza_id) redirect(`/marketing/piezas/${tarea.pieza_id}`);

  const gestiona = puedeGestionar(perfil, tarea);
  const esResponsable = tarea.responsable_id === perfil.id || !!tarea.participantes?.some((p) => p.perfil_id === perfil.id);

  const [{ data: notasData }, { data: areas }, personas, { data: proyectos }, { data: iniciativas }, { data: recibidosData }] = await Promise.all([
    supabase.from("notas").select("id, tarea_id, autor_id, texto, creado_en, autor:perfiles(id, nombre, email)").eq("tarea_id", id).order("creado_en"),
    gestiona ? supabase.from("areas").select("id, nombre, clave").order("nombre") : Promise.resolve({ data: [] }),
    gestiona ? personasConAreas(supabase) : Promise.resolve([]),
    supabase.from("arl_proyectos").select("id, nombre").order("nombre"),
    gestiona ? supabase.from("iniciativas").select("id, nombre, tipo, area_id").order("nombre") : Promise.resolve({ data: [] }),
    supabase.from("tarea_recibidos").select("perfil_id, recibido_en").eq("tarea_id", id),
  ]);
  // Quién confirmó que recibió la tarea (responsable y participantes).
  const recibidos = new Map((recibidosData ?? []).map((r) => [r.perfil_id as string, r.recibido_en as string]));
  const equipo = [
    ...(tarea.responsable ? [{ id: tarea.responsable.id, persona: tarea.responsable }] : []),
    ...(tarea.participantes ?? []).filter((p) => p.perfil_id !== tarea.responsable_id).map((p) => ({ id: p.perfil_id, persona: p.persona })),
  ];
  const yoRecibi = recibidos.has(perfil.id);
  const proyecto = (proyectos ?? []).find((p) => p.id === tarea.proyecto_id);
  const notas = (notasData ?? []) as unknown as Nota[];

  const datos = [
    { k: tarea.participantes?.length ? "Equipo de la tarea" : "Responsable", v: <Participantes responsable={tarea.responsable} participantes={tarea.participantes} /> },
    { k: "Área", v: tarea.area?.nombre },
    ...(proyecto
      ? [{ k: "Proyecto ARL", v: <><Link href={`/arl/proyectos/${proyecto.id}`} className="font-medium text-rojo hover:underline">{proyecto.nombre}</Link>{tarea.fase && <span className="text-gris"> · Etapa: <strong className="text-noche">{textoFase(tarea.fase)}</strong></span>}</> }]
      : []),
    ...(tarea.iniciativa ? [{ k: textoTipoIniciativa(tarea.iniciativa.tipo), v: tarea.iniciativa.nombre }] : []),
    { k: "Inicio", v: fecha(tarea.fecha_inicio) },
    { k: "Entrega", v: <FechaEntrega tarea={tarea} /> },
    { k: "Prioridad", v: <InsigniaPrioridad prioridad={tarea.prioridad} /> },
    { k: "Creada por", v: `${nombreDe(tarea.creador)} · ${fecha(tarea.creado_en)}` },
    ...(equipo.length
      ? [{
          k: "Recibida",
          v: (
            <ul className="space-y-0.5">
              {equipo.map((e) => (
                <li key={e.id}>
                  {recibidos.has(e.id) ? (
                    <span className="text-emerald-700">✓ {nombreDe(e.persona)} · {fechaHora(recibidos.get(e.id)!)}</span>
                  ) : (
                    <span className="text-gris">… {nombreDe(e.persona)}: aún no confirma</span>
                  )}
                </li>
              ))}
            </ul>
          ),
        }]
      : []),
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
        {esResponsable && !yoRecibi && (
          <Formulario accion={marcarRecibida.bind(null, tarea.id)}>
            <Boton>✓ Marcar como recibida</Boton>
          </Formulario>
        )}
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

          {gestiona && (
            <Tarjeta>
              <details>
                <summary className="titulo-astra cursor-pointer text-sm tracking-wide">Editar datos de la tarea</summary>
                <Formulario accion={editarTarea.bind(null, tarea.id)} className="mt-4">
                  <CamposTarea tarea={tarea} areas={areas ?? []} personas={personas} perfil={perfil} proyectos={proyectos ?? []} iniciativas={iniciativas ?? []} />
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

        </div>
      </div>
    </>
  );
}
