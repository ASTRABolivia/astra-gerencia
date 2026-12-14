import Link from "next/link";
import { ReferenciaFesa } from "@/components/finanzas/fesa";
import { FormularioGiro } from "@/components/finanzas/giro";
import { Cifra, Pildora, SeccionFin } from "@/components/finanzas/ui";
import { Tarjeta } from "@/components/ui";
import {
  ESTADOS_SOLICITUD,
  SELECT_MOVIMIENTO,
  SELECT_PENDIENTE,
  SELECT_SOLICITUD,
  bs,
  categoriaDe,
  entidad,
  entidadDeRuta,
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

/** Finanzas · Resumen de una entidad (ASTRA, OAS o Patiño). */
export default async function ResumenEntidad({
  params,
  searchParams,
}: {
  params: Promise<{ entidad: string }>;
  searchParams: Promise<{ periodo?: string }>;
}) {
  const caja = entidadDeRuta((await params).entidad);
  const sp = await searchParams;
  const e = entidad(caja);
  const base = `/finanzas/${caja}`;
  const { supabase, jefe } = await obtenerFinanzas();
  const dia = hoy();
  const mes = dia.slice(0, 7);

  const [{ data: totales }, { data: delMes }, { data: solData }, { data: pendData }, { data: ultimos }] = await Promise.all([
    supabase.from("fin_movimientos").select("tipo, monto").eq("caja", caja),
    supabase.from("fin_movimientos").select("tipo, monto, categoria").eq("caja", caja).gte("fecha", `${mes}-01`).lt("fecha", finDeMes(mes)),
    supabase.from("fin_solicitudes").select(SELECT_SOLICITUD).eq("caja", caja).in("estado", ["pendiente", "aprobada"]).order("creado_en"),
    supabase.from("fin_pendientes").select(SELECT_PENDIENTE).eq("caja", caja).eq("estado", "pendiente").order("fecha_limite", { ascending: true, nullsFirst: false }),
    supabase.from("fin_movimientos").select(SELECT_MOVIMIENTO).eq("caja", caja).order("fecha", { ascending: false }).order("creado_en", { ascending: false }).limit(8),
  ]);

  const saldo = suma((totales ?? []).filter((m) => m.tipo === "ingreso")) - suma((totales ?? []).filter((m) => m.tipo === "gasto"));
  const operativos = sinGiros(delMes ?? []);
  const ingresosMes = suma(operativos.filter((m) => m.tipo === "ingreso"));
  const gastosMesLista = operativos.filter((m) => m.tipo === "gasto");
  const gastosMes = suma(gastosMesLista);
  // Giros internos del mes: no son ingresos ni gastos "de verdad", pero sí mueven el saldo.
  const girosMes = (delMes ?? []).filter(esGiro);
  const girosRecibidos = suma(girosMes.filter((m) => m.tipo === "ingreso"));
  const girosEnviados = suma(girosMes.filter((m) => m.tipo === "gasto"));
  const solicitudes = (solData ?? []) as unknown as Solicitud[];
  const porRevisar = solicitudes.filter((s) => s.estado === "pendiente");
  const porPagar = solicitudes.filter((s) => s.estado === "aprobada");
  const pendientes = (pendData ?? []) as unknown as Pendiente[];
  const cobrar = pendientes.filter((p) => p.tipo === "cobrar");
  const pagar = pendientes.filter((p) => p.tipo === "pagar");
  const vencidos = pendientes.filter((p) => p.fecha_limite && p.fecha_limite < dia);
  const impuestos = impuestosPorPagar(pendientes);
  const disponible = saldo - impuestos;
  const movimientos = (ultimos ?? []) as unknown as Movimiento[];

  const porCategoria = Object.entries(
    gastosMesLista.reduce<Record<string, number>>((t, m) => ({ ...t, [m.categoria]: (t[m.categoria] ?? 0) + Number(m.monto) }), {}),
  ).sort((a, b) => b[1] - a[1]);
  const mayor = porCategoria[0]?.[1] ?? 0;
  const verTodo = (ruta: string, texto = "Ver todo →") => (
    <Link href={`${base}/${ruta}`} className="text-xs font-semibold text-rojo hover:underline">{texto}</Link>
  );

  return (
    <>
      {caja === "oas" && <ReferenciaFesa supabase={supabase} jefe={jefe} anio={Number(dia.slice(0, 4))} periodoId={sp.periodo} />}

      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra
          tono="noche"
          valor={bs(disponible)}
          texto={`Disponible en ${e.texto}`}
          detalle={impuestos > 0 ? `Impuestos por pagar − ${bs(impuestos)} · en caja ${bs(saldo)}` : `Sin impuestos por pagar · en caja ${bs(saldo)}`}
        />
        <Cifra
          tono="verde"
          valor={bs(ingresosMes)}
          texto={`Ingresos · ${nombreMes(mes)}`}
          detalle={girosRecibidos > 0 ? `+ ${bs(girosRecibidos)} recibidos por giros` : undefined}
        />
        <Cifra
          tono="rojo"
          valor={bs(gastosMes)}
          texto={`Gastos · ${nombreMes(mes)}`}
          detalle={girosEnviados > 0 ? `+ ${bs(girosEnviados)} enviados por giros` : undefined}
        />
        <Cifra
          tono={porRevisar.length ? "alerta" : "normal"}
          valor={porRevisar.length}
          texto="Solicitudes por revisar"
          detalle={porPagar.length ? `${porPagar.length} aprobada${porPagar.length === 1 ? "" : "s"} por pagar` : undefined}
        />
      </div>
      <div className="mb-8 grid grid-cols-2 gap-3">
        <Cifra valor={bs(suma(cobrar))} texto="Por cobrar" detalle={`${cobrar.length} pendiente${cobrar.length === 1 ? "" : "s"}`} />
        <Cifra
          valor={bs(suma(pagar))}
          texto="Por pagar"
          detalle={vencidos.length ? <span className="font-semibold text-rojo">{vencidos.length} vencido{vencidos.length === 1 ? "" : "s"}</span> : `${pagar.length} pendiente${pagar.length === 1 ? "" : "s"}`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Tarjeta>
          <SeccionFin accion={verTodo("solicitudes")}>Solicitudes por atender</SeccionFin>
          {solicitudes.length === 0 && <p className="text-sm text-gris">No hay solicitudes pendientes en {e.texto}.</p>}
          <ul className="divide-y divide-linea">
            {solicitudes.slice(0, 6).map((s) => {
              const est = opcion(ESTADOS_SOLICITUD, s.estado);
              return (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-noche">{s.concepto}</p>
                    <p className="text-xs text-gris">{nombreDe(s.solicitante)} · {s.area?.nombre ?? "General"}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold tabular-nums text-noche">{bs(s.monto)}</p>
                    <Pildora clase={est.clase}>{est.texto}</Pildora>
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
                  <span className="text-noche">{categoriaDe(caja, "gasto", c)}</span>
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
          <SeccionFin accion={verTodo("pendientes")}>Próximos cobros y pagos</SeccionFin>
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
          <SeccionFin accion={verTodo("movimientos")}>Últimos movimientos</SeccionFin>
          {movimientos.length === 0 && <p className="text-sm text-gris">Aún no hay movimientos en {e.texto}.</p>}
          <ul className="divide-y divide-linea">
            {movimientos.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-noche">{m.concepto}</p>
                  <p className="text-xs text-gris">
                    {fecha(m.fecha)} · {esGiro(m) ? "Giro interno" : (m.area?.nombre ?? "General")}
                  </p>
                </div>
                <p className={`shrink-0 text-sm font-bold tabular-nums ${esGiro(m) ? "text-gris" : m.tipo === "ingreso" ? "text-emerald-700" : "text-rojo"}`}>
                  {m.tipo === "ingreso" ? "+" : "−"} {bs(m.monto)}
                </p>
              </li>
            ))}
          </ul>
        </Tarjeta>

        <Tarjeta className="lg:col-span-2">
          <FormularioGiro hoy={dia} origen={caja} />
        </Tarjeta>
      </div>
    </>
  );
}
