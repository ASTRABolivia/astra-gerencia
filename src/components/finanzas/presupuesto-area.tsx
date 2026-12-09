import { BarraPresupuesto } from "@/components/finanzas/ui";
import { bs, entidad, type Presupuesto } from "@/lib/finanzas";
import { hoy } from "@/lib/formato";
import type { crearCliente } from "@/lib/supabase/server";

/**
 * Tarjeta con el presupuesto del año del área en cada entidad (ASTRA, OAS, Patiño) y lo gastado.
 * Solo aparece si Finanzas fijó alguno. Solo para jefes del área y admin.
 */
export async function PresupuestoArea({
  supabase,
  areaId,
  oscuro = false,
  className = "",
}: {
  supabase: Awaited<ReturnType<typeof crearCliente>>;
  areaId: string;
  oscuro?: boolean;
  className?: string;
}) {
  const anio = Number(hoy().slice(0, 4));
  const { data } = await supabase.from("fin_presupuestos").select("*").eq("area_id", areaId).eq("anio", anio).order("caja");
  const lista = (data ?? []) as Presupuesto[];
  if (!lista.length) return null;
  const filas = await Promise.all(
    lista.map(async (p) => {
      const { data: gastado } = await supabase.rpc("fin_gastado", { c: p.caja, a: areaId, an: anio });
      return { p, total: Number(p.monto), usado: Number(gastado ?? 0) };
    }),
  );
  return (
    <div className={`rounded-2xl p-5 ${oscuro ? "bg-noche text-white" : "bg-white ring-1 ring-linea"} ${className}`}>
      <p className={`text-xs font-semibold uppercase tracking-wide ${oscuro ? "text-dorado" : "text-gris"}`}>Presupuesto {anio}</p>
      <ul className="mt-1 divide-y divide-linea">
        {filas.map(({ p, total, usado }) => {
          const resto = total - usado;
          return (
            <li key={p.id} className="py-2.5 first:pt-1.5 last:pb-0">
              <p className={`text-sm ${oscuro ? "text-slate-300" : "text-gris"}`}>
                {lista.length > 1 && <span className={`mr-1 font-semibold ${oscuro ? "text-white" : "text-noche"}`}>{entidad(p.caja).texto}:</span>}
                Gastado <strong className={`text-lg tabular-nums ${oscuro ? "text-white" : "text-noche"}`}>{bs(usado)}</strong> de {bs(total)}
              </p>
              <div className="mt-2"><BarraPresupuesto usado={usado} total={total} /></div>
              <p className={`mt-2 text-sm font-semibold ${resto < 0 ? "text-rojo" : oscuro ? "text-dorado" : "text-emerald-700"}`}>
                {resto < 0 ? `Excedido por ${bs(-resto)}` : `Quedan ${bs(resto)}`}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
