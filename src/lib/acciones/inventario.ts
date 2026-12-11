"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { avisarPedidoInventario, avisarSolicitudNueva } from "../correo";
import { entidad, esCaja } from "../finanzas-opciones";
import { esAdmin, estaEnArea, nombreDe } from "../formato";
import {
  MOVIMIENTOS_MANUALES,
  ORIGENES,
  TEXTO_ATENDIDO,
  TIPOS_BIEN,
  TIPOS_PEDIDO,
  cant,
  controla,
  nombrePedido,
  opcionInv,
  pendienteDe,
  type Pedido,
  type TipoMovimiento,
} from "../inventario";
import { obtenerSesion } from "../sesion";
import { crearClienteAdmin } from "../supabase/server";
import type { Estado } from "../tipos";

/*
 * Inventario. Permisos reales: RLS (migración V3.6).
 * - Cualquiera del equipo: pide retirar, pedir prestado, comprar o avisa que añadió algo.
 * - Quien controla el área del producto (su jefe; lo General, el admin): aprueba, entrega, recibe,
 *   registra movimientos y edita el catálogo.
 * El stock es la suma de los movimientos: nunca se escribe a mano.
 */

const texto = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opcional = (fd: FormData, k: string) => texto(fd, k) || null;
const ID = /^[0-9a-f-]{36}$/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
/** "2,5" o "2.5" → 2.5 (NaN si no es número). */
const numero = (fd: FormData, k: string) => {
  const t = texto(fd, k).replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  return t === "" ? NaN : Number(t);
};
const idOpcional = (fd: FormData, k: string) => {
  const v = texto(fd, k);
  return v && ID.test(v) ? v : null;
};

const refrescar = () => revalidatePath("/inventario", "layout");

type Cliente = Awaited<ReturnType<typeof obtenerSesion>>["supabase"];

async function eventoValido(supabase: Cliente, fd: FormData): Promise<{ evento_id: string | null } | { error: string }> {
  const id = texto(fd, "evento_id");
  if (!id) return { evento_id: null };
  if (!ID.test(id)) return { error: "Evento no válido." };
  const { data } = await supabase.from("eventos").select("id").eq("id", id).maybeSingle();
  return data ? { evento_id: id } : { error: "Ese evento ya no existe." };
}

// ---------- Avisos ----------

/** Quienes controlan el inventario de un área: sus jefes activos; si no hay o es General, los admins. */
async function controladoresDe(areaId: string | null) {
  const admin = crearClienteAdmin();
  if (areaId) {
    const { data } = await admin
      .from("miembros_area")
      .select("perfil:perfiles!inner(id, email, nombre, activo)")
      .eq("area_id", areaId)
      .eq("rol_area", "jefe")
      .eq("perfil.activo", true);
    const jefes = ((data ?? []) as unknown as { perfil: { id: string; email: string; nombre: string } }[]).map((j) => j.perfil);
    if (jefes.length) return jefes;
  }
  const { data } = await admin.from("perfiles").select("id, email, nombre").eq("rol", "admin").eq("activo", true);
  return data ?? [];
}

function datosAviso(p: Pedido) {
  return {
    numero: p.numero,
    tipo: opcionInv(TIPOS_PEDIDO, p.tipo).texto,
    nombre: nombrePedido(p),
    cantidad: `${cant(p.cantidad)} ${p.unidad ?? p.producto?.unidad ?? ""}`.trim(),
    area: p.area?.nombre ?? null,
    motivo: p.motivo,
    comentario: p.comentario,
    evento: p.evento?.titulo ?? null,
  };
}

const SELECT_AVISO =
  "*, producto:inv_productos(id, codigo, nombre, unidad), area:areas(id, nombre), evento:eventos(id, titulo, fecha), solicitante:perfiles!inv_pedidos_solicitante_id_fkey(id, nombre, email, activo)";

