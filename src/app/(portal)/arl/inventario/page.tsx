import { Cifra, SeccionArl } from "@/components/arl/ui";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { Tarjeta, campo, etiqueta } from "@/components/ui";
import { agregarMaterial, ajustarCantidad, borrarMaterial, editarMaterial } from "@/lib/acciones/arl";
import { CATEGORIAS, FACTURAS, obtenerArl, opcion, stockBajo, type Material } from "@/lib/arl";

const num = (n: number) => Number(n).toLocaleString("es-BO", { maximumFractionDigits: 2 });

function CamposMaterial({ m }: { m?: Material }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className={`${etiqueta} sm:col-span-2`}>
        Nombre
        <input name="nombre" required maxLength={120} defaultValue={m?.nombre} className={campo} placeholder="Ej.: Tubo de cartón 38 mm" />
      </label>
      <label className={etiqueta}>
        Categoría
        <select name="categoria" defaultValue={m?.categoria ?? "material"} className={campo}>
          {CATEGORIAS.map((c) => (
            <option key={c.valor} value={c.valor}>{c.texto}</option>
          ))}
        </select>
      </label>
      <label className={etiqueta}>
        Unidad
        <input name="unidad" maxLength={30} defaultValue={m?.unidad ?? "unidades"} className={campo} placeholder="unidades, metros, kg…" />
      </label>
      <label className={etiqueta}>
        Cantidad
        <input name="cantidad" type="number" min={0} step="any" inputMode="decimal" defaultValue={m ? Number(m.cantidad) : 0} className={campo} />
      </label>
      <label className={etiqueta}>
        Avisar si baja de
        <input name="minimo" type="number" min={0} step="any" inputMode="decimal" defaultValue={m ? Number(m.minimo) : 0} className={campo} />
      </label>
      <fieldset className="sm:col-span-2">
        <legend className={etiqueta}>Factura</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {FACTURAS.map((f) => (
            <label key={f.valor} className="cursor-pointer">
              <input type="radio" name="factura" value={f.valor} required defaultChecked={m?.factura === f.valor} className="peer sr-only" />
              <span className="block rounded-xl bg-white px-2 py-2 text-center text-sm font-semibold text-gris ring-1 ring-linea transition peer-checked:bg-noche peer-checked:text-white peer-checked:ring-noche peer-focus-visible:ring-2 peer-focus-visible:ring-arl">
                {f.texto}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className={`${etiqueta} sm:col-span-2`}>
        Ubicación
        <input name="ubicacion" maxLength={120} defaultValue={m?.ubicacion ?? ""} className={campo} placeholder="Ej.: Taller, estante 2" />
      </label>
      <label className={`${etiqueta} sm:col-span-2`}>
        Notas
        <input name="notas" defaultValue={m?.notas ?? ""} className={campo} placeholder="Proveedor, especificaciones…" />
      </label>
    </div>
  );
}

/** ARL · Inventario de materiales, motores y piezas. */
export default async function InventarioPage() {
  const { supabase, jefe } = await obtenerArl();
  const { data } = await supabase.from("arl_materiales").select("*").order("nombre");
  const materiales = (data ?? []) as Material[];
  const bajos = materiales.filter(stockBajo);

  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra valor={materiales.length} texto="Artículos" />
        <Cifra valor={materiales.filter((m) => m.categoria === "motor").reduce((s, m) => s + Number(m.cantidad), 0)} texto="Motores disponibles" />
        <Cifra valor={materiales.filter((m) => Number(m.cantidad) === 0).length} texto="Agotados" />
        <Cifra valor={bajos.length} texto="Por reponer" alerta={bajos.length > 0} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {bajos.length > 0 && (
            <div className="rounded-2xl bg-noche p-5 text-white">
              <p className="titulo-astra flex items-center gap-2 text-sm !text-white">
                <span aria-hidden className="size-2 rounded-full bg-arl" /> Por reponer
              </p>
              <ul className="mt-3 space-y-1.5 text-sm">
                {bajos.map((m) => (
                  <li key={m.id} className="flex justify-between gap-3">
                    <span>{m.nombre}</span>
                    <span className="shrink-0 text-slate-300">
                      quedan <strong className="text-white">{num(m.cantidad)}</strong> {m.unidad} · mínimo {num(m.minimo)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {materiales.length === 0 && (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-gris">
              El inventario está vacío. Agrega el primer material con el formulario.
            </p>
          )}

          {CATEGORIAS.map((c) => {
            const lista = materiales.filter((m) => m.categoria === c.valor);
            if (!lista.length) return null;
            return (
              <section key={c.valor}>
                <SeccionArl>{c.texto}</SeccionArl>
                <ul className="divide-y divide-linea overflow-hidden rounded-2xl bg-white ring-1 ring-linea">
                  {lista.map((m) => {
                    const bajo = stockBajo(m);
                    return (
                      <li key={m.id} className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-noche">
                              {m.nombre}
                              {bajo && <span className="ml-2 rounded-full bg-[#f7e3e1] px-2 py-0.5 text-[11px] font-bold text-[#8a2a24]">Reponer</span>}
                            </p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gris">
                              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${opcion(FACTURAS, m.factura).clase}`}>
                                {opcion(FACTURAS, m.factura).texto}
                              </span>
                              {m.ubicacion || "Sin ubicación"}
                              {Number(m.minimo) > 0 && ` · aviso bajo ${num(m.minimo)}`}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <form action={async () => { "use server"; await ajustarCantidad(m.id, -1); }}>
                              <button aria-label={`Restar 1 a ${m.nombre}`} disabled={Number(m.cantidad) <= 0} className="size-8 rounded-full bg-fondo text-lg font-bold text-noche ring-1 ring-linea hover:bg-white disabled:opacity-40">−</button>
                            </form>
                            <span className={`min-w-20 text-center text-sm tabular-nums ${bajo ? "font-bold text-arl" : "font-semibold text-noche"}`}>
                              {num(m.cantidad)} <span className="text-xs font-normal text-gris">{m.unidad}</span>
                            </span>
                            <form action={async () => { "use server"; await ajustarCantidad(m.id, 1); }}>
                              <button aria-label={`Sumar 1 a ${m.nombre}`} className="size-8 rounded-full bg-fondo text-lg font-bold text-noche ring-1 ring-linea hover:bg-white">+</button>
                            </form>
                          </div>
                        </div>
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs font-medium text-gris hover:text-noche">Editar</summary>
                          <div className="mt-3 rounded-xl bg-fondo p-4">
                            <Formulario accion={editarMaterial.bind(null, m.id)}>
                              <CamposMaterial m={m} />
                              <div className="mt-4"><Boton variante="secundario" className="text-xs">Guardar</Boton></div>
                            </Formulario>
                            {jefe && (
                              <div className="mt-3 border-t border-linea pt-3">
                                <BotonConfirmar accion={borrarMaterial.bind(null, m.id)} pregunta={`¿Quitar "${m.nombre}" del inventario?`}>
                                  Quitar del inventario
                                </BotonConfirmar>
                              </div>
                            )}
                          </div>
                        </details>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>

        <div>
          <Tarjeta className="lg:sticky lg:top-6">
            <SeccionArl>Agregar al inventario</SeccionArl>
            <Formulario accion={agregarMaterial}>
              <CamposMaterial />
              <Boton className="mt-5 w-full !bg-arl hover:!bg-arl-oscuro">Agregar</Boton>
            </Formulario>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
