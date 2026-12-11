import Link from "next/link";
import { notFound } from "next/navigation";
import { Cifra, Pildora } from "@/components/finanzas/ui";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { CamposProducto } from "@/components/inventario/campos-producto";
import { Seccion, Tarjeta, etiqueta } from "@/components/ui";
import { borrarMovimientoInv, borrarProducto, editarProducto } from "@/lib/acciones/inventario";
import { esAdmin, fecha, nombreDe } from "@/lib/formato";
import {
  SELECT_MOVIMIENTO_INV,
  SELECT_PRODUCTO,
  TIPOS_BIEN,
  TIPOS_MOVIMIENTO,
  areasControladas,
  cant,
  conStock,
  controla,
  estadoStock,
  num,
  obtenerListas,
  opcionInv,
  pendienteDe,
  type Movimiento,
  type Producto,
} from "@/lib/inventario";
import { obtenerSesion } from "@/lib/sesion";

/** Ficha de un producto: stock, préstamos e historial (kárdex con saldo). */
export default async function ProductoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, perfil } = await obtenerSesion();
  const { data } = await supabase.from("inv_productos").select(SELECT_PRODUCTO).eq("id", id).maybeSingle();
  if (!data) notFound();
  const [p] = await conStock(supabase, [data as unknown as Omit<Producto, "stock">]);
  const puede = controla(perfil, p.area_id);

  const [{ data: movData }, listas, { data: areasData }] = await Promise.all([
    supabase.from("inv_movimientos").select(SELECT_MOVIMIENTO_INV).eq("producto_id", id).order("fecha").order("creado_en"),
    obtenerListas(supabase),
    supabase.from("areas").select("id, nombre").order("nombre"),
  ]);
  const movimientos = (movData ?? []) as unknown as Movimiento[];
  let saldo = 0;
  const kardex = movimientos.map((m) => ({ m, saldo: (saldo += num(m.cantidad)) })).reverse();
  const prestamos = movimientos.filter((m) => m.tipo === "prestamo" && pendienteDe(m) > 0);
  const e = estadoStock(p);
  const cat = listas.categorias.find((c) => c.codigo === p.categoria)?.nombre ?? p.categoria;
  const sub = listas.subcategorias.find((s) => s.categoria === p.categoria && s.codigo === p.subcategoria)?.nombre ?? p.subcategoria;

  return (
    <>
      <Link href="/inventario" className="text-sm font-medium text-rojo hover:underline">← Catálogo</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-xs font-semibold text-gris">{p.codigo}</p>
          <h2 className="titulo-astra text-2xl leading-tight">{p.nombre}</h2>
          <p className="mt-1 text-sm text-gris">
            {p.especificacion && <>{p.especificacion} · </>}
            {cat} › {sub} · {opcionInv(TIPOS_BIEN, p.tipo_bien).texto}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Pildora clase={e.clase}>{e.texto}</Pildora>
            {!p.activo && <Pildora clase="bg-[#eef0f5] text-gris">Ya no se usa</Pildora>}
          </div>
        </div>
        <div className="flex gap-2">
          <Link href={`/inventario/pedir?producto=${p.id}&tipo=retiro`} className="rounded-full bg-noche px-4 py-2 text-sm font-semibold text-white">Pedir</Link>
          {p.tipo_bien !== "consumible" && (
            <Link href={`/inventario/pedir?producto=${p.id}&tipo=prestamo`} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-noche ring-1 ring-linea">Pedir prestado</Link>
          )}
        </div>
      </div>

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra tono="noche" valor={`${cant(p.stock?.stock)} ${p.unidad}`} texto="En ASTRA ahora" />
        <Cifra valor={`${cant(p.stock?.prestado)} ${p.unidad}`} texto="Prestado (afuera)" />
        <Cifra valor={p.ubicacion?.codigo ?? "—"} texto="Ubicación" detalle={p.ubicacion?.descripcion ?? (p.ubicacion ? undefined : "Falta decir dónde está")} />
        <Cifra valor={p.area?.nombre ?? "General"} texto="Lo controla" detalle={p.area ? `El jefe de ${p.area.nombre}` : "El admin"} />
      </div>

      {prestamos.length > 0 && (
        <section className="mb-8">
          <Seccion className="mb-3">Quién lo tiene prestado</Seccion>
          <ul className="space-y-2">
            {prestamos.map((m) => (
              <li key={m.id} className="rounded-xl bg-white px-4 py-3 text-sm ring-1 ring-linea">
                <b className="text-noche">{nombreDe(m.persona)}</b> · {cant(pendienteDe(m))} {p.unidad} desde el {fecha(m.fecha)}
                {m.fecha_devolucion && <> · devuelve el {fecha(m.fecha_devolucion)}</>}
              </li>
            ))}
          </ul>
          {puede && <p className="mt-2 text-xs text-gris">La devolución se registra en <Link href="/inventario/control" className="font-semibold text-rojo hover:underline">Control</Link>.</p>}
        </section>
      )}

      <section className="mb-8">
        <Seccion className="mb-3">Historial (kárdex)</Seccion>
        {kardex.length === 0 ? (
          <p className="text-sm text-gris">Sin movimientos todavía.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-linea">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-linea text-left text-xs uppercase tracking-wide text-gris">
                  <th className="px-4 py-2 font-semibold">Fecha</th>
                  <th className="px-4 py-2 font-semibold">Movimiento</th>
                  <th className="px-4 py-2 text-right font-semibold">Cantidad</th>
                  <th className="px-4 py-2 text-right font-semibold">Saldo</th>
                  <th className="px-4 py-2 font-semibold">Detalle</th>
                  {puede && <th className="px-4 py-2" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {kardex.map(({ m, saldo }) => (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-gris">{fecha(m.fecha)}</td>
                    <td className="px-4 py-2.5 font-medium text-noche">{opcionInv(TIPOS_MOVIMIENTO, m.tipo).texto}</td>
                    <td className={`px-4 py-2.5 text-right font-bold tabular-nums ${num(m.cantidad) > 0 ? "text-emerald-700" : "text-rojo"}`}>
                      {num(m.cantidad) > 0 ? "+" : "−"}{cant(Math.abs(num(m.cantidad)))}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-noche">{cant(saldo)}</td>
                    <td className="px-4 py-2.5 text-xs text-gris">
                      {[m.persona && nombreDe(m.persona), m.evento && `★ ${m.evento.titulo}`, m.ubicacion?.codigo, m.notas, m.autor && `registró ${nombreDe(m.autor)}`].filter(Boolean).join(" · ")}
                      {m.tipo === "prestamo" && num(m.no_devuelto) > 0 && <span className="text-rojo"> · {cant(m.no_devuelto)} no volvió</span>}
                    </td>
                    {puede && (
                      <td className="px-4 py-2.5 text-right">
                        <BotonConfirmar accion={borrarMovimientoInv.bind(null, m.id)} pregunta="¿Borrar este movimiento? El stock se recalcula." variante="secundario">
                          Borrar
                        </BotonConfirmar>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {puede && (
        <Tarjeta>
          <details>
            <summary className="titulo-astra cursor-pointer text-sm tracking-wide">Editar producto</summary>
            <Formulario accion={editarProducto.bind(null, p.id)} className="mt-4">
              <CamposProducto {...listas} areas={areasControladas(perfil, areasData ?? [])} general={esAdmin(perfil)} producto={p} />
              <label className={`${etiqueta} mt-3 flex items-center gap-2`}>
                <input type="checkbox" name="activo" value="no" defaultChecked={!p.activo} className="size-4" />
                Ya no se usa (se oculta del catálogo, pero queda su historial)
              </label>
              <div className="mt-4"><Boton>Guardar cambios</Boton></div>
            </Formulario>
            <div className="mt-5 border-t border-linea pt-4">
              <BotonConfirmar accion={borrarProducto.bind(null, p.id)} pregunta={`¿Borrar "${p.nombre}" del catálogo? Solo se puede si no tiene movimientos ni pedidos.`}>
                Borrar producto
              </BotonConfirmar>
            </div>
          </details>
        </Tarjeta>
      )}
    </>
  );
}
