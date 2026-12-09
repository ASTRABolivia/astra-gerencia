import { BarraPresupuesto } from "@/components/finanzas/ui";
import { bs } from "@/lib/finanzas";
import { hoy } from "@/lib/formato";
import type { crearCliente } from "@/lib/supabase/server";

/** Tarjeta con el presupuesto del año del área y lo gastado (solo si Finanzas lo fijó). Solo para jefes del área y admin. */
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
  const [{ data: p }, { data: gastado }] = await Promise.all([
    supabase.from("fin_presupuestos").select("monto").eq("area_id", areaId).eq("anio", anio).maybeSingle(),
    supabase.rpc("fin_gastado", { a: areaId, an: anio }),
  ]);
  if (!p) return null;
  const total = Number(p.monto);
  const usado = Number(gastado ?? 0);
  const resto = total - usado;
  return (
    <div className={`rounded-2xl p-5 ${oscuro ? "bg-noche text-white" : "bg-white ring-1 ring-linea"} ${className}`}>
      <p className={`text-xs font-semibold uppercase tracking-wide ${oscuro ? "text-dorado" : "text-gris"}`}>Presupuesto {anio}</p>
      <p className={`mt-1.5 text-sm ${oscuro ? "text-slate-300" : "text-gris"}`}>
        Gastado <strong className={`text-lg tabular-nums ${oscuro ? "text-white" : "text-noche"}`}>{bs(usado)}</strong> de {bs(total)}
      </p>
      <div className="mt-2"><BarraPresupuesto usado={usado} total={total} /></div>
      <p className={`mt-2 text-sm font-semibold ${resto < 0 ? "text-rojo" : oscuro ? "text-dorado" : "text-emerald-700"}`}>
        {resto < 0 ? `Excedido por ${bs(-resto)}` : `Quedan ${bs(resto)}`}
      </p>
    </div>
  );
}
