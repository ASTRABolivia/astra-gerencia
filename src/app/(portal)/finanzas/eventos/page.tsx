import { EventosArea } from "@/components/eventos";
import { SeccionFin } from "@/components/finanzas/ui";
import { Tarjeta } from "@/components/ui";
import { bs, entidad, esGiro, obtenerFinanzas, textoEvento, type EventoFin } from "@/lib/finanzas";

type FilaMov = { caja: string; tipo: "ingreso" | "gasto"; monto: number; categoria: string; evento: EventoFin | null };
type FilaSol = { monto: number; estado: string; evento: EventoFin | null };

/** Finanzas · Dinero vinculado a cada evento (de todas las áreas) y eventos del área. */
export default async function FinanzasEventosPage() {
  const { supabase, finanzas, jefe, perfil } = await obtenerFinanzas();
  const EV = "evento:eventos(id, titulo, fecha, area:areas(nombre))";
  const [{ data: movs }, { data: sols }] = await Promise.all([
    supabase.from("fin_movimientos").select(`caja, tipo, monto, categoria, ${EV}`).not("evento_id", "is", null),
    supabase.from("fin_solicitudes").select(`monto, estado, ${EV}`).not("evento_id", "is", null).in("estado", ["pendiente", "aprobada"]),
  ]);

  type Resumen = { evento: EventoFin; ingresos: number; gastos: number; porPagar: number; cajas: Set<string> };
  const porEvento = new Map<string, Resumen>();
  const fila = (e: EventoFin) => {
    if (!porEvento.has(e.id)) porEvento.set(e.id, { evento: e, ingresos: 0, gastos: 0, porPagar: 0, cajas: new Set() });
    return porEvento.get(e.id)!;
  };
  for (const m of (movs ?? []) as unknown as FilaMov[]) {
    if (!m.evento || esGiro(m)) continue;
    const r = fila(m.evento);
    r[m.tipo === "ingreso" ? "ingresos" : "gastos"] += Number(m.monto);
    r.cajas.add(m.caja);
  }
  for (const s of (sols ?? []) as unknown as FilaSol[]) {
    if (s.evento) fila(s.evento).porPagar += Number(s.monto);
  }
  const resumen = [...porEvento.values()].sort((a, b) => b.evento.fecha.localeCompare(a.evento.fecha));

  return (
    <>
      <Tarjeta className="mb-8">
        <SeccionFin>Dinero por evento</SeccionFin>
        <p className="-mt-2 mb-4 text-sm text-gris">
          Ingresos, gastos y solicitudes vinculados a cada evento (de todas las áreas). Para vincular, elige el evento al registrar un movimiento, un cobro o pago, o al pedir fondos.
        </p>
        {resumen.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-gris">Todavía no hay dinero vinculado a ningún evento.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-linea text-left text-xs uppercase tracking-wide text-gris">
                  <th className="py-2 pr-3 font-semibold">Evento</th>
                  <th className="py-2 pr-3 text-right font-semibold">Ingresos</th>
                  <th className="py-2 pr-3 text-right font-semibold">Gastos</th>
                  <th className="py-2 pr-3 text-right font-semibold">Resultado</th>
                  <th className="py-2 text-right font-semibold">Solicitudes por pagar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {resumen.map((r) => {
                  const neto = r.ingresos - r.gastos;
                  return (
                    <tr key={r.evento.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-noche">{textoEvento(r.evento)}</p>
                        <p className="text-xs text-gris">
                          {r.evento.area?.nombre ?? "—"}
                          {r.cajas.size > 0 && ` · ${[...r.cajas].map((c) => entidad(c).texto).join(", ")}`}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums text-emerald-700">{r.ingresos ? bs(r.ingresos) : "—"}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums text-rojo">{r.gastos ? bs(r.gastos) : "—"}</td>
                      <td className={`py-2.5 pr-3 text-right font-bold tabular-nums ${neto < 0 ? "text-rojo" : "text-noche"}`}>{bs(neto)}</td>
                      <td className="py-2.5 text-right tabular-nums text-[#7a5410]">{r.porPagar ? bs(r.porPagar) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
      <EventosArea supabase={supabase} areaId={finanzas.id} perfil={perfil} jefe={jefe} />
    </>
  );
}
