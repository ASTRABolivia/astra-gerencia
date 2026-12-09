import Image from "next/image";
import Link from "next/link";
import { CamposMovimiento } from "@/components/finanzas/campos-movimiento";
import { BarraPresupuesto, Cifra, Pildora, SeccionFin } from "@/components/finanzas/ui";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { Tarjeta, campo, etiqueta } from "@/components/ui";
import { borrarMovimiento, crearPeriodoOas, editarMovimiento, editarPeriodoOas, registrarMovimiento } from "@/lib/acciones/finanzas";
import { FACTURAS, MONTO_FESA, SELECT_MOVIMIENTO, bs, categoriaDe, obtenerFinanzas, opcion, suma, type Movimiento, type PeriodoOas } from "@/lib/finanzas";
import { fecha, hoy, nombreDe } from "@/lib/formato";
import logoOas from "../../../../../public/oas-logo.png";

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

/** Finanzas · Presupuesto del Observatorio Astronómico San Agustín (lo paga FESA). */
export default async function OasPage({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  const sp = await searchParams;
  const { supabase, jefe } = await obtenerFinanzas();
  const dia = hoy();
  const anio = Number(dia.slice(0, 4));

  const { data: perData } = await supabase.from("oas_periodos").select("*").order("fecha_inicio", { ascending: false, nullsFirst: false }).order("creado_en", { ascending: false });
  const periodos = (perData ?? []) as PeriodoOas[];
  const periodo = periodos.find((p) => p.id === sp.periodo) ?? periodos[0] ?? null;

  let gastos: Movimiento[] = [];
  if (periodo) {
    const { data } = await supabase.from("fin_movimientos").select(SELECT_MOVIMIENTO).eq("oas_periodo_id", periodo.id).order("fecha", { ascending: false }).order("creado_en", { ascending: false });
    gastos = (data ?? []) as unknown as Movimiento[];
  }
  const total = Number(periodo?.monto ?? 0);
  const gastado = suma(gastos);
  const disponible = total - gastado;
  const porCategoria = Object.entries(gastos.reduce<Record<string, number>>((t, m) => ({ ...t, [m.categoria]: (t[m.categoria] ?? 0) + Number(m.monto) }), {})).sort((a, b) => b[1] - a[1]);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-6 rounded-3xl bg-noche px-6 py-6 sm:px-8">
        <Image src={logoOas} alt="Logo del Observatorio Astronómico San Agustín" sizes="220px" className="h-auto w-40 sm:w-52" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-dorado">Observatorio Astronómico San Agustín</p>
          <p className="mt-1 text-sm text-slate-300">
            Presupuesto fijo que paga {periodo?.fuente ?? "FESA"} para las operaciones del observatorio. Cada gasto del OAS se descuenta de aquí y no se mezcla con la caja de ASTRA.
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

      {!periodo ? (
        <Tarjeta className="max-w-2xl">
          <SeccionFin>Crear el presupuesto del OAS</SeccionFin>
          {jefe ? (
            <>
              <p className="mb-4 text-sm text-gris">Crea el periodo con el monto que paga FESA (Bs 8.880,80). Después podrás registrar cada gasto del observatorio.</p>
              <Formulario accion={crearPeriodoOas}>
                <CamposPeriodo anio={anio} />
                <Boton className="mt-5">Crear periodo</Boton>
              </Formulario>
            </>
          ) : (
            <p className="text-sm text-gris">El jefe de Finanzas debe crear el periodo del OAS con el monto de FESA.</p>
          )}
        </Tarjeta>
      ) : (
        <>
          <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Cifra tono="noche" valor={bs(total)} texto={`Presupuesto ${periodo.fuente}`} detalle={periodo.nombre} />
            <Cifra tono="rojo" valor={bs(gastado)} texto="Gastado" detalle={`${gastos.length} gasto${gastos.length === 1 ? "" : "s"}`} />
            <Cifra tono={disponible < 0 ? "alerta" : "verde"} valor={bs(disponible)} texto={disponible < 0 ? "Excedido" : "Disponible"} />
            <Cifra valor={`${total > 0 ? Math.round((gastado / total) * 100) : 0}%`} texto="Usado" detalle={periodo.fecha_fin ? `Hasta el ${fecha(periodo.fecha_fin)}` : undefined} />
          </div>
          <div className="mb-8"><BarraPresupuesto usado={gastado} total={total} /></div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-6">
              {porCategoria.length > 0 && (
                <Tarjeta>
                  <SeccionFin>En qué se usó</SeccionFin>
                  <ul className="space-y-3">
                    {porCategoria.map(([c, t]) => (
                      <li key={c}>
                        <p className="mb-1 flex justify-between text-sm">
                          <span className="text-noche">{categoriaDe("oas", "gasto", c)}</span>
                          <span className="font-semibold tabular-nums text-noche">{bs(t)} <span className="font-normal text-gris">· {total > 0 ? Math.round((t / total) * 100) : 0}%</span></span>
                        </p>
                        <div className="h-2 overflow-hidden rounded-full bg-[#eceef4]">
                          <div className="h-full rounded-full bg-dorado" style={{ width: `${total > 0 ? Math.min(100, (t / total) * 100) : 0}%` }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </Tarjeta>
              )}

              <section>
                <SeccionFin>Gastos del OAS</SeccionFin>
                {gastos.length === 0 && (
                  <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-gris">Aún no hay gastos en este periodo.</p>
                )}
                <ul className="divide-y divide-linea overflow-hidden rounded-2xl bg-white ring-1 ring-linea">
                  {gastos.map((m) => {
                    const f = opcion(FACTURAS, m.factura);
                    return (
                      <li key={m.id} className="px-5 py-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-noche">{m.concepto}</p>
                            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gris">
                              <span>{fecha(m.fecha)}</span>·<span>{categoriaDe("oas", "gasto", m.categoria)}</span>
                              <Pildora clase={f.clase}>{f.texto}{m.nro_factura ? ` · N.º ${m.nro_factura}` : ""}</Pildora>
                            </p>
                          </div>
                          <p className="shrink-0 text-lg font-extrabold tabular-nums text-rojo">− {bs(m.monto)}</p>
                        </div>
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs font-medium text-gris hover:text-noche">Editar · registró {nombreDe(m.autor)}</summary>
                          <div className="mt-3 rounded-xl bg-fondo p-4">
                            <Formulario accion={editarMovimiento.bind(null, m.id)}>
                              <CamposMovimiento caja="oas" hoy={dia} periodos={periodos} m={m} />
                              <div className="mt-4"><Boton variante="secundario" className="text-xs">Guardar</Boton></div>
                            </Formulario>
                            {jefe && (
                              <div className="mt-3 border-t border-linea pt-3">
                                <BotonConfirmar accion={borrarMovimiento.bind(null, m.id)} pregunta={`¿Borrar "${m.concepto}" (${bs(m.monto)})?`}>Borrar gasto</BotonConfirmar>
                              </div>
                            )}
                          </div>
                        </details>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </div>

            <div className="space-y-6">
              <Tarjeta>
                <SeccionFin>Registrar gasto del OAS</SeccionFin>
                <Formulario accion={registrarMovimiento}>
                  <CamposMovimiento caja="oas" hoy={dia} periodos={periodos} periodoInicial={periodo.id} />
                  <Boton className="mt-5 w-full">Registrar gasto</Boton>
                </Formulario>
              </Tarjeta>
              {jefe && (
                <Tarjeta>
                  <details>
                    <summary className="cursor-pointer text-sm font-semibold text-noche">Editar este periodo</summary>
                    <Formulario accion={editarPeriodoOas.bind(null, periodo.id)} className="mt-4">
                      <CamposPeriodo p={periodo} anio={anio} />
                      <Boton variante="secundario" className="mt-4">Guardar periodo</Boton>
                    </Formulario>
                  </details>
                  <details className="mt-4 border-t border-linea pt-4">
                    <summary className="cursor-pointer text-sm font-semibold text-noche">Nuevo periodo (otra gestión)</summary>
                    <Formulario accion={crearPeriodoOas} className="mt-4">
                      <CamposPeriodo anio={anio + 1} />
                      <Boton variante="secundario" className="mt-4">Crear periodo</Boton>
                    </Formulario>
                  </details>
                </Tarjeta>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
