"use client";

import { useMemo, useState } from "react";
import { Boton, Formulario } from "@/components/formulario";
import { campo, etiqueta } from "@/components/ui";
import { crearPedido } from "@/lib/acciones/inventario";
import { ORIGENES, TIPOS_PEDIDO, UNIDADES, cant, type TipoPedido } from "@/lib/inventario-opciones";

export type ProductoElegible = { id: string; codigo: string; nombre: string; unidad: string; disponible: number; categoria: string; area: string };

/** Formulario para pedir algo del inventario (o pedir que se compre, o avisar que se añadió algo). */
export function FormPedido({
  productos,
  categorias,
  eventos,
  areas,
  productoInicial,
  tipoInicial,
  hoy,
}: {
  productos: ProductoElegible[];
  categorias: Record<string, string>;
  eventos: { id: string; titulo: string; fecha: string; area: string }[];
  areas: { id: string; nombre: string }[];
  productoInicial?: string;
  tipoInicial?: TipoPedido;
  hoy: string;
}) {
  const [tipo, setTipo] = useState<TipoPedido>(tipoInicial ?? "retiro");
  const [productoId, setProductoId] = useState(productoInicial ?? "");
  const [busqueda, setBusqueda] = useState("");
  const [nuevo, setNuevo] = useState(false);
  const conCatalogo = tipo === "retiro" || tipo === "prestamo" || !nuevo;
  const elegido = productos.find((p) => p.id === productoId);

  const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const grupos = useMemo(() => {
    const b = sinTildes(busqueda.trim());
    const m = new Map<string, ProductoElegible[]>();
    for (const p of productos) {
      if (b && !sinTildes(`${p.codigo} ${p.nombre}`).includes(b) && p.id !== productoId) continue;
      const c = categorias[p.categoria] ?? p.categoria;
      m.set(c, [...(m.get(c) ?? []), p]);
    }
    return [...m];
  }, [busqueda, productos, categorias, productoId]);

  return (
    <Formulario accion={crearPedido} className="space-y-5">
      <fieldset>
        <legend className={etiqueta}>¿Qué quieres hacer?</legend>
        <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
          {TIPOS_PEDIDO.map((t) => (
            <label
              key={t.valor}
              className="group block cursor-pointer rounded-xl bg-white px-4 py-3 ring-1 ring-linea transition has-checked:bg-noche has-checked:ring-noche has-focus-visible:ring-2 has-focus-visible:ring-dorado"
            >
              <input type="radio" name="tipo" value={t.valor} checked={tipo === t.valor} onChange={() => setTipo(t.valor)} className="sr-only" />
              <b className="block text-sm font-semibold text-noche group-has-checked:text-white">{t.texto}</b>
              <span className="mt-0.5 block text-xs text-gris group-has-checked:text-slate-300">{t.detalle}.</span>
            </label>
          ))}
        </div>
      </fieldset>

      {(tipo === "compra" || tipo === "alta") && (
        <div className="flex gap-2 text-sm">
          <button type="button" onClick={() => setNuevo(false)} className={`rounded-full px-4 py-1.5 font-semibold ring-1 ${!nuevo ? "bg-noche text-white ring-noche" : "bg-white text-gris ring-linea"}`}>
            Ya está en el catálogo
          </button>
          <button type="button" onClick={() => setNuevo(true)} className={`rounded-full px-4 py-1.5 font-semibold ring-1 ${nuevo ? "bg-noche text-white ring-noche" : "bg-white text-gris ring-linea"}`}>
            Es algo nuevo
          </button>
        </div>
      )}

      {conCatalogo ? (
        <div>
          <label className={etiqueta} htmlFor="buscar-producto">Producto</label>
          <input
            id="buscar-producto"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Escribe para buscar (ej.: tijera, telescopio, PAP-HOJ)…"
            className={campo}
          />
          <select name="producto_id" required value={productoId} onChange={(e) => setProductoId(e.target.value)} className={campo} size={Math.min(8, Math.max(4, productos.length))}>
            {grupos.map(([cat, lista]) => (
              <optgroup key={cat} label={cat}>
                {lista.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre} · hay {cant(p.disponible)} {p.unidad} · {p.codigo}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {elegido && (
            <p className="mt-1.5 text-xs text-gris">
              Lo controla: <b className="text-noche">{elegido.area}</b> · Disponible ahora: <b className="text-noche">{cant(elegido.disponible)} {elegido.unidad}</b>
              {(tipo === "retiro" || tipo === "prestamo") && elegido.disponible <= 0 && <span className="text-rojo"> · Ahora no hay: igual puedes pedirlo.</span>}
            </p>
          )}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <label className={etiqueta}>
            ¿Qué es?
            <input name="nombre_nuevo" required maxLength={120} className={campo} placeholder="Ej.: Motores F15-4 para cohete" />
          </label>
          <label className={etiqueta}>
            Unidad
            <select name="unidad" defaultValue="unidad" className={campo}>
              {UNIDADES.map((u) => <option key={u}>{u}</option>)}
            </select>
          </label>
          <label className={`${etiqueta} sm:col-span-2`}>
            ¿De qué área es?
            <select name="area_id" defaultValue={areas[0]?.id ?? ""} className={campo}>
              {areas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
              <option value="">General (de todos)</option>
            </select>
          </label>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className={etiqueta}>
          Cantidad{elegido && conCatalogo ? ` (${elegido.unidad})` : ""}
          <input name="cantidad" required inputMode="decimal" defaultValue="1" className={campo} />
        </label>
        {tipo === "prestamo" ? (
          <label className={etiqueta}>
            ¿Hasta cuándo? (devolución)
            <input name="fecha_devolucion" type="date" required min={hoy} className={campo} />
          </label>
        ) : tipo === "compra" ? (
          <label className={etiqueta}>
            Costo aproximado total (Bs)
            <input name="costo_estimado" required inputMode="decimal" className={campo} placeholder="0,00" />
          </label>
        ) : tipo === "alta" ? (
          <label className={etiqueta}>
            ¿De dónde salió?
            <select name="origen" required defaultValue="donacion" className={campo}>
              {ORIGENES.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
            </select>
          </label>
        ) : (
          <label className={etiqueta}>
            ¿Para cuándo lo necesitas?
            <input name="fecha_necesaria" type="date" min={hoy} className={campo} />
          </label>
        )}
        {(tipo === "prestamo" || tipo === "compra") && (
          <label className={etiqueta}>
            ¿Para cuándo lo necesitas?
            <input name="fecha_necesaria" type="date" min={hoy} className={campo} />
          </label>
        )}
        <label className={`${etiqueta} ${tipo === "prestamo" || tipo === "compra" ? "" : "sm:col-span-2"}`}>
          Evento (opcional)
          <select name="evento_id" defaultValue="" className={campo}>
            <option value="">Sin evento</option>
            {eventos.map((e) => <option key={e.id} value={e.id}>{e.titulo} · {e.fecha} · {e.area}</option>)}
          </select>
        </label>
      </div>
      <label className={etiqueta}>
        {tipo === "alta" ? "Detalle (qué es, en qué estado está, dónde lo dejaste)" : "¿Para qué es?"}
        <textarea name="motivo" rows={3} maxLength={500} className={campo} placeholder={tipo === "compra" ? "Proveedor, link, para qué actividad…" : "Ej.: Taller de cohetería en el Colegio X"} />
      </label>
      {tipo === "compra" && (
        <p className="rounded-xl bg-fondo px-4 py-3 text-xs text-gris ring-1 ring-linea">
          Cuando el jefe del área lo apruebe, se crea sola una <b className="text-noche">solicitud de fondos</b> a Finanzas a tu nombre. Cuando llegue la compra, entra al inventario.
        </p>
      )}
      <Boton className="w-full">Enviar pedido</Boton>
    </Formulario>
  );
}
