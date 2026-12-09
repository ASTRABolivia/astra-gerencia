import Image from "next/image";
import Link from "next/link";
import { BarraPresupuesto } from "@/components/finanzas/ui";
import { Boton, Formulario } from "@/components/formulario";
import { Tarjeta, campo, etiqueta } from "@/components/ui";
import { crearPeriodoOas, editarPeriodoOas } from "@/lib/acciones/finanzas";
import { MONTO_FESA, bs, sinGiros, suma, type PeriodoOas } from "@/lib/finanzas";
import { fecha } from "@/lib/formato";
import type { crearCliente } from "@/lib/supabase/server";
import logoOas from "../../../public/oas-logo.png";

function CamposPeriodo({ p, anio }: { p?: PeriodoOas; anio: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className={`${etiqueta} sm:col-span-2`}>
        Nombre del periodo
        <input name="nombre" required maxLength={80} defaultValue={p?.nombre ?? `Gestión ${anio}`} className={campo} />
      </label>
      <label className={etiqueta}>
        Monto (Bs)
        <input name="monto" required inputMode="decimal" defaultValue={Number(p?.monto ?? MONTO_FESA).toFixed(2).replace(".", ",")} className={campo} />
      </label>
      <label className={etiqueta}>
        Lo paga
        <input name="fuente" maxLength={80} defaultValue={p?.fuente ?? "FESA"} className={campo} />
      </label>
      <label className={etiqueta}>
        Desde
        <input name="fecha_inicio" type="date" defaultValue={p?.fecha_inicio ?? `${anio}-01-01`} className={campo} />
      </label>
      <label className={etiqueta}>
        Hasta
        <input name="fecha_fin" type="date" defaultValue={p?.fecha_fin ?? `${anio}-12-31`} className={campo} />
      </label>
      <label className={`${etiqueta} sm:col-span-2`}>
        Notas
        <input name="notas" defaultValue={p?.notas ?? ""} className={campo} placeholder="Ej.: Convenio con FESA para operación del observatorio" />
      </label>
    </div>
  );
}

/**
 * OAS: presupuesto de FESA como referencia. Compara el monto de FESA con los gastos
 * del OAS en las fechas del periodo (sin contar giros). Los ingresos se registran aparte.
 */
export async function ReferenciaFesa({
  supabase,
  jefe,
  anio,
  periodoId,
}: {
  supabase: Awaited<ReturnType<typeof crearCliente>>;
  jefe: boolean;
  anio: number;
  periodoId?: string;
}) {
  const { data: perData } = await supabase
    .from("oas_periodos")
    .select("*")
    .order("fecha_inicio", { ascending: false, nullsFirst: false })
    .order("creado_en", { ascending: false });
  const periodos = (perData ?? []) as PeriodoOas[];
  const periodo = periodos.find((p) => p.id === periodoId) ?? periodos[0] ?? null;

  let gastado = 0;
  if (periodo) {
    let q = supabase.from("fin_movimientos").select("monto, categoria").eq("caja", "oas").eq("tipo", "gasto");
    if (periodo.fecha_inicio) q = q.gte("fecha", periodo.fecha_inicio);
    if (periodo.fecha_fin) q = q.lte("fecha", periodo.fecha_fin);
    const { data } = await q;
    gastado = suma(sinGiros(data ?? []));
  }
  const total = Number(periodo?.monto ?? 0);
  const resto = total - gastado;

  return (
    <div className="mb-8 overflow-hidden rounded-3xl bg-noche text-white">
      <div className="flex flex-wrap items-center gap-6 px-6 py-6 sm:px-8">
        <Image src={logoOas} alt="Logo del Observatorio Astronómico San Agustín" sizes="220px" className="h-auto w-36 sm:w-44" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-dorado">Referencia {periodo?.fuente ?? "FESA"}{periodo ? ` · ${periodo.nombre}` : ""}</p>
          {periodo ? (
            <>
              <p className="mt-1.5 text-sm text-slate-300">
                Gastado <strong className="text-xl tabular-nums text-white">{bs(gastado)}</strong> de {bs(total)} que paga {periodo.fuente}
                {periodo.fecha_fin && <> · hasta el {fecha(periodo.fecha_fin)}</>}
              </p>
              <div className="mt-2 max-w-xl"><BarraPresupuesto usado={gastado} total={total} /></div>
              <p className={`mt-2 text-sm font-semibold ${resto < 0 ? "text-[#f3a59e]" : "text-dorado"}`}>
                {resto < 0 ? `Se pasó de la referencia por ${bs(-resto)}` : `Quedan ${bs(resto)} de la referencia`}
              </p>
            </>
          ) : (
            <p className="mt-1.5 text-sm text-slate-300">
              Crea el periodo con el monto que paga FESA (Bs 8.880,80) para comparar los gastos del observatorio con esa referencia.
            </p>
          )}
          <p className="mt-2 text-xs text-slate-400">
            Es solo una referencia: el aporte de FESA regístralo como ingreso del OAS y, si hace falta, haz giros internos a ASTRA o Patiño.
          </p>
          {periodos.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {periodos.map((p) => (
                <Link key={p.id} href={`/finanzas/oas?periodo=${p.id}`} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${p.id === periodo?.id ? "bg-dorado text-noche" : "bg-white/10 text-white hover:bg-white/20"}`}>
                  {p.nombre}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
      {jefe && (
        <div className="bg-white/5 px-6 py-4 sm:px-8">
          <Tarjeta className="!p-4">
            {periodo && (
              <details>
                <summary className="cursor-pointer text-sm font-semibold text-noche">Editar el periodo {periodo.nombre}</summary>
                <Formulario accion={editarPeriodoOas.bind(null, periodo.id)} className="mt-4">
                  <CamposPeriodo p={periodo} anio={anio} />
                  <Boton variante="secundario" className="mt-4">Guardar periodo</Boton>
                </Formulario>
              </details>
            )}
            <details className={periodo ? "mt-3 border-t border-linea pt-3" : ""} open={!periodo}>
              <summary className="cursor-pointer text-sm font-semibold text-noche">{periodo ? "Nuevo periodo (otra gestión)" : "Crear el periodo de FESA"}</summary>
              <Formulario accion={crearPeriodoOas} className="mt-4">
                <CamposPeriodo anio={periodo ? anio + 1 : anio} />
                <Boton variante="secundario" className="mt-4">Crear periodo</Boton>
              </Formulario>
            </details>
          </Tarjeta>
        </div>
      )}
    </div>
  );
}
