import Link from "next/link";
import { BarraPresupuesto, Cifra, Pildora, SeccionFin } from "@/components/finanzas/ui";
import { Tarjeta } from "@/components/ui";
import {
  ESTADOS_SOLICITUD,
  SELECT_MOVIMIENTO,
  SELECT_PENDIENTE,
  SELECT_SOLICITUD,
  bs,
  categoriaDe,
  finDeMes,
  nombreMes,
  obtenerFinanzas,
  opcion,
  suma,
  type Movimiento,
  type Pendiente,
  type PeriodoOas,
  type Solicitud,
} from "@/lib/finanzas";
import { fecha, hoy, nombreDe } from "@/lib/formato";

/** Finanzas · Resumen del mes. */
export default async function FinanzasResumen() {
  const { supabase } = await obtenerFinanzas();
  const dia = hoy();
  const mes = dia.slice(0, 7);
  const inicio = `${mes}-01`;

  const [{ data: totales }, { data: delMes }, { data: solData }, { data: pendData }, { data: periodos }, { data: ultimos }] = await Promise.all([
    supabase.from("fin_movimientos").select("tipo, monto").eq("caja", "astra"),
    supabase.from("fin_movimientos").select("tipo, monto, categoria").eq("caja", "astra").gte("fecha", inicio).lt("fecha", finDeMes(mes)),
    supabase.from("fin_solicitudes").select(SELECT_SOLICITUD).in("estado", ["pendiente", "aprobada"]).order("creado_en"),
    supabase.from("fin_pendientes").select(SELECT_PENDIENTE).eq("estado", "pendiente").order("fecha_limite", { ascending: true, nullsFirst: false }),
    supabase.from("oas_periodos").select("*").order("fecha_inicio", { ascending: false, nullsFirst: false }).order("creado_en", { ascending: false }).limit(1),
    supabase.from("fin_movimientos").select(SELECT_MOVIMIENTO).order("fecha", { ascending: false }).order("creado_en", { ascending: false }).limit(8),
  ]);

  const ingresosTot = suma((totales ?? []).filter((m) => m.tipo === "ingreso"));
  const gastosTot = suma((totales ?? []).filter((m) => m.tipo === "gasto"));
  const ingresosMes = suma((delMes ?? []).filter((m) => m.tipo === "ingreso"));
  const gastosMesLista = (delMes ?? []).filter((m) => m.tipo === "gasto");
  const gastosMes = suma(gastosMesLista);
  const solicitudes = (solData ?? []) as unknown as Solicitud[];
  const porRevisar = solicitudes.filter((s) => s.estado === "pendiente");
  const porPagar = solicitudes.filter((s) => s.estado === "aprobada");
  const pendientes = (pendData ?? []) as unknown as Pendiente[];
  const cobrar = pendientes.filter((p) => p.tipo === "cobrar");
  const pagar = pendientes.filter((p) => p.tipo === "pagar");
  const vencidos = pendientes.filter((p) => p.fecha_limite && p.fecha_limite < dia);
  const movimientos = (ultimos ?? []) as unknown as Movimiento[];

  const periodo = (periodos?.[0] ?? null) as PeriodoOas | null;
  let gastadoOas = 0;
  if (periodo) {
    const { data } = await supabase.from("fin_movimientos").select("monto").eq("oas_periodo_id", periodo.id);
    gastadoOas = suma(data ?? []);
  }

  const porCategoria = Object.entries(
    gastosMesLista.reduce<Record<string, number>>((t, m) => ({ ...t, [m.categoria]: (t[m.categoria] ?? 0) + Number(m.monto) }), {}),
  ).sort((a, b) => b[1] - a[1]);
  const mayor = porCategoria[0]?.[1] ?? 0;

  return (
    <>
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra tono="noche" valor={bs(ingresosTot - gastosTot)} texto="Saldo en caja ASTRA" detalle="Todos los ingresos menos los gastos" />
        <Cifra tono="verde" valor={bs(ingresosMes)} texto={`Ingresos · ${nombreMes(mes)}`} />
        <Cifra tono="rojo" valor={bs(gastosMes)} texto={`Gastos · ${nombreMes(mes)}`} />
        <Cifra
          tono={porRevisar.length ? "alerta" : "normal"}
          valor={porRevisar.length}
          texto="Solicitudes por revisar"
          detalle={porPagar.length ? `${porPagar.length} aprobada${porPagar.length === 1 ? "" : "s"} por pagar` : undefined}
        />
      </div>
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Cifra valor={bs(suma(cobrar))} texto="Por cobrar" detalle={`${cobrar.length} pendiente${cobrar.length === 1 ? "" : "s"}`} />
        <Cifra valor={bs(suma(pagar))} texto="Por pagar" detalle={vencidos.length ? <span className="font-semibold text-rojo">{vencidos.length} vencido{vencidos.length === 1 ? "" : "s"}</span> : `${pagar.length} pendiente${pagar.length === 1 ? "" : "s"}`} />
        <div className="col-span-2 rounded-2xl bg-white p-5 ring-1 ring-linea lg:col-span-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-gris">OAS {periodo ? `· ${periodo.nombre}` : ""}</p>
          {periodo ? (
            <>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-noche">{bs(Number(periodo.monto) - gastadoOas)}</p>
              <p className="mb-2 text-xs text-gris">disponible de {bs(periodo.monto)} ({periodo.fuente})</p>
              <BarraPresupuesto usado={gastadoOas} total={Number(periodo.monto)} />
            </>
          ) : (
            <Link href="/finanzas/oas" className="mt-2 inline-block text-sm font-semibold text-rojo hover:underline">Crear el presupuesto del OAS →</Link>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Tarjeta>
          <SeccionFin accion={<Link href="/finanzas/solicitudes" className="text-xs font-semibold text-rojo hover:underline">Ver todas →</Link>}>
            Solicitudes por atender
          </SeccionFin>
          {solicitudes.length === 0 && <p className="text-sm text-gris">No hay solicitudes pendientes.</p>}
          <ul className="divide-y divide-linea">
            {solicitudes.slice(0, 6).map((s) => {
              const e = opcion(ESTADOS_SOLICITUD, s.estado);
              return (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-noche">{s.concepto}</p>
                    <p className="text-xs text-gris">{nombreDe(s.solicitante)} · {s.area?.nombre ?? "General"}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold tabular-nums text-noche">{bs(s.monto)}</p>
                    <Pildora clase={e.clase}>{e.texto}</Pildora>
                  </div>
                </li>
              );
            })}
          </ul>
        </Tarjeta>

        <Tarjeta>
          <SeccionFin>Gastos del mes por categoría</SeccionFin>
          {porCategoria.length === 0 && <p className="text-sm text-gris">Aún no hay gastos este mes.</p>}
          <ul className="space-y-3">
            {porCategoria.map(([c, total]) => (
              <li key={c}>
                <p className="mb-1 flex justify-between text-sm">
                  <span className="text-noche">{categoriaDe("astra", "gasto", c)}</span>
                  <span className="font-semibold tabular-nums text-noche">{bs(total)}</span>
                </p>
                <div className="h-2 overflow-hidden rounded-full bg-[#eceef4]">
                  <div className="h-full rounded-full bg-rojo/80" style={{ width: `${(total / mayor) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Tarjeta>

        <Tarjeta>
          <SeccionFin accion={<Link href="/finanzas/pendientes" className="text-xs font-semibold text-rojo hover:underline">Ver todos →</Link>}>
            Próximos cobros y pagos
          </SeccionFin>
          {pendientes.length === 0 && <p className="text-sm text-gris">No hay cobros ni pagos pendientes.</p>}
          <ul className="divide-y divide-linea">
            {pendientes.slice(0, 6).map((p) => {
              const vencido = p.fecha_limite && p.fecha_limite < dia;
              return (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-noche">
                      <span className={p.tipo === "cobrar" ? "text-emerald-700" : "text-rojo"}>{p.tipo === "cobrar" ? "Cobrar" : "Pagar"}</span> · {p.contraparte}
                    </p>
                    <p className={`text-xs ${vencido ? "font-semibold text-rojo" : "text-gris"}`}>
                      {p.concepto} · {p.fecha_limite ? fecha(p.fecha_limite) : "sin fecha"}{vencido && " · vencido"}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-bold tabular-nums text-noche">{bs(p.monto)}</p>
                </li>
              );
            })}
          </ul>
        </Tarjeta>

        <Tarjeta>
          <SeccionFin accion={<Link href="/finanzas/movimientos" className="text-xs font-semibold text-rojo hover:underline">Ver todos →</Link>}>
            Últimos movimientos
          </SeccionFin>
          {movimientos.length === 0 && <p className="text-sm text-gris">Aún no hay movimientos registrados.</p>}
          <ul className="divide-y divide-linea">
            {movimientos.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-noche">{m.concepto}</p>
                  <p className="text-xs text-gris">
                    {fecha(m.fecha)} · {m.caja === "oas" ? "OAS" : (m.area?.nombre ?? "General")}
                  </p>
                </div>
                <p className={`shrink-0 text-sm font-bold tabular-nums ${m.tipo === "ingreso" ? "text-emerald-700" : "text-rojo"}`}>
                  {m.tipo === "ingreso" ? "+" : "−"} {bs(m.monto)}
                </p>
              </li>
            ))}
          </ul>
        </Tarjeta>
      </div>
    </>
  );
}