/** Aviso al que hizo el pedido (después de responder). */
function avisarSolicitante(pedidoId: string, aviso: "aprobado" | "rechazado" | "atendido", quien: string, yo: string) {
  after(async () => {
    try {
      const { data } = await crearClienteAdmin().from("inv_pedidos").select(SELECT_AVISO).eq("id", pedidoId).single();
      const p = data as unknown as Pedido & { solicitante: { id: string; email: string; nombre: string; activo: boolean } | null };
      if (!p?.solicitante?.email || !p.solicitante.activo || p.solicitante.id === yo) return;
      await avisarPedidoInventario({
        para: [{ email: p.solicitante.email, nombre: nombreDe(p.solicitante) }],
        aviso,
        quien,
        atendidoComo: TEXTO_ATENDIDO[p.tipo],
        pedido: datosAviso(p),
      });
    } catch (e) {
      console.error("[correo] Error avisando el pedido de inventario:", e);
    }
  });
}

// ---------- Pedidos de los miembros ----------

export async function crearPedido(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  const tipo = texto(fd, "tipo");
  if (!TIPOS_PEDIDO.some((t) => t.valor === tipo)) return { error: "Elige qué quieres hacer." };
  const producto_id = idOpcional(fd, "producto_id");
  const nombre_nuevo = producto_id ? null : opcional(fd, "nombre_nuevo")?.slice(0, 120) ?? null;
  const cantidad = numero(fd, "cantidad");
  if ((tipo === "retiro" || tipo === "prestamo") && !producto_id) return { error: "Elige del catálogo lo que necesitas." };
  if (!producto_id && (!nombre_nuevo || nombre_nuevo.length < 2)) return { error: "Elige un producto del catálogo o escribe qué es." };
  if (!(cantidad > 0)) return { error: "Escribe la cantidad." };

  const fecha_necesaria = opcional(fd, "fecha_necesaria");
  const fecha_devolucion = tipo === "prestamo" ? opcional(fd, "fecha_devolucion") : null;
  if ((fecha_necesaria && !FECHA.test(fecha_necesaria)) || (fecha_devolucion && !FECHA.test(fecha_devolucion))) return { error: "Revisa las fechas." };
  if (tipo === "prestamo" && !fecha_devolucion) return { error: "Pon hasta cuándo lo necesitas (fecha de devolución)." };

  const costo = tipo === "compra" ? numero(fd, "costo_estimado") : NaN;
  if (tipo === "compra" && !(costo > 0)) return { error: "Escribe cuánto costaría más o menos (Bs)." };
  const origen = tipo === "alta" ? texto(fd, "origen") : null;
  if (tipo === "alta" && !ORIGENES.some((o) => o.valor === origen)) return { error: "Cuenta de dónde salió (donación, lo fabricamos…)." };

  // Algo nuevo: para una de sus áreas o General.
  let area_id: string | null = null;
  if (!producto_id) {
    area_id = idOpcional(fd, "area_id");
    if (area_id && !estaEnArea(perfil, area_id)) return { error: "Solo puedes pedir para tus áreas (o General)." };
  }
  const ev = await eventoValido(supabase, fd);
  if ("error" in ev) return { error: ev.error };

  const { data, error } = await supabase
    .from("inv_pedidos")
    .insert({
      tipo,
      producto_id,
      nombre_nuevo,
      cantidad,
      unidad: producto_id ? null : opcional(fd, "unidad") ?? "unidad",
      area_id,
      solicitante_id: perfil.id,
      motivo: opcional(fd, "motivo")?.slice(0, 500) ?? null,
      evento_id: ev.evento_id,
      fecha_necesaria,
      fecha_devolucion,
      costo_estimado: tipo === "compra" ? costo : null,
      origen,
    })
    .select("id")
    .single();
  if (error || !data) return { error: "No se pudo enviar el pedido." };

  const quien = nombreDe(perfil);
  after(async () => {
    try {
      const { data: fila } = await crearClienteAdmin().from("inv_pedidos").select(SELECT_AVISO).eq("id", data.id).single();
      const p = fila as unknown as Pedido;
      const para = (await controladoresDe(p.area_id)).filter((x) => x.id !== perfil.id && x.email);
      if (!para.length) return;
      await avisarPedidoInventario({ para: para.map((x) => ({ email: x.email, nombre: nombreDe(x) })), aviso: "nuevo", quien, pedido: datosAviso(p) });
    } catch (e) {
      console.error("[correo] Error avisando el pedido nuevo:", e);
    }
  });

  refrescar();
  return { ok: "Pedido enviado. Te avisaremos por correo cuando lo revisen." };
}

