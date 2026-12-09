import { SeccionFin } from "@/components/finanzas/ui";
import { Boton, Formulario } from "@/components/formulario";
import { campo, etiqueta } from "@/components/ui";
import { registrarGiro } from "@/lib/acciones/finanzas";
import { ENTIDADES, METODOS, type Caja } from "@/lib/finanzas";

/** Formulario de giro interno entre entidades (por ejemplo, del OAS a ASTRA). */
export function FormularioGiro({ hoy, origen = "astra" }: { hoy: string; origen?: Caja }) {
  const destino = ENTIDADES.find((e) => e.valor !== origen)?.valor;
  return (
    <>
      <SeccionFin>Giro interno</SeccionFin>
      <p className="-mt-2 mb-4 text-xs leading-relaxed text-gris">
        Pasa dinero de una entidad a otra. Se registra como gasto en la que da y como ingreso en la que recibe; no cuenta como gasto real.
      </p>
      <Formulario accion={registrarGiro} className="grid gap-3 sm:grid-cols-2">
        <label className={etiqueta}>
          Sale de
          <select name="origen" defaultValue={origen} className={campo}>
            {ENTIDADES.map((e) => <option key={e.valor} value={e.valor}>{e.texto}</option>)}
          </select>
        </label>
        <label className={etiqueta}>
          Entra a
          <select name="destino" defaultValue={destino} className={campo}>
            {ENTIDADES.map((e) => <option key={e.valor} value={e.valor}>{e.texto}</option>)}
          </select>
        </label>
        <label className={etiqueta}>
          Monto (Bs)
          <input name="monto" required inputMode="decimal" className={campo} placeholder="0,00" />
        </label>
        <label className={etiqueta}>
          Fecha
          <input name="fecha" type="date" required defaultValue={hoy} className={campo} />
        </label>
        <label className={`${etiqueta} sm:col-span-2`}>
          Motivo
          <input name="concepto" required maxLength={120} className={campo} placeholder="Ej.: Apoyo para los talleres de diciembre" />
        </label>
        <label className={`${etiqueta} sm:col-span-2`}>
          Método
          <select name="metodo" defaultValue="transferencia" className={campo}>
            {METODOS.map((m) => <option key={m.valor} value={m.valor}>{m.texto}</option>)}
          </select>
        </label>
        <Boton variante="secundario" className="sm:col-span-2">Registrar giro</Boton>
      </Formulario>
    </>
  );
}
