import Link from "next/link";
import { CamposMovimiento } from "@/components/finanzas/campos-movimiento";
import { Cifra, Pildora, SeccionFin } from "@/components/finanzas/ui";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { Tarjeta } from "@/components/ui";
import { borrarMovimiento, editarMovimiento, registrarMovimiento } from "@/lib/acciones/finanzas";
import {
  FACTURAS,
  METODOS,
  SELECT_MOVIMIENTO,
  bs,
  categoriaDe,
  finDeMes,
  nombreMes,
  obtenerFinanzas,
  opcion,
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

/** Finanzas · Ingresos y gastos de ASTRA, mes por mes. */
export default async function MovimientosPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; tipo?: string; area?: string }>;
}) {
  const sp = await searchParams;
  const { supabase, jefe } = await obtenerFinanzas();
  const dia = hoy();
  const mes = sp.mes && MES.test(sp.mes) ? sp.mes : dia.slice(0, 7);
  const tipo = sp.tipo === "ingreso" || sp.tipo === "gasto" ? sp.tipo : undefined;
  const area = sp.area && /^[0-9a-f-]{36}$/i.test(sp.area) ? sp.area : sp.area === "general" ? "general" : undefined;

  let consulta = supabase
    .from("fin_movimientos")
    .select(SELECT_MOVIMIENTO)
    .eq("caja", "astra")
    .gte("fecha", `${mes}-01`)
    .lt("fecha", finDeMes(mes))
    .order("fecha", { ascending: false })
    .order("creado_en", { ascending: false });
  if (tipo) consulta = consulta.eq("tipo", tipo);
  if (area === "general") consulta = consulta.is("area_id", null);
  else if (area) consulta = consulta.eq("area_id", area);

  const [{ data }, { data: areasData }] = await Promise.all([consulta, supabase.from("areas").select("id, nombre").order("nombre")]);
  const movimientos = (data ?? []) as unknown as Movimiento[];
  const areas = areasData ?? [];
  const ingresos = suma(movimientos.filter((m) => m.tipo === "ingreso"));
  const gastos = suma(movimientos.filter((m) => m.tipo === "gasto"));
  const conFactura = movimientos.filter((m) => m.tipo === "gasto" && m.factura === "con");

  const enlace = (extra: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ mes, tipo, area, ...extra }).filter(([, v]) => v) as [string, string][]);
    return `/finanzas/movimientos?${q}`;
  };
  const filtro = (activo: boolean) =>
    `rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 ${activo ? "bg-noche text-white ring-noche" : "bg-white text-noche ring-linea hover:bg-fondo"}`;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={enlace({ mes: mover(mes, -1) })} aria-label="Mes anterior" className="flex size-9 items-center justify-center rounded-full bg-white text-lg font-bold text-noche ring-1 ring-linea hover:bg-fondo">‹</Link>
          <h2 className="titulo-astra min-w-44 text-center text-lg capitalize">{nombreMes(mes)}</h2>
          <Link href={enlace({ mes: mover(mes, 1) })} aria-label="Mes siguiente" className="flex size-9 items-center justify-center rounded-full bg-white text-lg font-bold text-noche ring-1 ring-linea hover:bg-fondo">›</Link>
        </div>
        <a href={`/gerencia/finanzas/movimientos/exportar?mes=${mes}`} className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-noche ring-1 ring-linea hover:bg-fondo">
          ⬇ Descargar Excel del mes
        </a>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra tono="verde" valor={bs(ingresos)} texto="Ingresos" />
        <Cifra tono="rojo" valor={bs(gastos)} texto="Gastos" />
        <Cifra tono="noche" valor={bs(ingresos - gastos)} texto="Resultado del mes" />
        <Cifra valor={bs(suma(conFactura))} texto="Gastos con factura" detalle={`${bs(gastos - suma(conFactura))} sin factura`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <div className="mb-4 flex flex-wrap gap-2">
            <Link href={enlace({ tipo: undefined })} className={filtro(!tipo)}>Todo</Link>
            <Link href={enlace({ tipo: "ingreso" })} className={filtro(tipo === "ingreso")}>Ingresos</Link>
            <Link href={enlace({ tipo: "gasto" })} className={filtro(tipo === "gasto")}>Gastos</Link>
            <span className="mx-1 w-px bg-linea" />
            <Link href={enlace({ area: undefined })} className={filtro(!area)}>Todas las áreas</Link>
            <Link href={enlace({ area: "general" })} className={filtro(area === "general")}>General</Link>
            {areas.map((a) => (
              <Link key={a.id} href={enlace({ area: a.id })} className={filtro(area === a.id)}>{a.nombre}</Link>
            ))}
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
                        <span>{fecha(m.fecha)}</span>·<span>{categoriaDe("astra", m.tipo, m.categoria)}</span>·
                        <span className="font-medium text-noche">{m.area?.nombre ?? "General"}</span>·
                        <span>{opcion(METODOS, m.metodo).texto}</span>
                        <Pildora clase={f.clase}>{f.texto}{m.nro_factura ? ` · N.º ${m.nro_factura}` : ""}</Pildora>
                        {m.solicitud_id && <Pildora clase="bg-[#fbf0d9] text-[#7a5410]">Solicitud</Pildora>}
                      </p>
                    </div>
                    <p className={`shrink-0 text-lg font-extrabold tabular-nums ${m.tipo === "ingreso" ? "text-emerald-700" : "text-rojo"}`}>
                      {m.tipo === "ingreso" ? "+" : "−"} {bs(m.monto)}
                    </p>
                  </div>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs font-medium text-gris hover:text-noche">
                      Editar · registró {nombreDe(m.autor)}
                    </summary>
                    <div className="mt-3 rounded-xl bg-fondo p-4">
                      {m.notas && <p className="mb-3 text-sm text-noche">{m.notas}</p>}
                      <Formulario accion={editarMovimiento.bind(null, m.id)}>
                        <CamposMovimiento caja="astra" hoy={dia} areas={areas} m={m} />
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
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <Tarjeta className="lg:sticky lg:top-6">
            <SeccionFin>Registrar ingreso o gasto</SeccionFin>
            <Formulario accion={registrarMovimiento}>
              <CamposMovimiento caja="astra" hoy={dia} areas={areas} />
              <Boton className="mt-5 w-full">Registrar</Boton>
            </Formulario>
            <p className="mt-4 text-xs leading-relaxed text-gris">
              ¿Empiezas a usar el portal? Registra primero un ingreso “Saldo inicial” (categoría Otro ingreso) con el dinero que ya hay en caja.
            </p>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