/** Quien lo pidió lo cancela mientras está por revisar. */
export async function cancelarPedido(id: string): Promise<Estado> {
  const { supabase } = await obtenerSesion();
  const { data } = await supabase.from("inv_pedidos").delete().eq("id", id).select("id");
  if (!data?.length) return { error: "Solo se puede cancelar mientras está por revisar." };
  refrescar();
  return {};
}

/** Aprobar o rechazar (quien controla el área). Si es una compra aprobada, se crea la solicitud de fondos a Finanzas. */
export async function revisarPedido(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  const decision = texto(fd, "decision");
  if (decision !== "aprobado" && decision !== "rechazado") return { error: "Elige aprobar o rechazar." };
  const comentario = opcional(fd, "comentario")?.slice(0, 300) ?? null;
  if (decision === "rechazado" && !comentario) return { error: "Cuenta brevemente por qué no se aprueba." };

  const { data: p } = await supabase.from("inv_pedidos").select(SELECT_AVISO).eq("id", id).maybeSingle();
  const pedido = p as unknown as Pedido | null;
  if (!pedido || !controla(perfil, pedido.area_id)) return { error: "Este pedido no lo controlas tú." };
  if (pedido.estado !== "pendiente") return { error: "Este pedido ya fue revisado." };

  const { data, error } = await supabase
    .from("inv_pedidos")
    .update({ estado: decision, comentario, revisado_por: perfil.id, revisado_en: new Date().toISOString() })
    .eq("id", id)
    .eq("estado", "pendiente")
    .select("id");
  if (error || !data?.length) return { error: "No se pudo guardar la revisión." };

  let extra = "";
  if (decision === "aprobado" && pedido.tipo === "compra") {
    const caja = esCaja(texto(fd, "caja")) ? texto(fd, "caja") : "astra";
    const r = await crearSolicitudDeCompra(pedido, caja as "astra" | "oas" | "patino", nombreDe(perfil));
    if ("error" in r) extra = ` ${r.error}`;
    else {
      await supabase.from("inv_pedidos").update({ fin_solicitud_id: r.id }).eq("id", id);
      extra = " Se envió la solicitud de fondos a Finanzas.";
    }
  }
  avisarSolicitante(id, decision, nombreDe(perfil), perfil.id);
  refrescar();
  revalidatePath("/finanzas", "layout");
  return { ok: (decision === "aprobado" ? "Pedido aprobado." : "Pedido rechazado.") + extra };
}

