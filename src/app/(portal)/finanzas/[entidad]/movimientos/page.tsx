import Link from "next/link";
import { PildoraEvento } from "@/components/finanzas/campo-evento";
import { CamposMovimiento } from "@/components/finanzas/campos-movimiento";
import { SelectorEnlaces, Segmentos } from "@/components/finanzas/filtros";
import { FormularioGiro } from "@/components/finanzas/giro";
import { Cifra, Pildora, SeccionFin } from "@/components/finanzas/ui";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { Tarjeta, campo, etiqueta } from "@/components/ui";
import { borrarMovimiento, editarMovimiento, editarGiro, registrarMovimiento } from "@/lib/acciones/finanzas";
import {
  FACTURAS,
  METODOS,
  SELECT_MOVIMIENTO,
  bs,
  categoriaDe,
  entidad,
  entidadDeRuta,
  eventosParaElegir,
  esGiro,
  finDeMes,
  nombreMes,
  obtenerFinanzas,
  opcion,
  sinGiros,
  suma,
  type Movimiento,
} from "@/lib/finanzas";
import { fecha, hoy, nombreDe } from "@/lib/formato";

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

function mover(ym: string, n: number) {
  const [a, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

/** Finanzas · Ingresos y gastos de una entidad, mes por mes. */
export default async function MovimientosPage({
  params,
  searchParams,
}: {
  params: Promise<{ entidad: string }>;
  searchParams: Promise<{ mes?: string; tipo?: string; area?: string }>;
}) {
  const caja = entidadDeRuta((await params).entidad);
  const e = entidad(caja);
  const sp = await searchParams;
  const { supabase, jefe } = await obtenerFinanzas();
  const dia = hoy();
  const mes = sp.mes && MES.test(sp.mes) ? sp.mes : dia.slice(0, 7);
  const tipo = sp.tipo === "ingreso" || sp.tipo === "gasto" || sp.tipo === "giro" ? sp.tipo : undefined;
  const area = sp.area && /^[0-9a-f-]{36}$/i.test(sp.area) ? sp.area : sp.area === "general" ? "general" : undefined;

  let consulta = supabase
    .from("fin_movimientos")
    .select(SELECT_MOVIMIENTO)
    .eq("caja", caja)
    .gte("fecha", `${mes}-01`)
    .lt("fecha", finDeMes(mes))
    .order("fecha", { ascending: false })
    .order("creado_en", { ascending: false });
  if (tipo === "giro") consulta = consulta.eq("categoria", "giro");
  else if (tipo) consulta = consulta.eq("tipo", tipo).neq("categoria", "giro");
  if (area === "general") consulta = consulta.is("area_id", null);
  else if (area) consulta = consulta.eq("area_id", area);

  const [{ data }, { data: areasData }, eventos] = await Promise.all([consulta, supabase.from("areas").select("id, nombre").order("nombre"), eventosParaElegir(supabase)]);
  const movimientos = (data ?? []) as unknown as Movimiento[];
  const areas = areasData ?? [];
  const reales = sinGiros(movimientos);
  const ingresos = suma(reales.filter((m) => m.tipo === "ingreso"));
  const gastos = suma(reales.filter((m) => m.tipo === "gasto"));
  const conFactura = reales.filter((m) => m.tipo === "gasto" && m.factura === "con");
  const giros = movimientos.filter(esGiro);
  const girosRecibidos = suma(giros.filter((m) => m.tipo === "ingreso"));
  const girosEnviados = suma(giros.filter((m) => m.tipo === "gasto"));
  const netoGiros = girosRecibidos - girosEnviados;

  const enlace = (extra: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ mes, tipo, area, ...extra }).filter(([, v]) => v) as [string, string][]);
    return `/finanzas/${caja}/movimientos?${q}`;
  };

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={enlace({ mes: mover(mes, -1) })} aria-label="Mes anterior" className="flex size-9 items-center justify-center rounded-full bg-white text-lg font-bold text-noche ring-1 ring-linea hover:bg-fondo">‹</Link>
          <h2 className="titulo-astra min-w-44 text-center text-lg capitalize">{nombreMes(mes)}</h2>
          <Link href={enlace({ mes: mover(mes, 1) })} aria-label="Mes siguiente" className="flex size-9 items-center justify-center rounded-full bg-white text-lg font-bold text-noche ring-1 ring-linea hover:bg-fondo">›</Link>
        </div>
        <a href={`/gerencia/finanzas/${caja}/movimientos/exportar?mes=${mes}`} className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-noche ring-1 ring-linea hover:bg-fondo">
          ⬇ Descargar Excel del mes
        </a>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra tono="verde" valor={bs(ingresos)} texto="Ingresos" detalle={girosRecibidos > 0 ? `+ ${bs(girosRecibidos)} recibidos por giros` : undefined} />
        <Cifra tono="rojo" valor={bs(gastos)} texto="Gastos" detalle={girosEnviados > 0 ? `+ ${bs(girosEnviados)} enviados por giros` : undefined} />
        <Cifra
          tono="noche"
          valor={bs(ingresos - gastos + netoGiros)}
          texto={giros.length ? "Resultado del mes (con giros)" : "Resultado del mes"}
          detalle={giros.length ? `Sin giros: ${bs(ingresos - gastos)} · giros ${netoGiros >= 0 ? "+" : "−"} ${bs(Math.abs(netoGiros))}` : undefined}
        />
        <Cifra valor={bs(suma(conFactura))} texto="Gastos con factura" detalle={`${bs(gastos - suma(conFactura))} sin factura`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-3 ring-1 ring-linea">
            <Segmentos
              opciones={[
                { href: enlace({ tipo: undefined }), texto: "Todo", activo: !tipo },
                { href: enlace({ tipo: "ingreso" }), texto: "Ingresos", activo: tipo === "ingreso" },
                { href: enlace({ tipo: "gasto" }), texto: "Gastos", activo: tipo === "gasto" },
                { href: enlace({ tipo: "giro" }), texto: "Giros", activo: tipo === "giro" },
              ]}
            />
            <SelectorEnlaces
              etiqueta="Área"
              valor={area ?? ""}
              opciones={[
                { valor: "", texto: "Todas las áreas", href: enlace({ area: undefined }) },
                { valor: "general", texto: "General", href: enlace({ area: "general" }) },
                ...areas.map((a) => ({ valor: a.id, texto: a.nombre, href: enlace({ area: a.id }) })),
              ]}
            />
          </div>

          {movimientos.length === 0 && (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-gris">
              No hay movimientos en {nombreMes(mes)}. Registra el primero con el formulario.
            </p>
          )}
          <ul className="divide-y divide-linea overflow-hidden rounded-2xl bg-white ring-1 ring-linea">
            {movimientos.map((m) => {
              const f = opcion(FACTURAS, m.factura);
              return (
                <li key={m.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-noche">{m.concepto}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gris">
                        <span>{fecha(m.fecha)}</span>·<span>{categoriaDe(caja, m.tipo, m.categoria)}</span>·
                        {!esGiro(m) && <><span className="font-medium text-noche">{m.area?.nombre ?? "General"}</span>·</>}
                        <span>{opcion(METODOS, m.metodo).texto}</span>
                        {esGiro(m) ? <Pildora clase="bg-[#e3e6f3] text-noche">Giro interno</Pildora> : <Pildora clase={f.clase}>{f.texto}{m.nro_factura ? ` · N.º ${m.nro_factura}` : ""}</Pildora>}
                        {m.solicitud_id && <Pildora clase="bg-[#fbf0d9] text-[#7a5410]">Solicitud</Pildora>}
                        <PildoraEvento evento={m.evento} />
                      </p>
                    </div>
                    <p className={`shrink-0 text-lg font-extrabold tabular-nums ${esGiro(m) ? "text-gris" : m.tipo === "ingreso" ? "text-emerald-700" : "text-rojo"}`}>
                      {m.tipo === "ingreso" ? "+" : "−"} {bs(m.monto)}
                    </p>
                  </div>
                  {esGiro(m) ? (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs font-medium text-gris hover:text-noche">
                        Corregir giro · registró {nombreDe(m.autor)}
                      </summary>
                      <div className="mt-3 rounded-xl bg-fondo p-4">
                        <p className="mb-3 text-xs text-gris">Se corrige en las dos entidades a la vez (el gasto de la que da y el ingreso de la que recibe).</p>
                        <Formulario accion={editarGiro.bind(null, m.id)} className="grid gap-3 sm:grid-cols-2">
                          <label className={etiqueta}>
                            Monto (Bs)
                            <input name="monto" required inputMode="decimal" defaultValue={String(m.monto).replace(".", ",")} className={campo} />
                          </label>
                          <label className={etiqueta}>
                            Fecha
                            <input name="fecha" type="date" required defaultValue={m.fecha} className={campo} />
                          </label>
                          <label className={`${etiqueta} sm:col-span-2`}>
                            Motivo
                            <input name="concepto" required maxLength={120} defaultValue={m.concepto.replace(/^Giro (a|desde) [^:]+:\s*/, "")} className={campo} />
                          </label>
                          <label className={etiqueta}>
                            Método
                            <select name="metodo" defaultValue={m.metodo} className={campo}>
                              {METODOS.map((x) => <option key={x.valor} value={x.valor}>{x.texto}</option>)}
                            </select>
                          </label>
                          <div className="flex items-end"><Boton variante="secundario" className="text-xs">Guardar giro</Boton></div>
                        </Formulario>
                        {jefe && (
                          <div className="mt-3 border-t border-linea pt-3">
                            <BotonConfirmar accion={borrarMovimiento.bind(null, m.id)} pregunta="¿Borrar este giro? Se borran sus dos lados (el gasto y el ingreso)." variante="secundario">
                              Borrar giro
                            </BotonConfirmar>
                          </div>
                        )}
                      </div>
                    </details>
                  ) : (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs font-medium text-gris hover:text-noche">
                        Editar · registró {nombreDe(m.autor)}
                      </summary>
                      <div className="mt-3 rounded-xl bg-fondo p-4">
                        {m.notas && <p className="mb-3 text-sm text-noche">{m.notas}</p>}
                        <Formulario accion={editarMovimiento.bind(null, m.id)}>
                          <CamposMovimiento caja={caja} hoy={dia} areas={areas} eventos={eventos} m={m} />
                          <div className="mt-4"><Boton variante="secundario" className="text-xs">Guardar</Boton></div>
                        </Formulario>
                        {jefe && (
                          <div className="mt-3 border-t border-linea pt-3">
                            <BotonConfirmar accion={borrarMovimiento.bind(null, m.id)} pregunta={`¿Borrar "${m.concepto}" (${bs(m.monto)})?`}>
                              Borrar movimiento
                            </BotonConfirmar>
                          </div>
                        )}
                      </div>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="space-y-6">
          <Tarjeta>
            <SeccionFin>Registrar en {e.texto}</SeccionFin>
            <Formulario accion={registrarMovimiento}>
              <CamposMovimiento caja={caja} hoy={dia} areas={areas} eventos={eventos} />
              <Boton className="mt-5 w-full">Registrar</Boton>
            </Formulario>
            <p className="mt-4 text-xs leading-relaxed text-gris">
              ¿Empiezas a usar {e.texto}? Registra primero un ingreso “Saldo inicial” (categoría Otro ingreso) con el dinero que ya hay en su caja.
            </p>
          </Tarjeta>
          <Tarjeta>
            <FormularioGiro hoy={dia} origen={caja} />
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
