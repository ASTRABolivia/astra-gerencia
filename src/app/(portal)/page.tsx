import Link from "next/link";
import { Barra, ListaTareas, Pastilla, Seccion, Tarjeta, botonPrincipal } from "@/components/ui";
import { esAdmin, estaVencida, hoy, nombreDe, puedeCrearTareas, sumarDias } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { SELECT_TAREA, type Tarea } from "@/lib/tipos";

export default async function InicioPage() {
  const { supabase, perfil } = await obtenerSesion();
  const { data } = await supabase
    .from("tareas")
    .select(SELECT_TAREA)
    .order("fecha_entrega", { ascending: true, nullsFirst: false });
  const tareas = (data ?? []) as unknown as Tarea[];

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