/** Crea la solicitud de fondos (a nombre de quien pidió la compra) y avisa a Finanzas. */
async function crearSolicitudDeCompra(p: Pedido, caja: "astra" | "oas" | "patino", aprobo: string): Promise<{ id: string } | { error: string }> {
  const admin = crearClienteAdmin();
  const nombre = nombrePedido(p);
  const unidad = p.unidad ?? p.producto?.unidad ?? "";
  const concepto = `Inventario: ${nombre} (${cant(p.cantidad)} ${unidad})`.slice(0, 160);
  const detalle = [`Pedido de inventario N.º ${p.numero}, aprobado por ${aprobo}.`, p.motivo].filter(Boolean).join("\n");
  const { data, error } = await admin
    .from("fin_solicitudes")
    .insert({
      caja,
      tipo: "compra",
      concepto,
      detalle,
      monto: p.costo_estimado,
      area_id: p.area_id,
      factura: "sin",
      fecha_necesaria: p.fecha_necesaria,
      evento_id: p.evento_id,
      solicitante_id: p.solicitante_id,
    })
    .select("id")
    .single();
  if (error || !data) return { error: "No se pudo crear la solicitud de fondos: pídela desde «Solicitar fondos»." };

  const solicitante = nombreDe(p.solicitante);
  after(async () => {
    try {
      const { data: jefes } = await admin
        .from("miembros_area")
        .select("perfil:perfiles!inner(id, email, nombre, activo), area:areas!inner(clave)")
        .eq("rol_area", "jefe")
        .eq("area.clave", "finanzas")
        .eq("perfil.activo", true);
      let para = ((jefes ?? []) as unknown as { perfil: { id: string; email: string; nombre: string } }[]).map((j) => j.perfil);
      if (!para.length) {
        const { data: admins } = await admin.from("perfiles").select("id, email, nombre").eq("rol", "admin").eq("activo", true);
        para = admins ?? [];
      }
      para = para.filter((x) => x.email);
      if (!para.length) return;
      await avisarSolicitudNueva({
        para: para.map((x) => ({ email: x.email, nombre: nombreDe(x) })),
        solicitante,
        solicitud: { concepto, detalle, monto: Number(p.costo_estimado), tipo: "Compra (inventario)", area: p.area?.nombre ?? null },
        entidad: { texto: entidad(caja).texto, ruta: `/finanzas/${caja}/solicitudes` },
      });
    } catch (e) {
      console.error("[correo] Error avisando la compra a Finanzas:", e);
    }
  });
  return { id: data.id };
}

/**
 * Atender un pedido (quien controla el área):
 * retiro → entrega · préstamo → sale prestado · compra → llegó · alta → se añade.
 * Si el producto no estaba en el catálogo (compra o alta), se crea.
 */
export async function atenderPedido(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  const { data: p } = await supabase.from("inv_pedidos").select(SELECT_AVISO).eq("id", id).maybeSingle();
  const pedido = p as unknown as Pedido | null;
  if (!pedido || !controla(perfil, pedido.area_id)) return { error: "Este pedido no lo controlas tú." };
  const puede = pedido.estado === "aprobado" || (pedido.tipo === "alta" && pedido.estado === "pendiente");
  if (!puede) return { error: "Primero hay que aprobar el pedido." };

  const cantidad = Number.isNaN(numero(fd, "cantidad")) ? Number(pedido.cantidad) : numero(fd, "cantidad");
  if (!(cantidad > 0)) return { error: "La cantidad debe ser mayor a 0." };
  const fecha = opcional(fd, "fecha");
  if (fecha && !FECHA.test(fecha)) return { error: "Fecha no válida." };

  // Producto: el del pedido o uno nuevo para el catálogo.
  let productoId = pedido.producto_id;
  if (!productoId) {
    const nuevo = leerProducto(fd, pedido.area_id);
    if ("error" in nuevo) return { error: nuevo.error };
    const { data: creado, error } = await supabase
      .from("inv_productos")
      .insert({ ...nuevo.datos, nombre: nuevo.datos.nombre || pedido.nombre_nuevo, creado_por: perfil.id })
      .select("id")
      .single();
    if (error || !creado) return { error: "No se pudo crear el producto en el catálogo. Revisa la categoría." };
    productoId = creado.id;
  }

  const { data: prod } = await supabase.from("inv_productos").select("ubicacion_id").eq("id", productoId).single();
  const costoTotal = numero(fd, "costo_total");
  const tipoMov: TipoMovimiento =
    pedido.tipo === "retiro" ? "entrega"
    : pedido.tipo === "prestamo" ? "prestamo"
    : pedido.tipo === "compra" ? "compra"
    : pedido.origen === "donacion" ? "donacion"
    : pedido.origen === "fabricacion" ? "fabricacion"
    : pedido.origen === "compra_propia" ? "compra"
    : "ajuste";
  const sale = tipoMov === "entrega" || tipoMov === "prestamo";
  const { error: e2 } = await supabase.from("inv_movimientos").insert({
    producto_id: productoId,
    ...(fecha ? { fecha } : {}),
    tipo: tipoMov,
    cantidad: sale ? -cantidad : cantidad,
    ubicacion_id: idOpcional(fd, "ubicacion_id") ?? prod?.ubicacion_id ?? null,
    persona_id: pedido.solicitante_id,
    pedido_id: pedido.id,
    fecha_devolucion: pedido.tipo === "prestamo" ? opcional(fd, "fecha_devolucion") ?? pedido.fecha_devolucion : null,
    costo_unitario: costoTotal > 0 ? costoTotal / cantidad : null,
    evento_id: pedido.evento_id,
    notas: opcional(fd, "notas") ?? `Pedido N.º ${pedido.numero}`,
    registrado_por: perfil.id,
  });
  if (e2) return { error: "No se pudo registrar el movimiento." };

  await supabase
    .from("inv_pedidos")
    .update({
      estado: "atendido",
      producto_id: productoId,
      atendido_por: perfil.id,
      atendido_en: new Date().toISOString(),
      ...(pedido.estado === "pendiente" ? { revisado_por: perfil.id, revisado_en: new Date().toISOString() } : {}),
    })
    .eq("id", id);
  avisarSolicitante(id, "atendido", nombreDe(perfil), perfil.id);
  refrescar();
  return { ok: `${TEXTO_ATENDIDO[pedido.tipo]}. El stock ya se actualizó.` };
}

