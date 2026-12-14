import { EditarSolicitud } from "@/components/finanzas/editar-solicitud";
import { TarjetaSolicitud } from "@/components/finanzas/tarjeta-solicitud";
import { Cifra, SeccionFin } from "@/components/finanzas/ui";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { campo, etiqueta } from "@/components/ui";
import { cancelarSolicitud, pagarSolicitud, reabrirSolicitud, revisarSolicitud } from "@/lib/acciones/finanzas";
import { ENTIDADES, ESTADOS_SOLICITUD, FACTURAS, METODOS, SELECT_SOLICITUD, bs, categoriasDe, entidad, entidadDeRuta, eventosParaElegir, obtenerFinanzas, suma, type Solicitud } from "@/lib/finanzas";
import { hoy } from "@/lib/formato";

/** Finanzas · Solicitudes de fondos que paga una entidad. */
export default async function SolicitudesFinanzasPage({ params }: { params: Promise<{ entidad: string }> }) {
  const caja = entidadDeRuta((await params).entidad);
  const e = entidad(caja);
  const categoriasGasto = categoriasDe(caja, "gasto");
  const { supabase, jefe } = await obtenerFinanzas();
  const dia = hoy();
  const [{ data: abiertas }, { data: historial }, { data: areasData }, eventos] = await Promise.all([
    supabase.from("fin_solicitudes").select(SELECT_SOLICITUD).eq("caja", caja).in("estado", ["pendiente", "aprobada"]).order("creado_en"),
    supabase.from("fin_solicitudes").select(SELECT_SOLICITUD).eq("caja", caja).in("estado", ["rechazada", "pagada"]).order("creado_en", { ascending: false }).limit(30),
    // Para editar (solo el jefe de Finanzas o el admin).
    jefe ? supabase.from("areas").select("id, nombre").order("nombre") : Promise.resolve({ data: null }),
    jefe ? eventosParaElegir(supabase) : Promise.resolve([]),
  ]);
  const areas = areasData ?? [];
  const lista = (abiertas ?? []) as unknown as Solicitud[];
  const porRevisar = lista.filter((s) => s.estado === "pendiente");
  const porPagar = lista.filter((s) => s.estado === "aprobada");
  const cerradas = (historial ?? []) as unknown as Solicitud[];

  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Cifra tono={porRevisar.length ? "alerta" : "normal"} valor={porRevisar.length} texto="Por revisar" detalle={bs(suma(porRevisar))} />
        <Cifra valor={porPagar.length} texto="Aprobadas por pagar" detalle={bs(suma(porPagar))} />
        <Cifra valor={bs(suma(cerradas.filter((s) => s.estado === "pagada")))} texto="Pagado (últimas 30)" />
      </div>

      {/* Exportar a Word con el membrete de ASTRA (formulario GET: descarga directa). */}
      <form action={`/gerencia/finanzas/${caja}/solicitudes/word`} method="get" className="mb-8 flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 ring-1 ring-linea">
        <p className="w-full text-sm font-semibold text-noche sm:w-auto sm:self-center">Exportar a Word (con membrete)</p>
        <label className={etiqueta}>
          Mes <span className="font-normal text-gris">(vacío = todas)</span>
          <input type="month" name="mes" defaultValue={dia.slice(0, 7)} className={campo} />
        </label>
        <label className={etiqueta}>
          Estado
          <select name="estado" defaultValue="" className={campo}>
            <option value="">Todos</option>
            {ESTADOS_SOLICITUD.map((x) => <option key={x.valor} value={x.valor}>{x.texto}</option>)}
          </select>
        </label>
        <button className="rounded-full bg-noche px-5 py-2.5 text-sm font-semibold text-white hover:bg-noche/90">⬇ Descargar Word</button>
      </form>

      <section className="mb-10">
        <SeccionFin>Por revisar</SeccionFin>
        {porRevisar.length === 0 && <p className="text-sm text-gris">No hay solicitudes por revisar en {e.texto}.</p>}
        {!jefe && porRevisar.length > 0 && <p className="mb-3 text-sm text-gris">Las aprueba o rechaza el jefe de Finanzas.</p>}
        <ul className="grid gap-4 xl:grid-cols-2">
          {porRevisar.map((s) => (
            <TarjetaSolicitud key={s.id} s={s}>
              {jefe && (
                <Formulario accion={revisarSolicitud.bind(null, s.id)} className="mt-4 border-t border-linea pt-4">
                  <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
                    <label className={etiqueta}>
                      Comentario <span className="font-normal text-gris">(obligatorio si se rechaza)</span>
                      <input name="comentario" maxLength={300} className={campo} placeholder="Ej.: Aprobado, compra con factura" />
                    </label>
                    <label className={etiqueta}>
                      La paga
                      <select name="caja" defaultValue={caja} className={campo}>
                        {ENTIDADES.map((x) => <option key={x.valor} value={x.valor}>{x.texto}</option>)}
                      </select>
                    </label>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button name="decision" value="aprobada" className="rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">
                      Aprobar
                    </button>
                    <button name="decision" value="rechazada" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-rojo ring-1 ring-[#ecc7c3] hover:bg-[#f7e3e1]">
                      Rechazar
                    </button>
                  </div>
                </Formulario>
              )}
              {jefe && <EditarSolicitud s={s} areas={areas} eventos={eventos} />}
            </TarjetaSolicitud>
          ))}
        </ul>
      </section>

      <section className="mb-10">
        <SeccionFin>Aprobadas, por pagar</SeccionFin>
        {porPagar.length === 0 && <p className="text-sm text-gris">No hay solicitudes aprobadas pendientes de pago.</p>}
        <ul className="grid gap-4 xl:grid-cols-2">
          {porPagar.map((s) => (
            <TarjetaSolicitud key={s.id} s={s}>
              <details className="mt-4 border-t border-linea pt-3">
                <summary className="cursor-pointer text-sm font-semibold text-noche">Marcar como pagada</summary>
                <Formulario accion={pagarSolicitud.bind(null, s.id)} className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className={etiqueta}>
                    Fecha del pago
                    <input name="fecha" type="date" required defaultValue={dia} className={campo} />
                  </label>
                  <label className={etiqueta}>
                    Categoría del gasto
                    <select name="categoria" defaultValue={s.tipo === "sueldo_mentor" && categoriasGasto.some((c) => c.valor === "personal") ? "personal" : categoriasGasto[0].valor} className={campo}>
                      {categoriasGasto.map((c) => <option key={c.valor} value={c.valor}>{c.texto}</option>)}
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
                    <select name="factura" defaultValue={s.factura} className={campo}>
                      {FACTURAS.map((f) => <option key={f.valor} value={f.valor}>{f.texto}</option>)}
                    </select>
                  </label>
                  <label className={`${etiqueta} sm:col-span-2`}>
                    N.º de factura (si tiene)
                    <input name="nro_factura" maxLength={40} className={campo} />
                  </label>
                  <div className="sm:col-span-2">
                    <Boton>Pagar {bs(s.monto)} desde {e.texto}</Boton>
                  </div>
                </Formulario>
              </details>
              {jefe && (
                <div className="mt-3">
                  <BotonConfirmar accion={reabrirSolicitud.bind(null, s.id)} pregunta="¿Volver a dejarla por revisar?" variante="secundario">
                    Volver a revisar
                  </BotonConfirmar>
                </div>
              )}
              {jefe && <EditarSolicitud s={s} areas={areas} eventos={eventos} />}
            </TarjetaSolicitud>
          ))}
        </ul>
      </section>

      <section>
        <SeccionFin>Historial</SeccionFin>
        {cerradas.length === 0 && <p className="text-sm text-gris">Aún no hay solicitudes pagadas ni rechazadas.</p>}
        <ul className="grid gap-4 xl:grid-cols-2">
          {cerradas.map((s) => (
            <TarjetaSolicitud key={s.id} s={s}>
              {jefe && s.estado === "rechazada" && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <BotonConfirmar accion={reabrirSolicitud.bind(null, s.id)} pregunta="¿Volver a dejarla por revisar?" variante="secundario">
                    Volver a revisar
                  </BotonConfirmar>
                  <BotonConfirmar accion={cancelarSolicitud.bind(null, s.id)} pregunta={`¿Borrar la solicitud "${s.concepto}"?`}>
                    Borrar
                  </BotonConfirmar>
                </div>
              )}
              {jefe && <EditarSolicitud s={s} areas={areas} eventos={eventos} />}
            </TarjetaSolicitud>
          ))}
        </ul>
      </section>
    </>
  );
}
