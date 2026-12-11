import Link from "next/link";
import { redirect } from "next/navigation";
import { Cifra, Pildora } from "@/components/finanzas/ui";
import { Boton, Formulario } from "@/components/formulario";
import { CamposProducto } from "@/components/inventario/campos-producto";
import { TarjetaPedido } from "@/components/inventario/tarjeta-pedido";
import { Seccion, Tarjeta, campo, etiqueta } from "@/components/ui";
import {
  asignarAreaCategoria,
  atenderPedido,
  crearProducto,
  crearUbicacion,
  devolverPrestamo,
  registrarMovimiento,
  revisarPedido,
} from "@/lib/acciones/inventario";
import { ENTIDADES } from "@/lib/finanzas-opciones";
import { esAdmin, fecha, hoy, nombreDe } from "@/lib/formato";
import {
  MOVIMIENTOS_MANUALES,
  SELECT_MOVIMIENTO_INV,
  SELECT_PEDIDO,
  areasControladas,
  cant,
  controla,
  controlaAlgo,
  estadoStock,
  num,
  obtenerListas,
  obtenerProductos,
  pendienteDe,
  type Pedido,
  type Prestamo,
} from "@/lib/inventario";
import { obtenerSesion } from "@/lib/sesion";

/** Control del inventario: jefes de área (lo de su área) y admin (todo, incluido lo General). */
export default async function ControlPage() {
  const { supabase, perfil } = await obtenerSesion();
  if (!controlaAlgo(perfil)) redirect("/inventario");
  const admin = esAdmin(perfil);
  const dia = hoy();

  const [{ data: pedData }, { data: prestData }, productos, listas, { data: areasData }, { data: personas }, { data: eventos }] = await Promise.all([
    supabase.from("inv_pedidos").select(SELECT_PEDIDO).in("estado", ["pendiente", "aprobado"]).order("creado_en"),
    supabase.from("inv_movimientos").select(`${SELECT_MOVIMIENTO_INV}, producto:inv_productos(id, codigo, nombre, unidad, area_id)`).eq("tipo", "prestamo").order("fecha_devolucion", { ascending: true, nullsFirst: false }),
    obtenerProductos(supabase),
    obtenerListas(supabase),
    supabase.from("areas").select("id, nombre").order("nombre"),
    supabase.from("perfiles").select("id, nombre, email").eq("activo", true).order("nombre"),
    supabase.from("eventos").select("id, titulo, fecha").gte("fecha", new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10)).order("fecha").limit(100),
  ]);
  const misAreas = areasControladas(perfil, areasData ?? []);
  const pedidos = ((pedData ?? []) as unknown as Pedido[]).filter((p) => controla(perfil, p.area_id));
  const porRevisar = pedidos.filter((p) => p.estado === "pendiente");
  const porAtender = pedidos.filter((p) => p.estado === "aprobado");
  const prestamos = ((prestData ?? []) as unknown as Prestamo[]).filter((m) => pendienteDe(m) > 0 && controla(perfil, m.producto?.area_id));
  const vencidos = prestamos.filter((m) => m.fecha_devolucion && m.fecha_devolucion < dia);
  const mios = productos.filter((p) => controla(perfil, p.area_id));
  const reponer = mios.filter((p) => estadoStock(p).nivel > 0 && num(p.stock_minimo) > 0);
  const stockDe = new Map(productos.map((p) => [p.id, p]));

  const camposNuevo = (p: Pedido) =>
    !p.producto_id && (
      <details className="sm:col-span-2 rounded-xl bg-fondo p-3 ring-1 ring-linea" open>
        <summary className="cursor-pointer text-xs font-semibold text-noche">Datos para el catálogo (es un producto nuevo)</summary>
        <div className="mt-3">
          <CamposProducto {...listas} areas={[]} general={false} nombreSugerido={p.nombre_nuevo} conArea={false} prefijo={`ped-${p.id}`} />
        </div>
      </details>
    );

  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra tono={porRevisar.length ? "alerta" : "normal"} valor={porRevisar.length} texto="Pedidos por revisar" />
        <Cifra valor={porAtender.length} texto="Aprobados por atender" />
        <Cifra tono={vencidos.length ? "alerta" : "normal"} valor={prestamos.length} texto="Préstamos afuera" detalle={vencidos.length ? `${vencidos.length} vencido(s)` : "Ninguno vencido"} />
        <Cifra valor={reponer.length} texto="Por reponer" detalle={`De ${mios.length} productos que controlas`} />
      </div>
      <p className="mb-8 text-sm text-gris">
        Controlas: <b className="text-noche">{admin ? "todo el inventario (también lo General)" : misAreas.map((a) => a.nombre).join(", ")}</b>.
      </p>

      {/* ---------- Por revisar ---------- */}
      <section className="mb-10">
        <Seccion className="mb-4">Pedidos por revisar</Seccion>
        {porRevisar.length === 0 && <p className="text-sm text-gris">No hay pedidos por revisar.</p>}
        <ul className="grid gap-4 xl:grid-cols-2">
          {porRevisar.map((p) => (
            <TarjetaPedido key={p.id} p={p}>
              {p.producto_id && p.tipo !== "alta" && p.tipo !== "compra" && (
                <p className="mt-2 text-xs text-gris">Hay ahora: <b className="text-noche">{cant(stockDe.get(p.producto_id)?.stock?.stock)} {p.unidad}</b></p>
              )}
              {p.tipo === "alta" ? (
                <>
                  <Formulario accion={atenderPedido.bind(null, p.id)} className="mt-4 grid gap-3 border-t border-linea pt-4 sm:grid-cols-2">
                    <label className={etiqueta}>
                      Cantidad que entra
                      <input name="cantidad" inputMode="decimal" defaultValue={String(p.cantidad).replace(".", ",")} className={campo} />
                    </label>
                    <label className={etiqueta}>
                      ¿Dónde se guarda?
                      <select name="ubicacion_id" defaultValue="" className={campo}>
                        <option value="">La de siempre / sin ubicación</option>
                        {listas.ubicaciones.map((u) => <option key={u.id} value={u.id}>{u.codigo}</option>)}
                      </select>
                    </label>
                    {camposNuevo(p)}
                    <div className="sm:col-span-2"><Boton>Confirmar y añadir al inventario</Boton></div>
                  </Formulario>
                  <Formulario accion={revisarPedido.bind(null, p.id)} className="mt-3 flex flex-wrap items-end gap-2">
                    <input name="comentario" maxLength={300} placeholder="Si no corresponde, ¿por qué?" className={`${campo} !mt-0 min-w-0 flex-1`} />
                    <button name="decision" value="rechazado" className="rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-rojo ring-1 ring-[#ecc7c3] hover:bg-[#f7e3e1]">No añadir</button>
                  </Formulario>
                </>
              ) : (
                <Formulario accion={revisarPedido.bind(null, p.id)} className="mt-4 border-t border-linea pt-4">
                  <div className={`grid gap-3 ${p.tipo === "compra" ? "sm:grid-cols-[1fr_10rem]" : ""}`}>
                    <label className={etiqueta}>
                      Comentario <span className="font-normal text-gris">(obligatorio si no se aprueba)</span>
                      <input name="comentario" maxLength={300} className={campo} placeholder="Ej.: Pásalo a recoger el lunes" />
                    </label>
                    {p.tipo === "compra" && (
                      <label className={etiqueta}>
                        Lo paga
                        <select name="caja" defaultValue="astra" className={campo}>
                          {ENTIDADES.map((x) => <option key={x.valor} value={x.valor}>{x.texto}</option>)}
                        </select>
                      </label>
                    )}
                  </div>
                  {p.tipo === "compra" && <p className="mt-2 text-xs text-gris">Al aprobar se envía una solicitud de fondos a Finanzas por el costo aproximado.</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button name="decision" value="aprobado" className="rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">Aprobar</button>
                    <button name="decision" value="rechazado" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-rojo ring-1 ring-[#ecc7c3] hover:bg-[#f7e3e1]">No aprobar</button>
                  </div>
                </Formulario>
              )}
            </TarjetaPedido>
          ))}
        </ul>
      </section>

      {/* ---------- Aprobados por atender ---------- */}
      <section className="mb-10">
        <Seccion className="mb-4">Aprobados: entregar, prestar o recibir</Seccion>
        {porAtender.length === 0 && <p className="text-sm text-gris">No hay pedidos aprobados pendientes.</p>}
        <ul className="grid gap-4 xl:grid-cols-2">
          {porAtender.map((p) => (
            <TarjetaPedido key={p.id} p={p}>
              <Formulario accion={atenderPedido.bind(null, p.id)} className="mt-4 grid gap-3 border-t border-linea pt-4 sm:grid-cols-2">
                <label className={etiqueta}>
                  {p.tipo === "compra" ? "Cantidad que llegó" : "Cantidad que se entrega"}
                  <input name="cantidad" inputMode="decimal" defaultValue={String(p.cantidad).replace(".", ",")} className={campo} />
                </label>
                {p.tipo === "prestamo" && (
                  <label className={etiqueta}>
                    Devuelve el
                    <input name="fecha_devolucion" type="date" defaultValue={p.fecha_devolucion ?? ""} className={campo} />
                  </label>
                )}
                {p.tipo === "compra" && (
                  <>
                    <label className={etiqueta}>
                      Costo real total (Bs, opcional)
                      <input name="costo_total" inputMode="decimal" className={campo} />
                    </label>
                    <label className={etiqueta}>
                      ¿Dónde se guarda?
                      <select name="ubicacion_id" defaultValue="" className={campo}>
                        <option value="">La de siempre / sin ubicación</option>
                        {listas.ubicaciones.map((u) => <option key={u.id} value={u.id}>{u.codigo}</option>)}
                      </select>
                    </label>
                    {camposNuevo(p)}
                  </>
                )}
                {(p.tipo === "retiro" || p.tipo === "prestamo") && p.producto_id && (
                  <p className="self-end pb-2 text-xs text-gris">Hay ahora: <b className="text-noche">{cant(stockDe.get(p.producto_id)?.stock?.stock)} {p.unidad}</b></p>
                )}
                <label className={`${etiqueta} sm:col-span-2`}>
                  Notas
                  <input name="notas" className={campo} />
                </label>
                <div className="sm:col-span-2">
                  <Boton>{p.tipo === "retiro" ? "Entregar" : p.tipo === "prestamo" ? "Prestar" : "Llegó: añadir al inventario"}</Boton>
                </div>
              </Formulario>
            </TarjetaPedido>
          ))}
        </ul>
      </section>

      {/* ---------- Préstamos ---------- */}
      <section className="mb-10">
        <Seccion className="mb-4">Préstamos afuera</Seccion>
        {prestamos.length === 0 && <p className="text-sm text-gris">No hay nada prestado.</p>}
        <ul className="divide-y divide-linea overflow-hidden rounded-2xl bg-white ring-1 ring-linea">
          {prestamos.map((m) => {
            const vencido = m.fecha_devolucion && m.fecha_devolucion < dia;
            return (
              <li key={m.id} className={`px-5 py-4 ${vencido ? "bg-[#fbeeed]" : ""}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-noche">
                      <Link href={`/inventario/producto/${m.producto_id}`} className="hover:underline">{m.producto?.nombre}</Link>
                    </p>
                    <p className="mt-0.5 text-xs text-gris">
                      Lo tiene <b className="text-noche">{nombreDe(m.persona)}</b> · desde el {fecha(m.fecha)}
                      {m.fecha_devolucion && <> · devuelve el <b className={vencido ? "text-rojo" : "text-noche"}>{fecha(m.fecha_devolucion)}</b></>}
                      {vencido && <> · <Pildora clase="bg-[#f7e3e1] text-rojo">Vencido</Pildora></>}
                    </p>
                  </div>
                  <p className="text-lg font-extrabold tabular-nums text-noche">{cant(pendienteDe(m))} <span className="text-xs font-medium text-gris">{m.producto?.unidad}</span></p>
                </div>
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-noche">Registrar devolución</summary>
                  <Formulario accion={devolverPrestamo.bind(null, m.id)} className="mt-3 grid gap-3 sm:grid-cols-[8rem_8rem_minmax(0,1fr)_auto] sm:items-end">
                    <label className={etiqueta}>
                      Volvió bien
                      <input name="buenos" inputMode="decimal" defaultValue={String(pendienteDe(m)).replace(".", ",")} className={campo} />
                    </label>
                    <label className={etiqueta}>
                      No volvió
                      <input name="no_devueltos" inputMode="decimal" defaultValue="0" className={campo} />
                    </label>
                    <label className={etiqueta}>
                      Observación
                      <input name="notas" className={campo} placeholder="Dañado, perdido, consumido…" />
                    </label>
                    <Boton>Guardar</Boton>
                  </Formulario>
                </details>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ---------- Por reponer ---------- */}
      {reponer.length > 0 && (
        <section className="mb-10">
          <Seccion className="mb-4">Por reponer</Seccion>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {reponer.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 ring-1 ring-linea">
                <Link href={`/inventario/producto/${p.id}`} className="min-w-0 truncate text-sm font-semibold text-noche hover:underline">{p.nombre}</Link>
                <span className="shrink-0 text-xs text-gris">hay {cant(p.stock?.stock)} · mín. {cant(p.stock_minimo)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ---------- Herramientas ---------- */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Tarjeta>
          <Seccion className="mb-1">Registrar entrada, salida o ajuste</Seccion>
          <p className="mb-4 text-xs text-gris">Para lo que no pasó por un pedido: compras directas, donaciones, consumo, pérdidas o un conteo.</p>
          <Formulario accion={registrarMovimiento} className="grid gap-3 sm:grid-cols-2">
            <label className={`${etiqueta} sm:col-span-2`}>
              Producto
              <select name="producto_id" required defaultValue="" className={campo}>
                <option value="" disabled>Elige…</option>
                {mios.map((p) => <option key={p.id} value={p.id}>{p.nombre} · hay {cant(p.stock?.stock)} {p.unidad} · {p.codigo}</option>)}
              </select>
            </label>
            <label className={etiqueta}>
              Tipo
              <select name="tipo" defaultValue="entrega" className={campo}>
                <optgroup label="Entra">
                  {MOVIMIENTOS_MANUALES.filter((t) => t.signo > 0).map((t) => <option key={t.valor} value={t.valor}>{t.texto}</option>)}
                </optgroup>
                <optgroup label="Sale">
                  {MOVIMIENTOS_MANUALES.filter((t) => t.signo < 0).map((t) => <option key={t.valor} value={t.valor}>{t.texto}</option>)}
                </optgroup>
                <optgroup label="Corrección">
                  <option value="ajuste">Ajuste (conteo)</option>
                </optgroup>
              </select>
            </label>
            <label className={etiqueta}>
              Cantidad (sin signo)
              <input name="cantidad" required inputMode="decimal" className={campo} />
            </label>
            <label className={etiqueta}>
              Si es ajuste
              <select name="sentido" defaultValue="entra" className={campo}>
                <option value="entra">Sobra: entra</option>
                <option value="sale">Falta: sale</option>
              </select>
            </label>
            <label className={etiqueta}>
              Fecha
              <input name="fecha" type="date" defaultValue={dia} className={campo} />
            </label>
            <label className={etiqueta}>
              Persona (a quién o de quién)
              <select name="persona_id" defaultValue="" className={campo}>
                <option value="">—</option>
                {(personas ?? []).map((x) => <option key={x.id} value={x.id}>{nombreDe(x)}</option>)}
              </select>
            </label>
            <label className={etiqueta}>
              Evento
              <select name="evento_id" defaultValue="" className={campo}>
                <option value="">Sin evento</option>
                {(eventos ?? []).map((e) => <option key={e.id} value={e.id}>{e.titulo} · {e.fecha}</option>)}
              </select>
            </label>
            <label className={etiqueta}>
              Costo total (Bs, si es compra)
              <input name="costo_total" inputMode="decimal" className={campo} />
            </label>
            <label className={etiqueta}>
              Ubicación
              <select name="ubicacion_id" defaultValue="" className={campo}>
                <option value="">—</option>
                {listas.ubicaciones.map((u) => <option key={u.id} value={u.id}>{u.codigo}</option>)}
              </select>
            </label>
            <label className={`${etiqueta} sm:col-span-2`}>
              Notas
              <input name="notas" className={campo} placeholder="Ej.: Taller del sábado, conteo de diciembre…" />
            </label>
            <div className="sm:col-span-2"><Boton>Registrar</Boton></div>
          </Formulario>
        </Tarjeta>

        <Tarjeta>
          <Seccion className="mb-1">Nuevo producto</Seccion>
          <p className="mb-4 text-xs text-gris">El código (CAT-SUB-000) se pone solo.</p>
          <Formulario accion={crearProducto}>
            <CamposProducto {...listas} areas={misAreas} general={admin} conCantidadInicial />
            <div className="mt-4"><Boton>Crear producto</Boton></div>
          </Formulario>
        </Tarjeta>

        <Tarjeta>
          <Seccion className="mb-1">Ubicaciones</Seccion>
          <p className="mb-4 text-xs text-gris">
            Código AAA-000: ambiente, pared (N, S, E, O; Z = isla), mueble (A, B, C…), nivel (0 = piso) y posición. Ej.: MNB-203 = Maker Space, pared norte, estantería B, nivel 2, posición 03.
          </p>
          <ul className="mb-4 flex flex-wrap gap-1.5">
            {listas.ubicaciones.map((u) => (
              <li key={u.id} title={u.descripcion ?? ""} className="rounded-full bg-fondo px-2.5 py-1 font-mono text-xs text-noche ring-1 ring-linea">{u.codigo}</li>
            ))}
          </ul>
          <Formulario accion={crearUbicacion} className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:items-end">
            <label className={etiqueta}>
              Código
              <input name="codigo" required placeholder="MNB-203" maxLength={7} className={`${campo} font-mono uppercase`} />
            </label>
            <label className={etiqueta}>
              Descripción
              <input name="descripcion" className={campo} placeholder="Maker Space, estantería B, nivel 2" />
            </label>
            <Boton>Agregar</Boton>
          </Formulario>
          <p className="mt-3 text-xs text-gris">Ambientes: {listas.ambientes.map((a) => `${a.letra} = ${a.nombre}`).join(" · ")}</p>
        </Tarjeta>

        {admin && (
          <Tarjeta>
            <Seccion className="mb-1">Asignar áreas (admin)</Seccion>
            <p className="mb-4 text-xs text-gris">
              Pasa todos los productos <b>General</b> de una categoría a un área; desde ahí los controla su jefe. Cada producto también se puede cambiar uno por uno.
            </p>
            <Formulario accion={asignarAreaCategoria} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
              <label className={etiqueta}>
                Categoría
                <select name="categoria" required defaultValue="" className={campo}>
                  <option value="" disabled>Elige…</option>
                  {listas.categorias.map((c) => {
                    const n = productos.filter((p) => p.categoria === c.codigo && !p.area_id).length;
                    return <option key={c.codigo} value={c.codigo}>{c.nombre} ({n} en General)</option>;
                  })}
                </select>
              </label>
              <label className={etiqueta}>
                Área
                <select name="area_id" required defaultValue="" className={campo}>
                  <option value="" disabled>Elige…</option>
                  {(areasData ?? []).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                </select>
              </label>
              <Boton>Asignar</Boton>
            </Formulario>
          </Tarjeta>
        )}
      </div>
    </>
  );
}
