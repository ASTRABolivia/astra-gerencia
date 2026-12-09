import Link from "next/link";
import { BarraPresupuesto, Cifra, SeccionFin } from "@/components/finanzas/ui";
import { Boton, Formulario } from "@/components/formulario";
import { Tarjeta, campo, etiqueta } from "@/components/ui";
import { guardarPresupuesto } from "@/lib/acciones/finanzas";
import { bs, entidad, entidadDeRuta, obtenerFinanzas, suma, type Presupuesto } from "@/lib/finanzas";
import { hoy } from "@/lib/formato";

/** Finanzas · Presupuesto anual de cada área en una entidad, frente a lo gastado. */
export default async function PresupuestosPage({
  params,
  searchParams,
}: {
  params: Promise<{ entidad: string }>;
  searchParams: Promise<{ anio?: string }>;
}) {
  const caja = entidadDeRuta((await params).entidad);
  const e = entidad(caja);
  const sp = await searchParams;
  const { supabase, jefe } = await obtenerFinanzas();
  const actual = Number(hoy().slice(0, 4));
  const anio = Number(sp.anio) >= 2020 && Number(sp.anio) <= 2100 ? Number(sp.anio) : actual;

  const [{ data: areasData }, { data: presData }, { data: gastos }] = await Promise.all([
    supabase.from("areas").select("id, nombre").order("nombre"),
    supabase.from("fin_presupuestos").select("*").eq("caja", caja).eq("anio", anio),
    supabase.from("fin_movimientos").select("area_id, monto").eq("caja", caja).eq("tipo", "gasto").neq("categoria", "giro").gte("fecha", `${anio}-01-01`).lt("fecha", `${anio + 1}-01-01`),
  ]);
  const areas = areasData ?? [];
  const pres = (presData ?? []) as Presupuesto[];
  const filas = areas.map((a) => {
    const p = pres.find((x) => x.area_id === a.id);
    const gastado = suma((gastos ?? []).filter((g) => g.area_id === a.id));
    return { area: a, presupuesto: p, monto: Number(p?.monto ?? 0), gastado };
  });
  const general = suma((gastos ?? []).filter((g) => !g.area_id));
  const totalPres = suma(pres);
  const totalGastado = filas.reduce((t, f) => t + f.gastado, 0);

  return (
    <>
      <div className="mb-5 flex items-center gap-2">
        <Link href={`/finanzas/${caja}/presupuestos?anio=${anio - 1}`} aria-label="Año anterior" className="flex size-9 items-center justify-center rounded-full bg-white text-lg font-bold text-noche ring-1 ring-linea hover:bg-fondo">‹</Link>
        <h2 className="titulo-astra min-w-32 text-center text-lg">Gestión {anio}</h2>
        <Link href={`/finanzas/${caja}/presupuestos?anio=${anio + 1}`} aria-label="Año siguiente" className="flex size-9 items-center justify-center rounded-full bg-white text-lg font-bold text-noche ring-1 ring-linea hover:bg-fondo">›</Link>
      </div>

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra tono="noche" valor={bs(totalPres)} texto={`Presupuesto de áreas · ${e.texto}`} />
        <Cifra tono="rojo" valor={bs(totalGastado)} texto="Gastado por las áreas" />
        <Cifra valor={bs(totalPres - totalGastado)} texto="Disponible" tono={totalPres - totalGastado < 0 ? "alerta" : "normal"} />
        <Cifra valor={bs(general)} texto="Gastos generales" detalle="Sin área asignada" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {filas.map((f) => {
          const pasado = f.monto > 0 && f.gastado > f.monto;
          return (
            <Tarjeta key={f.area.id}>
              <div className="flex items-start justify-between gap-3">
                <h3 className="titulo-astra text-base">{f.area.nombre}</h3>
                {pasado && <span className="rounded-full bg-rojo px-2.5 py-0.5 text-xs font-bold text-white">Excedido</span>}
              </div>
              {f.presupuesto ? (
                <>
                  <p className="mt-3 flex items-baseline justify-between gap-2 text-sm">
                    <span className="text-gris">Gastado</span>
                    <span><strong className="text-lg tabular-nums text-noche">{bs(f.gastado)}</strong> <span className="text-gris">de {bs(f.monto)}</span></span>
                  </p>
                  <div className="mt-2"><BarraPresupuesto usado={f.gastado} total={f.monto} /></div>
                  <p className={`mt-2 text-sm font-semibold ${pasado ? "text-rojo" : "text-emerald-700"}`}>
                    {pasado ? `Se pasó por ${bs(f.gastado - f.monto)}` : `Quedan ${bs(f.monto - f.gastado)}`}
                  </p>
                  {f.presupuesto.notas && <p className="mt-2 text-xs text-gris">{f.presupuesto.notas}</p>}
                </>
              ) : (
                <p className="mt-3 text-sm text-gris">
                  Sin presupuesto para {anio}.{f.gastado > 0 && <> Lleva gastado <strong className="text-noche">{bs(f.gastado)}</strong>.</>}
                </p>
              )}
              {jefe && (
                <details className="mt-4 border-t border-linea pt-3">
                  <summary className="cursor-pointer text-sm font-semibold text-noche">{f.presupuesto ? "Cambiar presupuesto" : "Fijar presupuesto"}</summary>
                  <Formulario accion={guardarPresupuesto} className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                    <input type="hidden" name="caja" value={caja} />
                    <input type="hidden" name="area_id" value={f.area.id} />
                    <input type="hidden" name="anio" value={anio} />
                    <label className={etiqueta}>
                      Monto {anio} (Bs)
                      <input name="monto" required inputMode="decimal" defaultValue={f.presupuesto ? Number(f.monto).toFixed(2).replace(".", ",") : ""} className={campo} placeholder="0,00" />
                    </label>
                    <Boton variante="secundario">Guardar</Boton>
                    <label className={`${etiqueta} sm:col-span-2`}>
                      Notas
                      <input name="notas" defaultValue={f.presupuesto?.notas ?? ""} className={campo} placeholder="Qué cubre este presupuesto" />
                    </label>
                  </Formulario>
                </details>
              )}
            </Tarjeta>
          );
        })}
      </div>
      <p className="mt-6 text-sm text-gris">
        Lo gastado se calcula con los gastos de {e.texto} registrados en <Link href={`/finanzas/${caja}/movimientos`} className="font-semibold text-rojo hover:underline">Ingresos y gastos</Link> con esa área (sin contar giros). Cada entidad tiene sus propios presupuestos. El jefe de cada área ve su presupuesto en la pestaña del área (los miembros no lo ven).
        {!jefe && " Solo el jefe de Finanzas fija los presupuestos."}
      </p>
    </>
  );
}