/** Registrar la devolución de un préstamo (lo que volvió bien suma al stock; lo que no volvió solo cierra el préstamo). */
export async function devolverPrestamo(movId: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  const { data: m } = await supabase.from("inv_movimientos").select("*").eq("id", movId).eq("tipo", "prestamo").maybeSingle();
  if (!m) return { error: "Préstamo no encontrado." };
  const buenos = Number.isNaN(numero(fd, "buenos")) ? 0 : numero(fd, "buenos");
  const perdidos = Number.isNaN(numero(fd, "no_devueltos")) ? 0 : numero(fd, "no_devueltos");
  if (buenos < 0 || perdidos < 0 || buenos + perdidos <= 0) return { error: "Escribe cuánto volvió (y cuánto no)." };
  if (buenos + perdidos > pendienteDe(m) + 1e-9) return { error: `Solo faltan ${cant(pendienteDe(m))} por devolver.` };

  const { data, error } = await supabase
    .from("inv_movimientos")
    .update({ devuelto: Number(m.devuelto) + buenos, no_devuelto: Number(m.no_devuelto) + perdidos })
    .eq("id", movId)
    .select("id");
  if (error || !data?.length) return { error: "No se pudo registrar la devolución." };
  if (buenos > 0) {
    await supabase.from("inv_movimientos").insert({
      producto_id: m.producto_id,
      tipo: "devolucion",
      cantidad: buenos,
      prestamo_id: movId,
      persona_id: m.persona_id,
      ubicacion_id: m.ubicacion_id,
      notas: opcional(fd, "notas"),
      registrado_por: perfil.id,
    });
  }
  refrescar();
  return { ok: perdidos > 0 ? `Devolución registrada (${cant(perdidos)} no volvió).` : "Devolución registrada." };
}

// ---------- Catálogo ----------

