import Link from "next/link";
import { Barra, ListaTareas, Tarjeta } from "@/components/ui";
import { estaVencida, hoy, nombreDe, puedeCrearTareas, sumarDias } from "@/lib/formato";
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
  const mias = tareas.filter((t) => t.responsable_id === perfil.id);
  const abiertas = mias.filter((t) => t.estado !== "completada");
  const vencidas = abiertas.filter(estaVencida);
  const semana = abiertas.filter((t) => t.fecha_entrega && t.fecha_entrega >= hoyStr && t.fecha_entrega <= enUnaSemana);
  const completadas = mias.filter((t) => t.estado === "completada").length;

  const ve_equipo = perfil.rol !== "miembro";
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
    { texto: "Tareas abiertas", valor: abiertas.length, clase: "text-slate-900" },
    { texto: "Vencidas", valor: vencidas.length, clase: vencidas.length ? "text-rose-600" : "text-slate-900" },
    { texto: "Entregas en 7 días", valor: semana.length, clase: "text-amber-600" },
    { texto: "Completadas", valor: completadas, clase: "text-emerald-600" },
  ];

  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">
            {new Intl.DateTimeFormat("es-BO", { weekday: "long", day: "numeric", month: "long", timeZone: "America/La_Paz" }).format(new Date())}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Hola, {nombreDe(perfil).split(" ")[0]}</h1>
        </div>
        {puedeCrearTareas(perfil) && (
          <Link href="/tareas/nueva" className="rounded-lg bg-[var(--marca)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--marca-oscuro)]">
            + Nueva tarea
          </Link>
        )}
      </div>

      <div className="mb-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cifras.map((c) => (
          <Tarjeta key={c.texto}>
            <p className="text-xs font-medium text-slate-500">{c.texto}</p>
            <p className={`mt-1 text-3xl font-semibold tabular-nums ${c.clase}`}>{c.valor}</p>
          </Tarjeta>
        ))}
      </div>

      {ve_equipo && porArea.size > 0 && (
        <section className="mb-10">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
            {perfil.rol === "admin" ? "Avance por área" : "Avance de tu área"}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[...porArea.entries()].map(([id, a]) => (
              <Link key={id} href={`/tareas?area=${id}`}>
                <Tarjeta className="transition hover:ring-slate-300">
                  <div className="flex items-baseline justify-between">
                    <p className="font-medium">{a.nombre}</p>
                    <p className="text-xs text-slate-500">
                      {a.hechas}/{a.total} hechas
                    </p>
                  </div>
                  <div className="mt-3">
                    <Barra valor={Math.round(a.avance / a.total)} />
                  </div>
                  {a.vencidas > 0 && <p className="mt-2 text-xs font-medium text-rose-600">{a.vencidas} vencida(s)</p>}
                </Tarjeta>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Mis tareas abiertas</h2>
          <Link href="/tareas?ver=mias" className="text-sm text-[var(--marca)] hover:underline">
            Ver todas las mías →
          </Link>
        </div>
        <ListaTareas tareas={abiertas} vacio="No tienes tareas abiertas. ¡Buen trabajo!" />
      </section>
    </>
  );
}
