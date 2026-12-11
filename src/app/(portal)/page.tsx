import Link from "next/link";
import { Barra, ListaTareas, Pastilla, Seccion, Tarjeta, botonPrincipal } from "@/components/ui";
import { esAdmin, estaVencida, hoy, nombreDe, puedeCrearTareas, sumarDias } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { SELECT_TAREA, type Tarea } from "@/lib/tipos";
import { Chip, ChipPilar, textoFormato } from "@/components/marketing/ui";
import { ESTADOS_PIEZA, SELECT_PIEZA, TIPOS_EVENTO, op, type Pieza } from "@/lib/marketing-opciones";
import { fecha } from "@/lib/formato";
import { controla, controlaAlgo } from "@/lib/inventario";

export default async function InicioPage() {
  const { supabase, perfil } = await obtenerSesion();
  const { data } = await supabase
    .from("tareas")
    .select(SELECT_TAREA)
    .order("fecha_entrega", { ascending: true, nullsFirst: false });
  const tareas = (data ?? []) as unknown as Tarea[];

  // Marketing: mis publicaciones, lo que espera visto bueno y mis guiones (RLS deja ver solo si corresponde).
  const [{ data: misPiezas }, { data: porAprobar }, { data: guiones }, { data: eventosData }, { data: pedidosInv }] = await Promise.all([
    supabase.from("mkt_piezas").select(SELECT_PIEZA).eq("responsable_id", perfil.id).neq("estado", "publicado").order("fecha", { ascending: true, nullsFirst: false }),
    supabase.from("mkt_piezas").select("id").eq("estado", "revision"),
    supabase.from("mkt_grabacion_videos").select("id, titulo, estado_guion, grabacion:mkt_grabaciones!inner(id, fecha, productor_id)").in("estado_guion", ["pendiente", "cambios", "revision"]),
    // Próximos eventos de toda ASTRA (todo el equipo los ve).
    supabase.from("eventos").select("id, titulo, tipo, fecha, fecha_fin, hora, lugar, area:areas(nombre)").or(`fecha.gte.${hoy()},fecha_fin.gte.${hoy()}`).order("fecha").limit(8),
    // Inventario: pedidos que esperan a quien controla (jefes y admin).
    controlaAlgo(perfil) ? supabase.from("inv_pedidos").select("area_id").in("estado", ["pendiente", "aprobado"]) : Promise.resolve({ data: [] }),
  ]);
  const pedidosPorAtender = (pedidosInv ?? []).filter((p: { area_id: string | null }) => controla(perfil, p.area_id)).length;
  const proximos = (eventosData ?? []) as unknown as { id: string; titulo: string; tipo: string; fecha: string; fecha_fin: string | null; hora: string | null; lugar: string | null; area: { nombre: string } | null }[];
  const piezas = (misPiezas ?? []) as unknown as Pieza[];
  const jefeMkt = perfil.rol === "admin" || perfil.areas.some((a) => a.rol_area === "jefe" && a.area?.clave === "marketing");
  const listaGuiones = (guiones ?? []) as unknown as { id: string; titulo: string; estado_guion: string; grabacion: { id: string; fecha: string; productor_id: string | null } }[];
  const misGuiones = listaGuiones.filter((g) => g.grabacion.productor_id === perfil.id && g.estado_guion !== "revision");
  const guionesPorAprobar = jefeMkt ? listaGuiones.filter((g) => g.estado_guion === "revision").length : 0;
  const piezasPorAprobar = jefeMkt ? (porAprobar ?? []).length : 0;

  const hoyStr = hoy();
  const enUnaSemana = sumarDias(hoyStr, 7);
  const mias = tareas.filter((t) => t.responsable_id === perfil.id || t.participantes?.some((p) => p.perfil_id === perfil.id));
  const abiertas = mias.filter((t) => t.estado !== "completada");
  const vencidas = abiertas.filter(estaVencida);
  const semana = abiertas.filter((t) => t.fecha_entrega && t.fecha_entrega >= hoyStr && t.fecha_entrega <= enUnaSemana);
  const completadas = mias.filter((t) => t.estado === "completada").length;

  const ve_equipo = puedeCrearTareas(perfil);
  const porArea = new Map<string, { nombre: string; total: number; hechas: number; vencidas: number; avance: number }>();
  if (ve_equipo) {
    for (const t of tareas) {
      const a = porArea.get(t.area_id) ?? { nombre: t.area?.nombre ?? "—", total: 0, hechas: 0, vencidas: 0, avance: 0 };
      a.total++;
      a.avance += t.avance;
      if (t.estado === "completada") a.hechas++;
      if (estaVencida(t)) a.vencidas++;
      porArea.set(t.area_id, a);
    }
  }

  const cifras = [
    { texto: "Tareas abiertas", valor: abiertas.length, destacada: false },
    { texto: "Entregas en 7 días", valor: semana.length, destacada: false },
    { texto: "Completadas", valor: completadas, destacada: false },
    { texto: "Vencidas", valor: vencidas.length, destacada: true },
  ];

  const fechaHoy = new Intl.DateTimeFormat("es-BO", { weekday: "long", day: "numeric", month: "long", timeZone: "America/La_Paz" }).format(new Date());

  return (
    <>
      <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
        <div>
          <Pastilla>{fechaHoy.charAt(0).toUpperCase() + fechaHoy.slice(1)}</Pastilla>
          <h1 className="titulo-astra mt-4 text-4xl sm:text-5xl">Hola, {nombreDe(perfil).split(" ")[0]}</h1>
          <p className="mt-3 text-base font-medium text-rojo">
            {ve_equipo ? "Así va el trabajo del equipo" : "Así van tus tareas"}
          </p>
        </div>
        {puedeCrearTareas(perfil) && (
          <Link href="/tareas/nueva" className={botonPrincipal}>
            + Nueva tarea
          </Link>
        )}
      </div>

      <div className="mb-12 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cifras.map((c) => (
          <div
            key={c.texto}
            className={`rounded-2xl p-5 ${c.destacada ? "bg-noche text-white" : "bg-white ring-1 ring-linea"}`}
          >
            <p className={`text-sm font-medium ${c.destacada ? "text-dorado" : "text-gris"}`}>{c.texto}</p>
            <p className={`mt-2 text-4xl font-extrabold tabular-nums ${c.destacada ? "text-white" : "text-noche"}`}>{c.valor}</p>
          </div>
        ))}
      </div>

      {ve_equipo && porArea.size > 0 && (
        <section className="mb-12">
          <Seccion className="mb-4">{esAdmin(perfil) ? "Avance por área" : "Avance de tus tareas por área"}</Seccion>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[...porArea.entries()].map(([id, a]) => (
              <Link key={id} href={`/tareas?area=${id}`}>
                <Tarjeta className="h-full transition hover:ring-noche">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-lg font-semibold text-noche">{a.nombre}</p>
                    <p className="text-xs text-gris">
                      {a.hechas}/{a.total} hechas
                    </p>
                  </div>
                  <div className="mt-4">
                    <Barra valor={Math.round(a.avance / a.total)} />
                  </div>
                  {a.vencidas > 0 && <p className="mt-3 text-xs font-medium text-rojo">{a.vencidas} vencida(s)</p>}
                </Tarjeta>
              </Link>
            ))}
          </div>
        </section>
      )}

      {(piezasPorAprobar > 0 || guionesPorAprobar > 0) && (
        <Link href="/marketing/produccion" className="mb-8 flex items-center justify-between gap-3 rounded-2xl bg-violet-600 px-5 py-4 text-white transition hover:bg-violet-700">
          <span className="font-semibold">
            Marketing espera tu visto bueno: {piezasPorAprobar > 0 && `${piezasPorAprobar} publicación${piezasPorAprobar === 1 ? "" : "es"}`}
            {piezasPorAprobar > 0 && guionesPorAprobar > 0 && " y "}
            {guionesPorAprobar > 0 && `${guionesPorAprobar} guion${guionesPorAprobar === 1 ? "" : "es"}`}
          </span>
          <span aria-hidden>→</span>
        </Link>
      )}

      {(piezas.length > 0 || misGuiones.length > 0) && (
        <section className="mb-10">
          <div className="mb-4 flex items-center justify-between">
            <Seccion>Mis publicaciones de Marketing</Seccion>
            <Link href="/marketing/produccion?mias=1" className="text-sm font-medium text-rojo hover:underline">Ver en Producción →</Link>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {piezas.map((p) => {
              const est = op(ESTADOS_PIEZA, p.estado);
              return (
                <li key={p.id}>
                  <Link href={`/marketing/piezas/${p.id}`} className="block h-full rounded-2xl bg-white p-4 ring-1 ring-linea transition hover:ring-violet-400">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-violet-700">{textoFormato(p.formato)}{p.campana && <span className="normal-case text-gris"> · {p.campana.nombre}</span>}</p>
                    <p className="mt-1 font-semibold text-noche">{p.titulo}</p>
                    <p className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Chip clase={est.clase}>{est.texto}</Chip>
                      <ChipPilar pilar={p.pilar} />
                      <span className="text-xs text-gris">{p.fecha ? `Sale el ${fecha(p.fecha)}` : "Sin fecha"}</span>
                    </p>
                  </Link>
                </li>
              );
            })}
            {misGuiones.map((g) => (
              <li key={g.id}>
                <Link href={`/marketing/grabaciones/${g.grabacion.id}`} className="block h-full rounded-2xl bg-white p-4 ring-1 ring-linea transition hover:ring-violet-400">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-violet-700">Guion · grabación del {fecha(g.grabacion.fecha)}</p>
                  <p className="mt-1 font-semibold text-noche">{g.titulo}</p>
                  <p className="mt-2"><Chip clase={g.estado_guion === "cambios" ? "bg-amber-100 text-amber-800" : "bg-[#eef0f5] text-noche"}>{g.estado_guion === "cambios" ? "Con cambios" : "Por escribir"}</Chip></p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {pedidosPorAtender > 0 && (
        <Link href="/inventario/control" className="mb-6 flex items-center justify-between gap-3 rounded-2xl bg-[#fbf0d9] px-5 py-4 text-sm text-[#7a5410] ring-1 ring-[#f0dcae] hover:ring-[#7a5410]">
          <span><b>Inventario:</b> {pedidosPorAtender} pedido{pedidosPorAtender === 1 ? "" : "s"} esperan tu revisión o entrega.</span>
          <span className="font-semibold">Ver →</span>
        </Link>
      )}

      {proximos.length > 0 && (
        <section id="eventos" className="mb-10 scroll-mt-6">
          <Seccion className="mb-4">Próximos eventos de ASTRA</Seccion>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {proximos.map((e) => (
              <li key={e.id} className="rounded-2xl bg-white p-4 ring-1 ring-linea">
                <p className="text-xs font-bold uppercase tracking-wide text-rojo">
                  {fecha(e.fecha)}{e.fecha_fin && e.fecha_fin !== e.fecha ? ` – ${fecha(e.fecha_fin)}` : ""}{e.hora ? ` · ${e.hora.slice(0, 5)}` : ""}
                </p>
                <p className="mt-1 font-semibold leading-snug text-noche">{e.titulo}</p>
                <p className="mt-1 text-xs text-gris">
                  {op(TIPOS_EVENTO, e.tipo).texto} · {e.area?.nombre ?? "—"}{e.lugar ? ` · ${e.lugar}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="mb-4 flex items-center justify-between">
          <Seccion>Mis tareas abiertas</Seccion>
          <Link href="/tareas?ver=mias" className="text-sm font-medium text-rojo hover:underline">
            Ver todas las mías →
          </Link>
        </div>
        <ListaTareas tareas={abiertas} vacio="No tienes tareas abiertas. ¡Buen trabajo!" />
      </section>
    </>
  );
}