function leerProducto(fd: FormData, areaPorDefecto: string | null = null) {
  const [categoria, subcategoria] = texto(fd, "subcategoria").split("-");
  const tipo_bien = texto(fd, "tipo_bien") || "consumible";
  const minimo = numero(fd, "stock_minimo");
  const costo = numero(fd, "costo_ref");
  const datos = {
    nombre: texto(fd, "nombre").slice(0, 120),
    especificacion: opcional(fd, "especificacion"),
    categoria: categoria ?? "",
    subcategoria: subcategoria ?? "",
    tipo_bien,
    unidad: (texto(fd, "unidad") || "unidad").slice(0, 20),
    stock_minimo: Number.isNaN(minimo) ? 0 : minimo,
    ubicacion_id: idOpcional(fd, "ubicacion_id"),
    area_id: fd.has("area_id") ? idOpcional(fd, "area_id") : areaPorDefecto,
    costo_ref: Number.isNaN(costo) ? null : costo,
    notas: opcional(fd, "notas"),
  };
  if (!/^[A-Z]{3}$/.test(datos.categoria) || !/^[A-Z0-9]{3}$/.test(datos.subcategoria)) return { error: "Elige la subcategoría." } as const;
  if (!TIPOS_BIEN.some((t) => t.valor === tipo_bien)) return { error: "Elige el tipo de bien." } as const;
  if (datos.stock_minimo < 0 || (datos.costo_ref !== null && datos.costo_ref < 0)) return { error: "Revisa el mínimo y el costo." } as const;
  return { datos } as const;
}

export async function crearProducto(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  const r = leerProducto(fd);
  if ("error" in r) return { error: r.error };
  if (r.datos.nombre.length < 2) return { error: "Escribe el nombre." };
  if (!controla(perfil, r.datos.area_id)) return { error: r.datos.area_id ? "Solo puedes crear productos de las áreas que diriges." : "Lo General solo lo crea el admin." };
  const { data, error } = await supabase.from("inv_productos").insert({ ...r.datos, creado_por: perfil.id }).select("id, codigo").single();
  if (error || !data) return { error: "No se pudo crear el producto." };
  const inicial = numero(fd, "cantidad_inicial");
  if (inicial > 0) {
    await supabase.from("inv_movimientos").insert({ producto_id: data.id, tipo: "inicial", cantidad: inicial, ubicacion_id: r.datos.ubicacion_id, registrado_por: perfil.id, notas: "Al crear el producto" });
  }
  refrescar();
  return { ok: `Producto creado: ${data.codigo}.` };
}

export async function editarProducto(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  const { data: antes } = await supabase.from("inv_productos").select("area_id, categoria, subcategoria").eq("id", id).maybeSingle();
  if (!antes || !controla(perfil, antes.area_id)) return { error: "Este producto no lo controlas tú." };
  const r = leerProducto(fd);
  if ("error" in r) return { error: r.error };
  if (r.datos.nombre.length < 2) return { error: "Escribe el nombre." };
  if (!controla(perfil, r.datos.area_id)) return { error: "No puedes pasarlo a un área que no diriges." };
  const { data, error } = await supabase
    .from("inv_productos")
    .update({ ...r.datos, activo: texto(fd, "activo") !== "no" })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) return { error: "No se pudo guardar." };
  refrescar();
  // El código no cambia aunque cambie la subcategoría (como en la hoja).
  return { ok: "Producto guardado." };
}

export async function borrarProducto(id: string): Promise<Estado> {
  const { supabase } = await obtenerSesion();
  const { data, error } = await supabase.from("inv_productos").delete().eq("id", id).select("id");
  if (error?.code === "23503") return { error: "Tiene movimientos o pedidos: en vez de borrarlo, márcalo como «ya no se usa»." };
  if (error || !data?.length) return { error: "No se pudo borrar." };
  refrescar();
  return { ok: "Producto borrado." };
}

