import Link from "next/link";
import { Cifra, Etiqueta, botonArl } from "@/components/arl/ui";
import { PresupuestoArea } from "@/components/finanzas/presupuesto-area";
import { Avatar } from "@/components/ui";
import { ESTADOS_PROYECTO, FASES, LINEAS, SELECT_PROYECTO, obtenerArl, opcion, stockBajo, type Proyecto } from "@/lib/arl";
import { hoy, nombreDe } from "@/lib/formato";

/** ARL · Proyectos: tablero por las 5 etapas del enfoque de desarrollo. */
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
    supabase.from("arl_materiales").select("cantidad, minimo"),
  ]);
  const proyectos = (proyectosData ?? []) as unknown as Proyecto[];
  const enCurso = proyectos.filter((p) => p.estado !== "terminado");
  const terminados = proyectos.filter((p) => p.estado === "terminado");
  const porReponer = (materiales ?? []).filter(stockBajo).length;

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

      {/* Tablero: una columna por etapa (en celular se desliza hacia el costado) */}
      <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <div className="grid min-w-[1100px] grid-cols-5 gap-3">
          {FASES.map((f, i) => {
            const lista = enCurso.filter((p) => p.fase === f.valor);
            return (
              <section key={f.valor} className="flex flex-col rounded-2xl bg-[#eceef4] p-2.5">
                <header className="mb-2.5 rounded-xl bg-noche px-3.5 py-3" title={f.detalle}>
                  <p className="flex items-baseline justify-between gap-2">
                    <span className="titulo-astra text-sm !text-white">
                      <span className="text-arl">{i + 1}.</span> {f.texto}
                    </span>
                    <span className="text-xs font-semibold text-slate-400">{lista.length}</span>
                  </p>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-400">{f.detalle}</p>
                </header>
                <ul className="flex flex-1 flex-col gap-2.5">
                  {lista.length === 0 && <li className="px-2 py-6 text-center text-xs text-gris">Sin proyectos</li>}
                  {lista.map((p) => {
                    const r = resumen(p.id);
                    const estado = opcion(ESTADOS_PROYECTO, p.estado);
                    return (
                      <li key={p.id}>
                        <Link
                          href={`/arl/proyectos/${p.id}`}
                          className="block rounded-xl bg-white p-3.5 ring-1 ring-linea transition hover:-translate-y-0.5 hover:ring-arl"
                        >
                          <p className="text-[11px] font-bold uppercase tracking-wide text-arl">{opcion(LINEAS, p.linea).corto}</p>
                          <p className="mt-1 font-semibold leading-snug text-noche">{p.nombre}</p>
                          {p.estado !== "activo" && (
                            <p className="mt-2">
                              <Etiqueta clase={estado.clase}>{estado.texto}</Etiqueta>
                            </p>
                          )}
                          {r.total > 0 && (
                            <div className="mt-3">
                              <div className="h-1.5 overflow-hidden rounded-full bg-[#eceef4]">
                                <div className="h-full rounded-full bg-arl" style={{ width: `${(r.listos / r.total) * 100}%` }} />
                              </div>
                              <p className="mt-1 text-[11px] text-gris">
                                {r.listos} de {r.total} componentes listos
                              </p>
                            </div>
                          )}
                          <div className="mt-3 flex items-center justify-between gap-2 text-xs text-gris">
                            <span className="flex min-w-0 items-center gap-1.5">
                              <Avatar persona={p.responsable} />
                              <span className="truncate">{p.responsable ? nombreDe(p.responsable).split(" ")[0] : "Sin responsable"}</span>
                              {!!p.participantes?.length && <span className="shrink-0 font-semibold text-noche">+{p.participantes.length}</span>}
                            </span>
                            {r.tareas > 0 && <span className="shrink-0 font-medium text-noche">{r.tareas} tarea{r.tareas === 1 ? "" : "s"}</span>}
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </div>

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
