import Link from "next/link";
import { notFound } from "next/navigation";
import { CamposProyecto, personasDeArl } from "@/components/arl/campos-proyecto";
import { Etiqueta, SeccionArl, botonArl } from "@/components/arl/ui";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { Participantes } from "@/components/participantes";
import { ListaTareas, Tarjeta, campo, etiqueta } from "@/components/ui";
import {
  agregarComponente,
  borrarComponente,
  borrarProyecto,
  editarComponente,
  editarProyecto,
  moverFase,
} from "@/lib/acciones/arl";
import {
  ESTADOS_COMPONENTE,
  ESTADOS_PROYECTO,
  FASES,
  LINEAS,
  RESULTADOS,
  SELECT_PROYECTO,
  SELECT_PRUEBA,
  TIPOS_COMPONENTE,
  TIPOS_PRUEBA,
  obtenerArl,
  opcion,
  type Componente,
  type Proyecto,
  type Prueba,
} from "@/lib/arl";
import { fecha } from "@/lib/formato";
import { SELECT_TAREA, type Tarea } from "@/lib/tipos";

export default async function ProyectoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, arl, jefe } = await obtenerArl();

  const { data } = await supabase.from("arl_proyectos").select(SELECT_PROYECTO).eq("id", id).maybeSingle();
  if (!data) notFound();
  const p = data as unknown as Proyecto;

  const [{ data: compData }, { data: tareasData }, { data: pruebasData }, personas] = await Promise.all([
    supabase.from("arl_componentes").select("*").eq("proyecto_id", id).order("creado_en"),
    supabase.from("tareas").select(SELECT_TAREA).eq("proyecto_id", id).order("fecha_entrega", { ascending: true, nullsFirst: false }),
    supabase.from("arl_pruebas").select(SELECT_PRUEBA).eq("proyecto_id", id).order("fecha", { ascending: false }).limit(5),
    jefe ? personasDeArl(supabase, arl.id) : Promise.resolve([]),
  ]);
  const componentes = (compData ?? []) as Componente[];
  const tareas = (tareasData ?? []) as unknown as Tarea[];
  const pruebas = (pruebasData ?? []) as unknown as Prueba[];
  const listos = componentes.filter((c) => c.estado === "listo").length;
  const faseActual = FASES.findIndex((f) => f.valor === p.fase);
  const estado = opcion(ESTADOS_PROYECTO, p.estado);

  return (
    <>
      <Link href="/arl" className="text-sm font-semibold text-arl hover:underline">← Proyectos</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-arl">{opcion(LINEAS, p.linea).texto}</p>
          <h1 className="titulo-astra mt-1 text-3xl leading-tight">{p.nombre}</h1>
          <div className="mt-2">
            <Etiqueta clase={estado.clase}>{estado.texto}</Etiqueta>
          </div>
        </div>
        {jefe && (
          <BotonConfirmar
            accion={borrarProyecto.bind(null, p.id)}
            pregunta="¿Borrar este proyecto y sus componentes? Las tareas y pruebas vinculadas se conservan, sin proyecto."
          >
            Borrar proyecto
          </BotonConfirmar>
        )}
      </div>

      {/* Etapas I+D+i */}
      <Tarjeta className="mb-6">
        <SeccionArl>Etapa de desarrollo</SeccionArl>
        <ol className="grid gap-2 sm:grid-cols-5">
          {FASES.map((f, i) => {
            const clase =
              i === faseActual
                ? "bg-arl text-white ring-arl"
                : i < faseActual
                  ? "bg-noche text-white ring-noche"
                  : "bg-white text-gris ring-linea";
            const contenido = (
              <>
                <span className="block text-[11px] font-bold opacity-80">{i < faseActual ? "✓" : i + 1}</span>
                <span className="block text-sm font-bold uppercase">{f.texto}</span>
              </>
            );
            return (
              <li key={f.valor}>
                {jefe && i !== faseActual ? (
                  <form action={async () => { "use server"; await moverFase(p.id, f.valor); }}>
                    <button title={`Mover a: ${f.texto}`} className={`w-full rounded-xl px-3 py-2.5 text-left ring-1 transition hover:ring-arl ${clase}`}>
                      {contenido}
                    </button>
                  </form>
                ) : (
                  <div aria-current={i === faseActual ? "step" : undefined} className={`rounded-xl px-3 py-2.5 ring-1 ${clase}`}>
                    {contenido}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-sm text-gris">
          <strong className="text-noche">{FASES[faseActual]?.texto}:</strong> {FASES[faseActual]?.detalle}.
          {jefe && <span className="text-slate-400"> Toca otra etapa para mover el proyecto.</span>}
        </p>
      </Tarjeta>

      {/* Tareas del proyecto, organizadas por las 5 etapas */}
      <section className="mb-6">
        <SeccionArl accion={<span className="text-xs font-semibold text-gris">{tareas.filter((t) => t.estado !== "completada").length} activas de {tareas.length}</span>}>
          Tareas por etapa
        </SeccionArl>
        <div className="space-y-3">
          {[...FASES.map((f, i) => ({ valor: f.valor as string | null, titulo: `${i + 1}. ${f.texto}`, detalle: f.detalle, actual: i === faseActual })),
            ...(tareas.some((t) => !t.fase) ? [{ valor: null, titulo: "Sin etapa", detalle: "Tareas del proyecto que aún no tienen etapa", actual: false }] : [])].map((e) => {
            const lista = tareas.filter((t) => (t.fase ?? null) === e.valor);
            const activas = lista.filter((t) => t.estado !== "completada").length;
            return (
              <details key={e.titulo} open={e.actual || activas > 0} className="group overflow-hidden rounded-2xl bg-white ring-1 ring-linea open:ring-noche/20">
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-fondo">
                  <span className="flex min-w-0 items-center gap-3">
                    <span aria-hidden className="text-xs text-gris transition group-open:rotate-90">▶</span>
                    <span className="titulo-astra text-sm">{e.titulo}</span>
                    {e.actual && <span className="rounded-full bg-arl px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Etapa actual</span>}
                    <span className="hidden truncate text-xs text-gris sm:inline">{e.detalle}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-noche">{lista.length} tarea{lista.length === 1 ? "" : "s"}</span>
                    {jefe && e.valor && (
                      <Link href={`/tareas/nueva?area=${arl.id}&proyecto=${p.id}&fase=${e.valor}`} className={`${botonArl} !px-3.5 !py-1.5 text-xs`}>
                        + Tarea
                      </Link>
                    )}
                  </span>
                </summary>
                <div className="border-t border-linea p-3">
                  <ListaTareas
                    tareas={lista}
                    contexto={false}
                    vacio={jefe ? "Aún no hay tareas en esta etapa. Usa “+ Tarea” para asignar una." : "No tienes tareas en esta etapa."}
                  />
                </div>
              </details>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {/* Componentes */}
          <Tarjeta>
            <SeccionArl accion={componentes.length > 0 && <span className="text-xs font-semibold text-gris">{listos} de {componentes.length} listos</span>}>
              Componentes
            </SeccionArl>
            {componentes.length === 0 && <p className="mb-4 text-sm text-gris">Aún no hay componentes. Agrega la nariz, el cuerpo, las aletas, el motor…</p>}
            <ul className="mb-5 divide-y divide-linea">
              {componentes.map((c) => {
                const e = opcion(ESTADOS_COMPONENTE, c.estado);
                return (
                  <li key={c.id} className="py-3">
                    <details>
                      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="w-28 shrink-0 text-xs font-bold uppercase tracking-wide text-arl">{opcion(TIPOS_COMPONENTE, c.tipo).texto}</span>
                        <span className="min-w-0 flex-1 font-medium text-noche">{c.nombre}</span>
                        <Etiqueta clase={e.clase}>{e.texto}</Etiqueta>
                      </summary>
                      {c.notas && <p className="mt-2 whitespace-pre-wrap pl-0 text-sm text-gris sm:pl-31">{c.notas}</p>}
                      <div className="mt-3 rounded-xl bg-fondo p-4">
                        <Formulario accion={editarComponente.bind(null, c.id)} className="grid gap-3 sm:grid-cols-2">
                          <label className={etiqueta}>
                            Nombre
                            <input name="nombre" defaultValue={c.nombre} required maxLength={120} className={campo} />
                          </label>
                          <label className={etiqueta}>
                            Estado
                            <select name="estado" defaultValue={c.estado} className={campo}>
                              {ESTADOS_COMPONENTE.map((x) => (
                                <option key={x.valor} value={x.valor}>{x.texto}</option>
                              ))}
                            </select>
                          </label>
                          <label className={`${etiqueta} sm:col-span-2`}>
                            Notas
                            <textarea name="notas" rows={2} defaultValue={c.notas ?? ""} className={campo} placeholder="Materiales, medidas, resultados…" />
                          </label>
                          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                            <Boton variante="secundario" className="text-xs">Guardar</Boton>
                          </div>
                        </Formulario>
                        {jefe && (
                          <div className="mt-3 border-t border-linea pt-3">
                            <BotonConfirmar accion={borrarComponente.bind(null, c.id)} pregunta={`¿Borrar el componente "${c.nombre}"?`}>
                              Borrar componente
                            </BotonConfirmar>
                          </div>
                        )}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
            <Formulario accion={agregarComponente.bind(null, p.id)} className="grid gap-3 border-t border-linea pt-5 sm:grid-cols-[150px_minmax(0,1fr)_150px_auto] sm:items-end">
              <label className={etiqueta}>
                Tipo
                <select name="tipo" defaultValue="nariz" className={campo}>
                  {TIPOS_COMPONENTE.map((t) => (
                    <option key={t.valor} value={t.valor}>{t.texto}</option>
                  ))}
                </select>
              </label>
              <label className={etiqueta}>
                Nombre (opcional)
                <input name="nombre" maxLength={120} className={campo} placeholder="Ej.: Nariz ojival en PLA" />
              </label>
              <label className={etiqueta}>
                Estado
                <select name="estado" defaultValue="diseno" className={campo}>
                  {ESTADOS_COMPONENTE.map((x) => (
                    <option key={x.valor} value={x.valor}>{x.texto}</option>
                  ))}
                </select>
              </label>
              <Boton variante="secundario">Agregar</Boton>
            </Formulario>
          </Tarjeta>

        </div>

        <div className="space-y-6">
          <Tarjeta>
            <SeccionArl>Datos</SeccionArl>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-arl">{p.participantes?.length ? "Equipo del proyecto" : "Responsable"}</dt>
                <dd className="mt-1.5 text-noche"><Participantes responsable={p.responsable} participantes={p.participantes} /></dd>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-arl">Inicio</dt>
                  <dd className="mt-1 text-noche">{fecha(p.fecha_inicio)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-arl">Objetivo</dt>
                  <dd className="mt-1 text-noche">{fecha(p.fecha_objetivo)}</dd>
                </div>
              </div>
              {p.descripcion && (
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-arl">Descripción</dt>
                  <dd className="mt-1 whitespace-pre-wrap leading-relaxed text-noche">{p.descripcion}</dd>
                </div>
              )}
            </dl>
            {jefe && (
              <details className="mt-5 border-t border-linea pt-4">
                <summary className="cursor-pointer text-sm font-semibold text-noche">Editar proyecto</summary>
                <Formulario accion={editarProyecto.bind(null, p.id)} className="mt-4">
                  <CamposProyecto proyecto={p} personas={personas} />
                  <div className="mt-5"><Boton className="!bg-arl hover:!bg-arl-oscuro">Guardar cambios</Boton></div>
                </Formulario>
              </details>
            )}
          </Tarjeta>

          <Tarjeta>
            <SeccionArl
              accion={
                <Link href={`/arl/pruebas?proyecto=${p.id}`} className="text-xs font-semibold text-arl hover:underline">
                  Ver todas →
                </Link>
              }
            >
              Últimas pruebas
            </SeccionArl>
            {pruebas.length === 0 && <p className="text-sm text-gris">Aún no hay pruebas de este proyecto.</p>}
            <ul className="space-y-3">
              {pruebas.map((b) => {
                const r = opcion(RESULTADOS, b.resultado);
                return (
                  <li key={b.id} className="rounded-xl bg-fondo px-3.5 py-3">
                    <p className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-noche">{b.titulo}</span>
                      <Etiqueta clase={r.clase}>{r.texto}</Etiqueta>
                    </p>
                    <p className="mt-1 text-xs text-gris">
                      {opcion(TIPOS_PRUEBA, b.tipo).texto} · {fecha(b.fecha)}
                      {b.altura_m != null && ` · ${Number(b.altura_m).toLocaleString("es-BO")} m`}
                    </p>
                  </li>
                );
              })}
            </ul>
            <Link href={`/arl/pruebas?proyecto=${p.id}#registrar`} className={`${botonArl} mt-4 w-full !py-2 text-xs`}>
              + Registrar prueba
            </Link>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
