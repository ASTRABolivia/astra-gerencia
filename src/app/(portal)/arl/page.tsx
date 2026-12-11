import Link from "next/link";
import { Cifra, Etiqueta, botonArl } from "@/components/arl/ui";
import { PresupuestoArea } from "@/components/finanzas/presupuesto-area";
import { Avatar } from "@/components/ui";
import { ESTADOS_PROYECTO, FASES, LINEAS, SELECT_PROYECTO, obtenerArl, opcion, type Proyecto } from "@/lib/arl";
import { estadoStock, obtenerProductos } from "@/lib/inventario";
import { hoy, nombreDe } from "@/lib/formato";

/** ARL · Proyectos principales (cada uno organiza sus tareas por las 5 etapas). */
export default async function ArlProyectosPage({ searchParams }: { searchParams: Promise<{ linea?: string }> }) {
  const { linea } = await searchParams;
  const { supabase, arl, jefe } = await obtenerArl();
  const inicioMes = hoy().slice(0, 8) + "01";

  let consulta = supabase.from("arl_proyectos").select(SELECT_PROYECTO).order("actualizado_en", { ascending: false });
  if (linea && LINEAS.some((l) => l.valor === linea)) consulta = consulta.eq("linea", linea);

  const [{ data: proyectosData }, { data: componentes }, { data: tareas }, { count: pruebasMes }, { data: materiales }] = await Promise.all([
    consulta,
    supabase.from("arl_componentes").select("proyecto_id, estado"),
    supabase.from("tareas").select("proyecto_id, estado").not("proyecto_id", "is", null),
    supabase.from("arl_pruebas").select("id", { count: "exact", head: true }).gte("fecha", inicioMes),
    // El inventario de ARL ahora vive en el inventario general (productos del área ARL).
    obtenerProductos(supabase).then((lista) => ({ data: lista.filter((p) => p.area_id === arl.id) })),
  ]);
  const proyectos = (proyectosData ?? []) as unknown as Proyecto[];
  const enCurso = proyectos.filter((p) => p.estado !== "terminado");
  const terminados = proyectos.filter((p) => p.estado === "terminado");
  const porReponer = (materiales ?? []).filter((p) => p.stock_minimo > 0 && estadoStock(p).nivel > 0).length;

  const resumen = (id: string) => {
    const comp = (componentes ?? []).filter((c) => c.proyecto_id === id);
    const tar = (tareas ?? []).filter((t) => t.proyecto_id === id && t.estado !== "completada");
    return { listos: comp.filter((c) => c.estado === "listo").length, total: comp.length, tareas: tar.length };
  };

  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra valor={enCurso.filter((p) => p.estado === "activo").length} texto="Proyectos activos" />
        <Cifra valor={enCurso.filter((p) => p.fase === "experimentar").length} texto="En experimentación" />
        <Cifra valor={pruebasMes ?? 0} texto="Pruebas este mes" />
        <Cifra valor={porReponer} texto="Materiales por reponer" alerta={porReponer > 0} />
      </div>
      {jefe && <PresupuestoArea supabase={supabase} areaId={arl.id} className="-mt-4 mb-8 max-w-md" />}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Link
            href="/arl"
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 ${!linea ? "bg-noche text-white ring-noche" : "bg-white text-noche ring-linea hover:bg-fondo"}`}
          >
            Todas las líneas
          </Link>
          {LINEAS.map((l) => (
            <Link
              key={l.valor}
              href={`/arl?linea=${l.valor}`}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 ${linea === l.valor ? "bg-noche text-white ring-noche" : "bg-white text-noche ring-linea hover:bg-fondo"}`}
            >
              {l.corto}
            </Link>
          ))}
        </div>
        {jefe && (
          <Link href="/arl/proyectos/nuevo" className={botonArl}>
            + Nuevo proyecto
          </Link>
        )}
      </div>

      {/* Proyectos principales: cada tarjeta muestra en qué etapa va; al entrar se ven sus tareas por etapa */}
      {enCurso.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {enCurso.map((p) => {
            const r = resumen(p.id);
            const estado = opcion(ESTADOS_PROYECTO, p.estado);
            const etapa = FASES.findIndex((f) => f.valor === p.fase);
            return (
              <li key={p.id}>
                <Link
                  href={`/arl/proyectos/${p.id}`}
                  className="flex h-full flex-col rounded-2xl bg-white p-5 ring-1 ring-linea transition hover:-translate-y-0.5 hover:ring-arl"
                >
                  <p className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-arl">{opcion(LINEAS, p.linea).corto}</span>
                    {p.estado !== "activo" && <Etiqueta clase={estado.clase}>{estado.texto}</Etiqueta>}
                  </p>
                  <p className="mt-1.5 text-lg font-bold leading-snug text-noche">{p.nombre}</p>

                  {/* Las 5 etapas, con la actual resaltada */}
                  <div className="mt-4">
                    <div className="flex gap-1" aria-hidden>
                      {FASES.map((f, i) => (
                        <span key={f.valor} className={`h-1.5 flex-1 rounded-full ${i < etapa ? "bg-noche" : i === etapa ? "bg-arl" : "bg-[#eceef4]"}`} />
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs text-gris">
                      Etapa {etapa + 1} de 5: <strong className="text-noche">{FASES[etapa]?.texto}</strong>
                    </p>
                  </div>

                  {r.total > 0 && (
                    <p className="mt-2 text-xs text-gris">
                      {r.listos} de {r.total} componentes listos
                    </p>
                  )}
                  <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-xs text-gris">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Avatar persona={p.responsable} />
                      <span className="truncate">{p.responsable ? nombreDe(p.responsable).split(" ")[0] : "Sin responsable"}</span>
                      {!!p.participantes?.length && <span className="shrink-0 font-semibold text-noche">+{p.participantes.length}</span>}
                    </span>
                    <span className="shrink-0 font-medium text-noche">
                      {r.tareas > 0 ? `${r.tareas} tarea${r.tareas === 1 ? "" : "s"} activa${r.tareas === 1 ? "" : "s"}` : "Sin tareas activas"}
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {proyectos.length === 0 && (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-gris">
          {jefe ? "Aún no hay proyectos. Crea el primero con “+ Nuevo proyecto”." : "Aún no hay proyectos de ARL."}
        </p>
      )}

      {terminados.length > 0 && (
        <details className="mt-8 rounded-2xl bg-white p-5 ring-1 ring-linea">
          <summary className="titulo-astra cursor-pointer text-sm tracking-wide">Proyectos terminados ({terminados.length})</summary>
          <ul className="mt-4 divide-y divide-linea">
            {terminados.map((p) => (
              <li key={p.id}>
                <Link href={`/arl/proyectos/${p.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-arl">
                  <span className="font-medium">{p.nombre}</span>
                  <span className="text-xs text-gris">{opcion(LINEAS, p.linea).corto}</span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
