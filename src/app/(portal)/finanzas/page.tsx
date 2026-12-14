import Link from "next/link";
import { FormularioGiro } from "@/components/finanzas/giro";
import { Pildora, SeccionFin } from "@/components/finanzas/ui";
import { Tarjeta } from "@/components/ui";
import {
  ENTIDADES,
  ESTADOS_SOLICITUD,
  SELECT_MOVIMIENTO,
  SELECT_PENDIENTE,
  SELECT_SOLICITUD,
  bs,
  entidad,
  esGiro,
  finDeMes,
  impuestosPorPagar,
  nombreMes,
  obtenerFinanzas,
  opcion,
  sinGiros,
  suma,
  type Movimiento,
  type Pendiente,
  type Solicitud,
} from "@/lib/finanzas";
import { fecha, hoy, nombreDe } from "@/lib/formato";

const Entidad = ({ caja }: { caja: string }) => {
  const e = entidad(caja);
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-noche">
      <span aria-hidden className={`size-2 rounded-full ${e.punto}`} />
      {e.texto}
    </span>
  );
};

/** Finanzas · Vista general: ASTRA, OAS y Patiño juntas. */
export default async function FinanzasGeneral() {
  const { supabase } = await obtenerFinanzas();
  const dia = hoy();
  const mes = dia.slice(0, 7);

  const [{ data: todos }, { data: solData }, { data: pendData }, { data: ultimos }] = await Promise.all([
    supabase.from("fin_movimientos").select("caja, tipo, monto, categoria, fecha"),
    supabase.from("fin_solicitudes").select(SELECT_SOLICITUD).in("estado", ["pendiente", "aprobada"]).order("creado_en"),
    supabase.from("fin_pendientes").select(SELECT_PENDIENTE).eq("estado", "pendiente").order("fecha_limite", { ascending: true, nullsFirst: false }),
    supabase.from("fin_movimientos").select(SELECT_MOVIMIENTO).order("fecha", { ascending: false }).order("creado_en", { ascending: false }).limit(10),
  ]);
  const movs = todos ?? [];
  const solicitudes = (solData ?? []) as unknown as Solicitud[];
  const pendientes = (pendData ?? []) as unknown as Pendiente[];
  const movimientos = (ultimos ?? []) as unknown as Movimiento[];

  const resumen = ENTIDADES.map((e) => {
    const propios = movs.filter((m) => m.caja === e.valor);
    const todoElMes = propios.filter((m) => m.fecha >= `${mes}-01` && m.fecha < finDeMes(mes));
    const delMes = sinGiros(todoElMes);
    const girosMes = todoElMes.filter(esGiro);
    const saldo = suma(propios.filter((m) => m.tipo === "ingreso")) - suma(propios.filter((m) => m.tipo === "gasto"));
    const impuestos = impuestosPorPagar(pendientes.filter((p) => p.caja === e.valor));
    return {
      e,
      saldo,
      impuestos,
      disponible: saldo - impuestos,
      ingresos: suma(delMes.filter((m) => m.tipo === "ingreso")),
      gastos: suma(delMes.filter((m) => m.tipo === "gasto")),
      girosRecibidos: suma(girosMes.filter((m) => m.tipo === "ingreso")),
      girosEnviados: suma(girosMes.filter((m) => m.tipo === "gasto")),
      porRevisar: solicitudes.filter((s) => s.caja === e.valor && s.estado === "pendiente").length,
      pendientes: pendientes.filter((p) => p.caja === e.valor).length,
    };
  });
  const saldoTotal = resumen.reduce((t, r) => t + r.saldo, 0);
  const impuestosTotal = resumen.reduce((t, r) => t + r.impuestos, 0);
  const disponibleTotal = saldoTotal - impuestosTotal;
  const ingresosMes = resumen.reduce((t, r) => t + r.ingresos, 0);
  const gastosMes = resumen.reduce((t, r) => t + r.gastos, 0);

  return (
    <>
      <div className="mb-8 grid gap-3 lg:grid-cols-4">
        <div className="rounded-2xl bg-noche p-5 text-white">
          <p className="text-xs font-semibold uppercase tracking-wide text-dorado">Disponible</p>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums sm:text-[1.7rem]">{bs(disponibleTotal)}</p>
          <p className="mt-1 text-xs text-white/70">Las tres entidades, ya sin los impuestos</p>
          <dl className="mt-3 space-y-1 rounded-xl bg-white/10 px-3 py-2 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-white/70">Impuestos por pagar</dt>
              <dd className="font-bold tabular-nums text-dorado">− {bs(impuestosTotal)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-white/60">Saldo en cuentas</dt>
              <dd className="tabular-nums text-white/80">{bs(saldoTotal)}</dd>
            </div>
          </dl>
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-white/10 pt-3 text-xs">
            <div>
              <p className="text-white/60">Ingresos · {nombreMes(mes)}</p>
              <p className="mt-0.5 font-bold tabular-nums text-emerald-300">{bs(ingresosMes)}</p>
            </div>
            <div>
              <p className="text-white/60">Gastos</p>
              <p className="mt-0.5 font-bold tabular-nums text-[#f3a59e]">{bs(gastosMes)}</p>
            </div>
          </div>
        </div>
        {resumen.map((r) => (
          <Link key={r.e.valor} href={`/finanzas/${r.e.valor}`} className="group rounded-2xl bg-white p-5 ring-1 ring-linea transition hover:ring-noche">
            <p className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-bold text-noche">
                <span aria-hidden className={`size-2.5 rounded-full ${r.e.punto}`} />
                {r.e.texto}
              </span>
              <span className="text-xs font-semibold text-rojo opacity-0 transition group-hover:opacity-100">Abrir →</span>
            </p>
            <p className="mt-0.5 truncate text-xs text-gris">{r.e.nombre}</p>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-gris">Disponible</p>
            <p className={`text-2xl font-extrabold tabular-nums ${r.disponible < 0 ? "text-rojo" : "text-noche"}`}>{bs(r.disponible)}</p>
            {r.impuestos > 0 ? (
              <p className="mt-1 text-xs text-gris">
                Impuestos por pagar <b className="tabular-nums text-[#7a5410]">− {bs(r.impuestos)}</b> · en cuenta {bs(r.saldo)}
              </p>
            ) : (
              <p className="mt-1 text-xs text-gris">Sin impuestos por pagar</p>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-linea pt-3 text-xs">
              <div>
                <p className="text-gris">Ingresos del mes</p>
                <p className="mt-0.5 font-bold tabular-nums text-emerald-700">{bs(r.ingresos)}</p>
              </div>
              <div>
                <p className="text-gris">Gastos del mes</p>
                <p className="mt-0.5 font-bold tabular-nums text-rojo">{bs(r.gastos)}</p>
              </div>
            </div>
            {(r.girosRecibidos > 0 || r.girosEnviados > 0) && (
              <p className="mt-2 text-xs text-gris">
                Giros del mes:
                {r.girosRecibidos > 0 && <span className="font-semibold text-emerald-700"> + {bs(r.girosRecibidos)} recibidos</span>}
                {r.girosRecibidos > 0 && r.girosEnviados > 0 && " ·"}
                {r.girosEnviados > 0 && <span className="font-semibold text-rojo"> − {bs(r.girosEnviados)} enviados</span>}
              </p>
            )}
            {(r.porRevisar > 0 || r.pendientes > 0) && (
              <p className="mt-3 flex flex-wrap gap-1.5">
                {r.porRevisar > 0 && <Pildora clase="bg-rojo text-white">{r.porRevisar} por revisar</Pildora>}
                {r.pendientes > 0 && <Pildora>{r.pendientes} cobro{r.pendientes === 1 ? "" : "s"}/pago{r.pendientes === 1 ? "" : "s"}</Pildora>}
              </p>
            )}
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Tarjeta>
          <SeccionFin>Solicitudes por atender</SeccionFin>
          {solicitudes.length === 0 && <p className="text-sm text-gris">No hay solicitudes pendientes.</p>}
          <ul className="divide-y divide-linea">
            {solicitudes.slice(0, 8).map((s) => {
              const est = opcion(ESTADOS_SOLICITUD, s.estado);
              return (
                <li key={s.id}>
                  <Link href={`/finanzas/${s.caja}/solicitudes`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-fondo">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-noche">{s.concepto}</p>
                      <p className="flex flex-wrap items-center gap-x-2 text-xs text-gris">
                        <Entidad caja={s.caja} />· {nombreDe(s.solicitante)} · {s.area?.nombre ?? "General"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-bold tabular-nums text-noche">{bs(s.monto)}</p>
                      <Pildora clase={est.clase}>{est.texto}</Pildora>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Tarjeta>

        <Tarjeta>
          <SeccionFin>Próximos cobros y pagos</SeccionFin>
          {pendientes.length === 0 && <p className="text-sm text-gris">No hay cobros ni pagos pendientes.</p>}
          <ul className="divide-y divide-linea">
            {pendientes.slice(0, 8).map((p) => {
              const vencido = p.fecha_limite && p.fecha_limite < dia;
              return (
                <li key={p.id}>
                  <Link href={`/finanzas/${p.caja}/pendientes`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-fondo">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-noche">
                        <span className={p.tipo === "cobrar" ? "text-emerald-700" : "text-rojo"}>{p.tipo === "cobrar" ? "Cobrar" : "Pagar"}</span> · {p.contraparte}
                      </p>
                      <p className={`flex flex-wrap items-center gap-x-2 text-xs ${vencido ? "font-semibold text-rojo" : "text-gris"}`}>
                        <Entidad caja={p.caja} />· {p.fecha_limite ? fecha(p.fecha_limite) : "sin fecha"}{vencido && " · vencido"}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-bold tabular-nums text-noche">{bs(p.monto)}</p>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Tarjeta>

        <Tarjeta>
          <SeccionFin>Últimos movimientos</SeccionFin>
          {movimientos.length === 0 && <p className="text-sm text-gris">Aún no hay movimientos registrados.</p>}
          <ul className="divide-y divide-linea">
            {movimientos.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-noche">{m.concepto}</p>
                  <p className="flex flex-wrap items-center gap-x-2 text-xs text-gris">
                    <Entidad caja={m.caja} />· {fecha(m.fecha)} · {esGiro(m) ? "Giro interno" : (m.area?.nombre ?? "General")}
                  </p>
                </div>
                <p className={`shrink-0 text-sm font-bold tabular-nums ${esGiro(m) ? "text-gris" : m.tipo === "ingreso" ? "text-emerald-700" : "text-rojo"}`}>
                  {m.tipo === "ingreso" ? "+" : "−"} {bs(m.monto)}
                </p>
              </li>
            ))}
          </ul>
        </Tarjeta>

        <Tarjeta>
          <FormularioGiro hoy={dia} />
        </Tarjeta>
      </div>
    </>
  );
}
