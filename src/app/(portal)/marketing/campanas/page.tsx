import Link from "next/link";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { CamposCampana, type Campana } from "@/components/marketing/campos-campana";
import { Chip, ChipPilar, SeccionMkt } from "@/components/marketing/ui";
import { Tarjeta } from "@/components/ui";
import { borrarCampana, crearCampana, editarCampana } from "@/lib/acciones/marketing";
import { fecha, hoy } from "@/lib/formato";
import { obtenerMarketing } from "@/lib/marketing";
import { PROMOCIONA, SELECT_EVENTO, op, type Evento } from "@/lib/marketing-opciones";

/** Marketing · Campañas: por pilar y área que promocionan, con sus publicaciones y tareas. */
export default async function CampanasPage({ searchParams }: { searchParams: Promise<{ evento?: string; terminadas?: string }> }) {
  const { evento, terminadas } = await searchParams;
  const { supabase, jefe, marketing } = await obtenerMarketing();
  const [{ data: cData }, { data: evData }, { data: piezas }, { data: tareas }] = await Promise.all([
    supabase.from("iniciativas").select("*").eq("area_id", marketing.id).order("estado").order("fecha_inicio", { ascending: false, nullsFirst: false }),
    supabase.from("eventos").select(SELECT_EVENTO).gte("fecha", hoy().slice(0, 8) + "01").order("fecha"),
    supabase.from("mkt_piezas").select("iniciativa_id, estado").not("iniciativa_id", "is", null),
    supabase.from("tareas").select("iniciativa_id, estado").eq("area_id", marketing.id).is("pieza_id", null).not("iniciativa_id", "is", null),
  ]);
  const campanas = (cData ?? []) as Campana[];
  const eventos = (evData ?? []) as unknown as Evento[];
  const visibles = campanas.filter((c) => c.estado === "activa" || terminadas === "1");
  const eventoDe = (id: string | null) => (id ? eventos.find((e) => e.id === id) : null);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div>
        <SeccionMkt
          accion={
            campanas.some((c) => c.estado === "terminada") && (
              <Link href={terminadas === "1" ? "/marketing/campanas" : "/marketing/campanas?terminadas=1"} className="text-xs font-semibold text-violet-700 hover:underline">
                {terminadas === "1" ? "Ocultar terminadas" : "Ver también las terminadas"}
              </Link>
            )
          }
        >
          Campañas ({visibles.length})
        </SeccionMkt>
        {visibles.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-gris">Aún no hay campañas activas.</p>}
        <ul className="space-y-4">
          {visibles.map((c) => {
              const pz = (piezas ?? []).filter((p) => p.iniciativa_id === c.id);
              const tar = (tareas ?? []).filter((t) => t.iniciativa_id === c.id && t.estado !== "completada").length;
              const ev = eventoDe(c.evento_id);
              return (
                <li key={c.id}>
                  <Tarjeta className="!p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-1.5">
                          {c.pilar && <ChipPilar pilar={c.pilar} />}
                          {c.promociona && <Chip>{op(PROMOCIONA, c.promociona).texto}{c.aliado && ` · ${c.aliado}`}</Chip>}
                          {c.estado === "terminada" && <Chip>Terminada</Chip>}
                        </p>
                        <p className="mt-1.5 text-lg font-bold text-noche">{c.nombre}</p>
                        {c.descripcion && <p className="text-sm text-gris">{c.descripcion}</p>}
                        <p className="mt-1 text-xs text-gris">
                          {c.fecha_inicio || c.fecha_fin ? `${c.fecha_inicio ? fecha(c.fecha_inicio) : "…"} – ${c.fecha_fin ? fecha(c.fecha_fin) : "…"}` : "Sin fechas"}
                          {ev && <> · Evento: <strong className="text-noche">{ev.titulo}</strong> ({fecha(ev.fecha)})</>}
                        </p>
                      </div>
                      <div className="text-right text-xs text-gris">
                        <p><strong className="text-noche">{pz.length}</strong> publicaciones · {pz.filter((p) => p.estado === "publicado").length} publicadas</p>
                        <p><strong className="text-noche">{tar}</strong> tareas activas</p>
                      </div>
                    </div>
                    {jefe && (
                      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-linea pt-3 text-xs font-semibold">
                        <Link href={`/marketing/piezas/nueva?campana=${c.id}`} className="text-violet-700 hover:underline">+ Publicación</Link>
                        <Link href={`/tareas/nueva?area=${marketing.id}&iniciativa=${c.id}`} className="text-violet-700 hover:underline">+ Tarea</Link>
                        <details className="w-full">
                          <summary className="cursor-pointer text-gris">Editar campaña</summary>
                          <Formulario accion={editarCampana.bind(null, c.id)} className="mt-3 space-y-3 font-normal">
                            <CamposCampana c={c} eventos={eventos} />
                            <label className="flex items-center gap-2 text-sm text-noche">
                              <input type="checkbox" name="estado" value="terminada" defaultChecked={c.estado === "terminada"} className="size-4 accent-violet-600" />
                              Marcar como terminada
                            </label>
                            <div className="flex flex-wrap items-center gap-3">
                              <Boton>Guardar</Boton>
                              <BotonConfirmar accion={borrarCampana.bind(null, c.id)} pregunta={`¿Borrar la campaña “${c.nombre}”?`}>Borrar</BotonConfirmar>
                            </div>
                          </Formulario>
                        </details>
                      </div>
                    )}
                  </Tarjeta>
                </li>
              );
            })}
        </ul>
      </div>
      {jefe && (
        <Tarjeta className="h-fit">
          <SeccionMkt>Nueva campaña</SeccionMkt>
          <Formulario accion={crearCampana} className="space-y-3">
            <CamposCampana eventos={eventos} eventoInicial={evento} />
            <Boton>Crear campaña</Boton>
          </Formulario>
        </Tarjeta>
      )}
    </div>
  );
}
