import { CampoEvento } from "@/components/finanzas/campo-evento";
import { TarjetaSolicitud } from "@/components/finanzas/tarjeta-solicitud";
import { Opciones, SeccionFin } from "@/components/finanzas/ui";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { Tarjeta, Titulo, campo, etiqueta } from "@/components/ui";
import { cancelarSolicitud, crearSolicitud } from "@/lib/acciones/finanzas";
import { ENTIDADES, FACTURAS, SELECT_SOLICITUD, TIPOS_SOLICITUD, eventosParaElegir, type Solicitud } from "@/lib/finanzas";
import { esAdmin } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";

/** Solicitudes de fondos: cualquier persona del equipo pide dinero a Finanzas. */
export default async function SolicitudesPage() {
  const { supabase, perfil } = await obtenerSesion();
  const admin = esAdmin(perfil);
  const [{ data }, { data: todasAreas }, eventos] = await Promise.all([
    supabase.from("fin_solicitudes").select(SELECT_SOLICITUD).eq("solicitante_id", perfil.id).order("creado_en", { ascending: false }),
    admin ? supabase.from("areas").select("id, nombre").order("nombre") : Promise.resolve({ data: null }),
    // Eventos de las áreas de la persona (el admin, de todas).
    eventosParaElegir(supabase, admin ? undefined : perfil.areas.map((a) => a.area_id)),
  ]);
  const mias = (data ?? []) as unknown as Solicitud[];
  const areas = todasAreas ?? perfil.areas.map((a) => ({ id: a.area_id, nombre: a.area?.nombre ?? "—" }));

  return (
    <>
      <Titulo subtitulo="Pide dinero a Finanzas para una compra, un reembolso, un adelanto o el sueldo de un mentor(a)">Solicitar fondos</Titulo>
      <div className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
        <div>
          <Tarjeta className="lg:sticky lg:top-6">
            <SeccionFin>Nueva solicitud</SeccionFin>
            <Formulario accion={crearSolicitud} className="space-y-4">
              <fieldset>
                <legend className={etiqueta}>Tipo</legend>
                <div className="mt-1.5 space-y-2">
                  {TIPOS_SOLICITUD.map((t) => (
                    <label
                      key={t.valor}
                      className="group block cursor-pointer rounded-xl bg-white px-4 py-3 ring-1 ring-linea transition has-checked:bg-noche has-checked:ring-noche has-focus-visible:ring-2 has-focus-visible:ring-dorado"
                    >
                      <input type="radio" name="tipo" value={t.valor} required defaultChecked={t.valor === "compra"} className="sr-only" />
                      <b className="block text-sm font-semibold text-noche group-has-checked:text-white">{t.texto}</b>
                      <span className="mt-0.5 block text-xs text-gris group-has-checked:text-slate-300">{t.detalle}.</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className={etiqueta}>
                ¿Para qué es?
                <input name="concepto" required maxLength={160} className={campo} placeholder="Ej.: 10 motores F15 para lanzamiento" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className={etiqueta}>
                  Monto (Bs)
                  <input name="monto" required inputMode="decimal" className={campo} placeholder="0,00" />
                </label>
                <label className={etiqueta}>
                  ¿Para cuándo?
                  <input name="fecha_necesaria" type="date" className={campo} />
                </label>
              </div>
              <label className={etiqueta}>
                Área
                <select name="area_id" defaultValue={areas[0]?.id ?? ""} className={campo}>
                  {areas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                  <option value="">General</option>
                </select>
              </label>
              <CampoEvento eventos={eventos} ayuda="Si el dinero es para un evento, elígelo: así Finanzas sabe a dónde fue." />
              <label className={etiqueta}>
                ¿De qué fondos?
                <select name="caja" defaultValue="astra" className={campo}>
                  {ENTIDADES.map((e) => <option key={e.valor} value={e.valor}>{e.texto} · {e.nombre}</option>)}
                </select>
                <span className="mt-1 block text-xs font-normal text-gris">Si no sabes, deja ASTRA: Finanzas puede cambiarlo al revisar.</span>
              </label>
              <fieldset>
                <legend className={etiqueta}>¿Habrá factura?</legend>
                <Opciones nombre="factura" opciones={FACTURAS} />
              </fieldset>
              <label className={etiqueta}>
                Detalle
                <textarea name="detalle" rows={3} className={campo} placeholder="Proveedor, cotización, cuenta para el depósito…" />
              </label>
              <Boton className="w-full">Enviar a Finanzas</Boton>
            </Formulario>
          </Tarjeta>
        </div>

        <div>
          <SeccionFin>Mis solicitudes</SeccionFin>
          {mias.length === 0 && (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-gris">
              Aún no hiciste solicitudes. Cuando Finanzas la revise, te llegará un correo.
            </p>
          )}
          <ul className="space-y-4">
            {mias.map((s) => (
              <TarjetaSolicitud key={s.id} s={s} mostrarSolicitante={false}>
                {s.estado === "pendiente" && (
                  <div className="mt-3">
                    <BotonConfirmar accion={cancelarSolicitud.bind(null, s.id)} pregunta={`¿Cancelar la solicitud "${s.concepto}"?`} variante="secundario">
                      Cancelar solicitud
                    </BotonConfirmar>
                  </div>
                )}
              </TarjetaSolicitud>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
