import { CampoEvento } from "@/components/finanzas/campo-evento";
import { Boton, Formulario } from "@/components/formulario";
import { campo, etiqueta } from "@/components/ui";
import { borrarSolicitud, editarSolicitud } from "@/lib/acciones/finanzas";
import { ENTIDADES, FACTURAS, TIPOS_SOLICITUD, type EventoFin, type Solicitud } from "@/lib/finanzas-opciones";

/** Formulario plegable para que el jefe de Finanzas o el admin corrijan una solicitud (en cualquier estado). */
export function EditarSolicitud({ s, areas, eventos }: { s: Solicitud; areas: { id: string; nombre: string }[]; eventos: EventoFin[] }) {
  const id = (k: string) => `${k}-sol-${s.id}`;
  return (
    <details className="mt-3 border-t border-linea pt-3">
      <summary className="cursor-pointer text-sm font-semibold text-noche">✎ Editar solicitud</summary>
      {s.estado === "pagada" && (
        <p className="mt-2 rounded-lg bg-[#fbf0d9] px-3 py-2 text-xs text-[#7a5410]">
          Ya está pagada: si cambias el monto, el concepto, el área, el evento, la entidad o la factura, también se corrige su gasto en Ingresos y gastos.
        </p>
      )}
      <Formulario accion={editarSolicitud.bind(null, s.id)} className="mt-3 grid gap-3 sm:grid-cols-2">
        <label htmlFor={id("tipo")} className={etiqueta}>
          Tipo
          <select id={id("tipo")} name="tipo" defaultValue={s.tipo} className={campo}>
            {TIPOS_SOLICITUD.map((t) => <option key={t.valor} value={t.valor}>{t.texto}</option>)}
          </select>
        </label>
        <label htmlFor={id("monto")} className={etiqueta}>
          Monto (Bs)
          <input id={id("monto")} name="monto" required inputMode="decimal" defaultValue={Number(s.monto).toFixed(2).replace(".", ",")} className={campo} />
        </label>
        <label htmlFor={id("concepto")} className={`${etiqueta} sm:col-span-2`}>
          ¿Para qué es?
          <input id={id("concepto")} name="concepto" required maxLength={160} defaultValue={s.concepto} className={campo} />
        </label>
        <label htmlFor={id("area")} className={etiqueta}>
          Área
          <select id={id("area")} name="area_id" defaultValue={s.area_id ?? ""} className={campo}>
            <option value="">General</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </select>
        </label>
        <label htmlFor={id("caja")} className={etiqueta}>
          Fondos de
          <select id={id("caja")} name="caja" defaultValue={s.caja} className={campo}>
            {ENTIDADES.map((x) => <option key={x.valor} value={x.valor}>{x.texto}</option>)}
          </select>
        </label>
        <label htmlFor={id("factura")} className={etiqueta}>
          Factura
          <select id={id("factura")} name="factura" defaultValue={s.factura} className={campo}>
            {FACTURAS.map((f) => <option key={f.valor} value={f.valor}>{f.texto}</option>)}
          </select>
        </label>
        <label htmlFor={id("fecha")} className={etiqueta}>
          ¿Para cuándo?
          <input id={id("fecha")} name="fecha_necesaria" type="date" defaultValue={s.fecha_necesaria ?? ""} className={campo} />
        </label>
        <CampoEvento id={id("evento")} eventos={eventos} valor={s.evento_id} className="sm:col-span-2" />
        <label htmlFor={id("detalle")} className={`${etiqueta} sm:col-span-2`}>
          Detalle
          <textarea id={id("detalle")} name="detalle" rows={2} defaultValue={s.detalle ?? ""} className={campo} />
        </label>
        <label htmlFor={id("comentario")} className={`${etiqueta} sm:col-span-2`}>
          Comentario de Finanzas
          <input id={id("comentario")} name="comentario" maxLength={300} defaultValue={s.comentario ?? ""} className={campo} placeholder="Ej.: Se pagó en dos partes" />
        </label>
        <div className="sm:col-span-2">
          <Boton>Guardar cambios</Boton>
        </div>
      </Formulario>

      <details className="mt-4 rounded-xl bg-[#fbeeed] px-4 py-3 ring-1 ring-[#ecc7c3]">
        <summary className="cursor-pointer text-sm font-semibold text-rojo">🗑 Borrar solicitud</summary>
        <Formulario accion={borrarSolicitud.bind(null, s.id)} className="mt-3 space-y-3">
          <p className="text-xs text-noche">Se borra del portal para siempre (también del historial). No se puede deshacer.</p>
          {s.estado === "pagada" && (
            <label className="flex cursor-pointer items-start gap-2 text-xs text-noche">
              <input type="checkbox" name="borrar_gasto" value="si" className="mt-0.5 size-4 accent-[#b5403a]" />
              <span>
                <b>Borrar también su gasto</b> en Ingresos y gastos (Bs {Number(s.monto).toFixed(2).replace(".", ",")}). Si no lo marcas, el gasto se queda: el dinero sí salió.
              </span>
            </label>
          )}
          <label className="flex cursor-pointer items-start gap-2 text-xs text-noche">
            <input type="checkbox" required className="mt-0.5 size-4 accent-[#b5403a]" />
            <span>Sí, quiero borrar “{s.concepto}”.</span>
          </label>
          <button className="rounded-full bg-rojo px-5 py-2 text-sm font-semibold text-white hover:opacity-90">Borrar definitivamente</button>
        </Formulario>
      </details>
    </details>
  );
}
