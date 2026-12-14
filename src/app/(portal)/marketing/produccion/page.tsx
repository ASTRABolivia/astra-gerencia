import Link from "next/link";
import { Chip, ChipPilar, SeccionMkt, botonMkt, redesCortas, textoFormato } from "@/components/marketing/ui";
import { Avatar, ListaTareas } from "@/components/ui";
import { fecha, hoy, nombreDe } from "@/lib/formato";
import { obtenerMarketing } from "@/lib/marketing";
import { ESTADOS_PIEZA, SELECT_PIEZA, op, type Pieza } from "@/lib/marketing-opciones";
import { SELECT_TAREA, type Tarea } from "@/lib/tipos";

/** Marketing · Producción: el recorrido de cada publicación hasta tu visto bueno y su publicación. */
export default async function ProduccionPage({ searchParams }: { searchParams: Promise<{ mias?: string }> }) {
  const { mias } = await searchParams;
  const { supabase, perfil, jefe, marketing } = await obtenerMarketing();
  const hace30 = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  let consulta = supabase.from("mkt_piezas").select(SELECT_PIEZA).or(`estado.neq.publicado,fecha.gte.${hace30}`).order("fecha", { ascending: true, nullsFirst: false });
  if (mias === "1") consulta = consulta.eq("responsable_id", perfil.id);
  const [{ data }, { data: tareasData }] = await Promise.all([
    consulta,
    supabase.from("tareas").select(SELECT_TAREA).eq("area_id", marketing.id).is("pieza_id", null).neq("estado", "completada").order("fecha_entrega", { ascending: true, nullsFirst: false }),
  ]);
  const piezas = (data ?? []) as unknown as Pieza[];
  const tareas = (tareasData ?? []) as unknown as Tarea[];
  const dia = hoy();

  const columnas = [
    { titulo: "Ideas", estados: ["idea"], nota: "Sin responsable todavía" },
    { titulo: "En producción", estados: ["produccion", "cambios"], nota: "Diseño y audiovisual" },
    { titulo: jefe ? "Para tu visto bueno" : "En visto bueno", estados: ["revision"], nota: jefe ? "Aprueba o pide cambios" : "Esperando aprobación", destacada: jefe },
    { titulo: "Aprobadas y programadas", estados: ["aprobado", "programado"], nota: "Listas para salir" },
    { titulo: "Publicadas", estados: ["publicado"], nota: "Últimos 30 días" },
  ];

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          <Link href="/marketing/produccion" className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 ${mias !== "1" ? "bg-noche text-white ring-noche" : "bg-white text-noche ring-linea hover:bg-fondo"}`}>Todas</Link>
          <Link href="/marketing/produccion?mias=1" className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 ${mias === "1" ? "bg-noche text-white ring-noche" : "bg-white text-noche ring-linea hover:bg-fondo"}`}>Asignadas a mí</Link>
        </div>
        {jefe && <Link href="/marketing/piezas/nueva" className={botonMkt}>+ Nueva publicación</Link>}
      </div>

      <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <div className="grid min-w-[1100px] grid-cols-5 gap-3">
          {columnas.map((c) => {
            const lista = piezas.filter((p) => (c.estados as string[]).includes(p.estado));
            return (
              <section key={c.titulo} className={`flex flex-col rounded-2xl p-2.5 ${c.destacada ? "bg-violet-100 ring-2 ring-violet-400" : "bg-[#eceef4]"}`}>
                <header className="mb-2.5 rounded-xl bg-noche px-3.5 py-3">
                  <p className="flex items-baseline justify-between gap-2">
                    <span className="titulo-astra text-sm !text-white">{c.titulo}</span>
                    <span className="text-xs font-semibold text-slate-400">{lista.length}</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">{c.nota}</p>
                </header>
                <ul className="flex flex-1 flex-col gap-2">
                  {lista.length === 0 && <li className="px-2 py-6 text-center text-xs text-gris">Nada por aquí</li>}
                  {lista.map((p) => {
                    const tarde = p.fecha && p.fecha < dia && p.estado !== "publicado";
                    const porEntregar = p.fecha_entrega && ["idea", "produccion", "cambios"].includes(p.estado);
                    return (
                      <li key={p.id}>
                        <Link href={`/marketing/piezas/${p.id}`} className="block rounded-xl bg-white p-3 ring-1 ring-linea transition hover:-translate-y-0.5 hover:ring-violet-400">
                          <p className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wide text-violet-700">
                            {textoFormato(p.formato)}
                            {p.estado === "cambios" && <Chip clase={op(ESTADOS_PIEZA, "cambios").clase}>Con cambios</Chip>}
                          </p>
                          <p className="mt-1 text-sm font-semibold leading-snug text-noche">{p.titulo}</p>
                          <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <ChipPilar pilar={p.pilar} />
                            {p.redes.length > 0 && <span className="text-[11px] text-gris">{redesCortas(p.redes)}</span>}
                          </p>
                          <div className="mt-2 flex items-center justify-between gap-2 text-xs text-gris">
                            <span className="flex min-w-0 items-center gap-1.5">
                              <Avatar persona={p.responsable ?? null} />
                              <span className="truncate">{p.responsable ? nombreDe(p.responsable).split(" ")[0] : "Sin asignar"}</span>
                            </span>
                            <span className={`shrink-0 ${tarde ? "font-semibold text-rojo" : ""}`}>{p.fecha ? fecha(p.fecha) : "Sin fecha"}</span>
                          </div>
                          {porEntregar && (
                            <p className={`mt-1 text-[11px] ${p.fecha_entrega! < dia ? "font-semibold text-rojo" : "text-gris"}`}>
                              Entrega: {fecha(p.fecha_entrega)}{p.fecha_entrega! < dia ? " · atrasada" : ""}
                            </p>
                          )}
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

      <section className="mt-10">
        <SeccionMkt
          accion={jefe && <Link href={`/tareas/nueva?area=${marketing.id}`} className={`${botonMkt} !px-4 !py-2 text-xs`}>+ Tarea</Link>}
        >
          Tareas de Marketing ({tareas.length})
        </SeccionMkt>
        <ListaTareas tareas={tareas} vacio={jefe ? "No hay tareas abiertas en Marketing." : "No tienes tareas abiertas en Marketing."} />
      </section>
    </>
  );
}
