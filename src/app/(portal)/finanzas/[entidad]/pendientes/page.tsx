import { CampoEvento, PildoraEvento } from "@/components/finanzas/campo-evento";
import { Cifra, Opciones, Pildora, SeccionFin } from "@/components/finanzas/ui";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { Tarjeta, campo, etiqueta } from "@/components/ui";
import { borrarPendiente, crearPendiente, marcarImpuesto, resolverPendiente } from "@/lib/acciones/finanzas";
import { FACTURAS, METODOS, SELECT_PENDIENTE, bs, categoriasDe, entidad, entidadDeRuta, eventosParaElegir, impuestosPorPagar, obtenerFinanzas, suma, type Pendiente } from "@/lib/finanzas";
import { fecha, hoy } from "@/lib/formato";

/** Finanzas · Lo que le deben y lo que debe una entidad. */
export default async function PendientesPage({ params }: { params: Promise<{ entidad: string }> }) {
  const caja = entidadDeRuta((await params).entidad);
  const e = entidad(caja);
  const { supabase, jefe } = await obtenerFinanzas();
  const dia = hoy();
  const [{ data }, { data: hechos }, { data: areas }, eventos] = await Promise.all([
    supabase.from("fin_pendientes").select(SELECT_PENDIENTE).eq("caja", caja).eq("estado", "pendiente").order("fecha_limite", { ascending: true, nullsFirst: false }),
    supabase.from("fin_pendientes").select(SELECT_PENDIENTE).eq("caja", caja).eq("estado", "hecho").order("resuelto_en", { ascending: false }).limit(20),
    supabase.from("areas").select("id, nombre").order("nombre"),
    eventosParaElegir(supabase),
  ]);
  const pendientes = (data ?? []) as unknown as Pendiente[];
  const resueltos = (hechos ?? []) as unknown as Pendiente[];
  const vencido = (p: Pendiente) => !!p.fecha_limite && p.fecha_limite < dia;

  const columna = (tipo: "cobrar" | "pagar") => {
    const lista = pendientes.filter((p) => p.tipo === tipo);
    const categorias = categoriasDe(caja, tipo === "cobrar" ? "ingreso" : "gasto");
    return (
      <section>
        <SeccionFin accion={<span className="text-sm font-bold tabular-nums text-noche">{bs(suma(lista))}</span>}>
          {tipo === "cobrar" ? "Nos deben (por cobrar)" : "Debemos (por pagar)"}
        </SeccionFin>
        {lista.length === 0 && <p className="text-sm text-gris">Nada pendiente.</p>}
        <ul className="space-y-3">
          {lista.map((p) => (
            <li key={p.id} className={`rounded-2xl bg-white p-4 ring-1 ${vencido(p) ? "ring-rojo" : "ring-linea"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-noche">
                    {p.contraparte}
                    {p.impuesto && <Pildora clase="bg-[#fbf0d9] text-[#7a5410]">Impuesto</Pildora>}
                  </p>
                  <p className="text-sm text-gris">{p.concepto}{p.area && ` · ${p.area.nombre}`}</p>
                  {p.evento && <p className="mt-1"><PildoraEvento evento={p.evento} /></p>}
                  <p className={`mt-1 text-xs ${vencido(p) ? "font-bold text-rojo" : "text-gris"}`}>
                    {p.fecha_limite ? `${vencido(p) ? "Venció" : "Vence"} el ${fecha(p.fecha_limite)}` : "Sin fecha límite"}
                  </p>
                </div>
                <p className={`shrink-0 text-lg font-extrabold tabular-nums ${tipo === "cobrar" ? "text-emerald-700" : "text-rojo"}`}>{bs(p.monto)}</p>
              </div>
              {p.notas && <p className="mt-2 text-xs text-gris">{p.notas}</p>}
              <details className="mt-3 border-t border-linea pt-3">
                <summary className="cursor-pointer text-sm font-semibold text-noche">{tipo === "cobrar" ? "Marcar como cobrado" : "Marcar como pagado"}</summary>
                <Formulario accion={resolverPendiente.bind(null, p.id)} className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className={etiqueta}>
                    Fecha
                    <input name="fecha" type="date" required defaultValue={dia} className={campo} />
                  </label>
                  <label className={etiqueta}>
                    Categoría
                    <select name="categoria" defaultValue={categorias[0].valor} className={campo}>
                      {categorias.map((c) => <option key={c.valor} value={c.valor}>{c.texto}</option>)}
                    </select>
                  </label>
                  <label className={etiqueta}>
                    Método
                    <select name="metodo" defaultValue="transferencia" className={campo}>
                      {METODOS.map((m) => <option key={m.valor} value={m.valor}>{m.texto}</option>)}
                    </select>
                  </label>
                  <label className={etiqueta}>
                    Factura
                    <select name="factura" defaultValue="sin" className={campo}>
                      {FACTURAS.map((f) => <option key={f.valor} value={f.valor}>{f.texto}</option>)}
                    </select>
                  </label>
                  <label className={`${etiqueta} sm:col-span-2`}>
                    N.º de factura (si tiene)
                    <input name="nro_factura" maxLength={40} className={campo} />
                  </label>
                  <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                    <Boton>{tipo === "cobrar" ? "Cobrado: registrar ingreso" : "Pagado: registrar gasto"}</Boton>
                  </div>
                </Formulario>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  {tipo === "pagar" && (
                    <BotonConfirmar
                      accion={marcarImpuesto.bind(null, p.id, !p.impuesto)}
                      pregunta={p.impuesto ? "¿Quitar la marca de impuesto? Dejará de descontarse del saldo disponible." : "¿Marcar como impuesto? Se descontará del saldo disponible hasta que se pague."}
                      variante="secundario"
                    >
                      {p.impuesto ? "No es impuesto" : "Es impuesto"}
                    </BotonConfirmar>
                  )}
                  {jefe && (
                    <BotonConfirmar accion={borrarPendiente.bind(null, p.id)} pregunta={`¿Borrar "${p.concepto}" sin registrar el movimiento?`}>
                      Borrar
                    </BotonConfirmar>
                  )}
                </div>
              </details>
            </li>
          ))}
        </ul>
      </section>
    );
  };

  const porCobrar = pendientes.filter((p) => p.tipo === "cobrar");
  const porPagar = pendientes.filter((p) => p.tipo === "pagar");
  const impuestos = impuestosPorPagar(pendientes);

  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra tono="verde" valor={bs(suma(porCobrar))} texto="Por cobrar" />
        <Cifra tono="rojo" valor={bs(suma(porPagar))} texto="Por pagar" detalle={impuestos > 0 ? `Incluye ${bs(impuestos)} de impuestos` : undefined} />
        <Cifra tono="noche" valor={bs(suma(porCobrar) - suma(porPagar))} texto="Diferencia" />
        <Cifra tono={pendientes.some(vencido) ? "alerta" : "normal"} valor={pendientes.filter(vencido).length} texto="Vencidos" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_340px]">
        {columna("cobrar")}
        {columna("pagar")}
        <div>
          <Tarjeta className="xl:sticky xl:top-6">
            <SeccionFin>Anotar pendiente en {e.texto}</SeccionFin>
            <Formulario accion={crearPendiente} className="space-y-3">
              <input type="hidden" name="caja" value={caja} />
              <fieldset>
                <legend className={etiqueta}>Tipo</legend>
                <Opciones nombre="tipo" opciones={[{ valor: "cobrar", texto: "Nos deben" }, { valor: "pagar", texto: "Debemos" }]} />
              </fieldset>
              <label className={etiqueta}>
                ¿Quién?
                <input name="contraparte" required maxLength={120} className={campo} placeholder="Ej.: Colegio San Agustín, proveedor…" />
              </label>
              <label className={etiqueta}>
                Concepto
                <input name="concepto" required maxLength={160} className={campo} placeholder="Ej.: Taller de cohetería de noviembre" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className={etiqueta}>
                  Monto (Bs)
                  <input name="monto" required inputMode="decimal" className={campo} placeholder="0,00" />
                </label>
                <label className={etiqueta}>
                  Fecha límite
                  <input name="fecha_limite" type="date" className={campo} />
                </label>
              </div>
              <label className={etiqueta}>
                Área
                <select name="area_id" defaultValue="" className={campo}>
                  <option value="">General ({e.texto})</option>
                  {(areas ?? []).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                </select>
              </label>
              <CampoEvento eventos={eventos} />
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-fondo px-3 py-2.5 text-sm text-noche ring-1 ring-linea">
                <input type="checkbox" name="impuesto" value="si" className="mt-0.5 size-4 accent-[#000422]" />
                <span>
                  <b className="font-semibold">Es un impuesto</b>
                  <span className="block text-xs text-gris">Retención, IVA, IT… (solo para “Debemos”). Se descuenta del saldo disponible hasta que se pague.</span>
                </span>
              </label>
              <label className={etiqueta}>
                Notas
                <input name="notas" className={campo} placeholder="Contacto, número de cuenta, detalle…" />
              </label>
              <Boton className="w-full">Anotar</Boton>
            </Formulario>
          </Tarjeta>
        </div>
      </div>

      {resueltos.length > 0 && (
        <details className="mt-8 rounded-2xl bg-white p-5 ring-1 ring-linea">
          <summary className="titulo-astra cursor-pointer text-sm tracking-wide">Resueltos recientes ({resueltos.length})</summary>
          <ul className="mt-4 divide-y divide-linea">
            {resueltos.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0 truncate">
                  <span className={p.tipo === "cobrar" ? "text-emerald-700" : "text-rojo"}>{p.tipo === "cobrar" ? "Cobrado" : "Pagado"}</span> · {p.contraparte} · {p.concepto}
                </span>
                <span className="shrink-0 tabular-nums text-gris">{bs(p.monto)} · {fecha(p.resuelto_en)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