/** Entrada, salida o ajuste registrado a mano (quien controla el producto). */
export async function registrarMovimiento(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  const producto_id = idOpcional(fd, "producto_id");
  const tipo = texto(fd, "tipo");
  const cantidad = numero(fd, "cantidad");
  const t = MOVIMIENTOS_MANUALES.find((x) => x.valor === tipo);
  if (!producto_id) return { error: "Elige el producto." };
  if (!t) return { error: "Elige el tipo de movimiento." };
  if (!(cantidad > 0)) return { error: "Escribe la cantidad (sin signo)." };
  const signo = t.signo !== 0 ? t.signo : texto(fd, "sentido") === "sale" ? -1 : 1;
  const fecha = opcional(fd, "fecha");
  if (fecha && !FECHA.test(fecha)) return { error: "Fecha no válida." };
  const ev = await eventoValido(supabase, fd);
  if ("error" in ev) return { error: ev.error };
  const costo = numero(fd, "costo_total");
  const { error } = await supabase.from("inv_movimientos").insert({
    producto_id,
    ...(fecha ? { fecha } : {}),
    tipo,
    cantidad: signo * cantidad,
    ubicacion_id: idOpcional(fd, "ubicacion_id"),
    persona_id: idOpcional(fd, "persona_id"),
    costo_unitario: costo > 0 ? costo / cantidad : null,
    evento_id: ev.evento_id,
    notas: opcional(fd, "notas"),
    registrado_por: perfil.id,
  });
  if (error) return { error: "No se pudo registrar. Solo puedes mover productos de las áreas que controlas." };
  refrescar();
  return { ok: `${t.texto} registrado: ${signo > 0 ? "+" : "−"}${cant(cantidad)}.` };
}

/** Borrar un movimiento mal cargado (quien controla el producto). */
export async function borrarMovimientoInv(id: string): Promise<Estado> {
  const { supabase } = await obtenerSesion();
  const { data: m } = await supabase.from("inv_movimientos").select("tipo, prestamo_id, cantidad").eq("id", id).maybeSingle();
  if (!m) return { error: "Movimiento no encontrado." };
  // Si es la devolución de un préstamo, el préstamo vuelve a quedar abierto por esa cantidad.
  if (m.tipo === "devolucion" && m.prestamo_id) {
    const { data: pr } = await supabase.from("inv_movimientos").select("devuelto").eq("id", m.prestamo_id).maybeSingle();
    if (pr) await supabase.from("inv_movimientos").update({ devuelto: Math.max(0, Number(pr.devuelto) - Number(m.cantidad)) }).eq("id", m.prestamo_id);
  }
  const { data } = await supabase.from("inv_movimientos").delete().eq("id", id).select("id");
  if (!data?.length) return { error: "Solo quien controla el producto puede borrar sus movimientos." };
  refrescar();
  return { ok: "Movimiento borrado." };
}

/** Nueva ubicación (código AAA-000). */
export async function crearUbicacion(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerSesion();
  const codigo = texto(fd, "codigo").toUpperCase().replace(/\s/g, "");
  if (!/^[A-Z]{3}-\d{3}$/.test(codigo)) return { error: "El código va así: AAA-000 (ej.: MNB-203)." };
  const { data: amb } = await supabase.from("inv_ambientes").select("letra").eq("letra", codigo[0]).maybeSingle();
  if (!amb) return { error: `La primera letra (${codigo[0]}) no es un ambiente.` };
  const { error } = await supabase.from("inv_ubicaciones").insert({ codigo, ambiente: codigo[0], descripcion: opcional(fd, "descripcion") });
  if (error) return { error: error.code === "23505" ? "Ese código ya existe." : "No se pudo crear (la crean los jefes y el admin)." };
  refrescar();
  return { ok: `Ubicación ${codigo} creada.` };
}

/** Admin: pasar todos los productos "General" de una categoría a un área. */
export async function asignarAreaCategoria(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  if (!esAdmin(perfil)) return { error: "Solo el admin." };
  const categoria = texto(fd, "categoria");
  const area = idOpcional(fd, "area_id");
  if (!/^[A-Z]{3}$/.test(categoria) || !area) return { error: "Elige la categoría y el área." };
  const { data, error } = await supabase.from("inv_productos").update({ area_id: area }).eq("categoria", categoria).is("area_id", null).select("id");
  if (error) return { error: "No se pudo asignar." };
  refrescar();
  return { ok: `${data?.length ?? 0} productos pasaron a esa área.` };
}
