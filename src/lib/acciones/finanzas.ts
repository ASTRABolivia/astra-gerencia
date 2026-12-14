"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { avisarSolicitudNueva, avisarSolicitudRevisada } from "../correo";
import {
  FACTURAS,
  bs,
  METODOS,
  TIPOS_SOLICITUD,
  categoriasDe,
  entidad,
  esCaja,
  obtenerFinanzas,
  opcion,
  type Caja,
} from "../finanzas";
import { estaEnArea, nombreDe } from "../formato";
import { leerMonto } from "../numeros";
import { obtenerSesion } from "../sesion";
import { crearClienteAdmin } from "../supabase/server";
import type { Estado } from "../tipos";

/*
 * Acciones de Finanzas. Los permisos reales los aplica la base de datos (RLS y triggers):
 * registrar → cualquiera de Finanzas; aprobar, fijar presupuestos y borrar → jefe de Finanzas o admin;
 * pedir fondos → cualquier persona activa, para sus propias áreas.
 */

const texto = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opcional = (fd: FormData, k: string) => texto(fd, k) || null;
const valido = (lista: readonly { valor: string }[], v: string) => lista.some((o) => o.valor === v);
const ID = /^[0-9a-f-]{36}$/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** "1.234,50", "1234.5" o "1234,5" → 1234.5 */
const monto = (fd: FormData, k: string): number => leerMonto(texto(fd, k));

type Cliente = Awaited<ReturnType<typeof obtenerSesion>>["supabase"];

/** Evento elegido en el formulario: vacío → null; si no existe o la persona no lo ve → error. */
async function leerEvento(supabase: Cliente, fd: FormData): Promise<{ evento_id: string | null } | { error: string }> {
  const id = texto(fd, "evento_id");
  if (!id) return { evento_id: null };
  if (!ID.test(id)) return { error: "Evento no válido." };
  const { data } = await supabase.from("eventos").select("id").eq("id", id).maybeSingle();
  return data ? { evento_id: id } : { error: "Ese evento ya no existe o no lo puedes ver." };
}

const refrescar = () => {
  revalidatePath("/finanzas", "layout");
  revalidatePath("/solicitudes");
};

// ---------- Movimientos (ingresos y gastos) ----------

const cajaDe = (fd: FormData): Caja | null => {
  const c = texto(fd, "caja");
  return esCaja(c) ? c : null;
};

function leerMovimiento(fd: FormData) {
  const caja = cajaDe(fd);
  const tipo = texto(fd, "tipo");
  if (!caja) return { error: "Entidad no válida." } as const;
  if (tipo !== "ingreso" && tipo !== "gasto") return { error: "Elige si es ingreso o gasto." } as const;
  const datos = {
    caja,
    tipo,
    monto: monto(fd, "monto"),
    fecha: texto(fd, "fecha"),
    concepto: texto(fd, "concepto"),
    categoria: texto(fd, "categoria") || "otro",
    area_id: opcional(fd, "area_id"),
    factura: texto(fd, "factura"),
    nro_factura: texto(fd, "factura") === "con" ? opcional(fd, "nro_factura") : null,
    metodo: texto(fd, "metodo") || "efectivo",
    notas: opcional(fd, "notas"),
  };
  if (!(datos.monto > 0)) return { error: "Escribe un monto mayor a 0 (en Bs)." } as const;
  if (!FECHA.test(datos.fecha)) return { error: "Pon la fecha." } as const;
  if (datos.concepto.length < 2) return { error: "Escribe el concepto (qué se compró o cobró)." } as const;
  if (!valido(categoriasDe(caja, tipo), datos.categoria)) return { error: "Elige la categoría." } as const;
  if (!valido(FACTURAS, datos.factura)) return { error: "Indica si tiene factura o no." } as const;
  if (!valido(METODOS, datos.metodo)) return { error: "Elige cómo se pagó." } as const;
  if (datos.area_id && !ID.test(datos.area_id)) return { error: "Área no válida." } as const;
  datos.concepto = datos.concepto.slice(0, 160);
  datos.nro_factura = datos.nro_factura?.slice(0, 40) ?? null;
  return { datos } as const;
}

export async function registrarMovimiento(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerFinanzas();
  const r = leerMovimiento(fd);
  if ("error" in r) return { error: r.error };
  const ev = await leerEvento(supabase, fd);
  if ("error" in ev) return { error: ev.error };
  const { error } = await supabase.from("fin_movimientos").insert({ ...r.datos, ...ev, registrado_por: perfil.id });
  if (error) return { error: "No se pudo registrar el movimiento." };
  refrescar();
  return { ok: `${r.datos.tipo === "ingreso" ? "Ingreso" : "Gasto"} registrado en ${entidad(r.datos.caja).texto}.` };
}

export async function editarMovimiento(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerFinanzas();
  const { data: antes } = await supabase.from("fin_movimientos").select("caja, giro_id").eq("id", id).maybeSingle();
  if (!antes) return { error: "Movimiento no encontrado." };
  if (antes.giro_id) return { error: "Los giros internos no se editan: bórralo y regístralo de nuevo." };
  // La entidad no cambia al editar.
  fd.set("caja", antes.caja);
  const r = leerMovimiento(fd);
  if ("error" in r) return { error: r.error };
  const ev = await leerEvento(supabase, fd);
  if ("error" in ev) return { error: ev.error };
  const cambios: Partial<typeof r.datos> & { evento_id?: string | null } = { ...r.datos, ...ev };
  delete cambios.caja;
  const { data, error } = await supabase.from("fin_movimientos").update(cambios).eq("id", id).select("id");
  if (error || !data?.length) return { error: "No se pudo guardar el movimiento." };
  refrescar();
  return { ok: "Movimiento guardado." };
}

/** Borra un movimiento (si es un giro interno, se borran sus dos lados). */
export async function borrarMovimiento(id: string): Promise<Estado> {
  const { supabase } = await obtenerFinanzas();
  const { data: m } = await supabase.from("fin_movimientos").select("giro_id").eq("id", id).maybeSingle();
  const consulta = supabase.from("fin_movimientos").delete();
  const { data } = await (m?.giro_id ? consulta.eq("giro_id", m.giro_id) : consulta.eq("id", id)).select("id");
  if (!data?.length) return { error: "Solo el jefe de Finanzas puede borrar movimientos." };
  refrescar();
  return {};
}

/** Corrige un giro interno: cambia monto, fecha, motivo y método en sus dos lados a la vez. */
export async function editarGiro(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerFinanzas();
  const { data: m } = await supabase.from("fin_movimientos").select("giro_id").eq("id", id).maybeSingle();
  if (!m?.giro_id) return { error: "Giro no encontrado." };
  const { data: lados } = await supabase.from("fin_movimientos").select("id, caja, tipo").eq("giro_id", m.giro_id);
  const sale = lados?.find((l) => l.tipo === "gasto");
  const entra = lados?.find((l) => l.tipo === "ingreso");
  if (!sale || !entra) return { error: "A este giro le falta uno de sus lados. Bórralo y regístralo de nuevo." };
  const nuevoMonto = monto(fd, "monto");
  const fecha = texto(fd, "fecha");
  const motivo = (texto(fd, "concepto") || "Giro interno").slice(0, 120);
  const metodo = texto(fd, "metodo") || "transferencia";
  if (!(nuevoMonto > 0)) return { error: "Escribe el monto del giro (en Bs)." };
  if (!FECHA.test(fecha)) return { error: "Pon la fecha del giro." };
  if (!valido(METODOS, metodo)) return { error: "Elige cómo se hizo el giro." };
  const comun = { monto: nuevoMonto, fecha, metodo };
  const [r1, r2] = await Promise.all([
    supabase.from("fin_movimientos").update({ ...comun, concepto: `Giro a ${entidad(entra.caja).texto}: ${motivo}`.slice(0, 160) }).eq("id", sale.id).select("id"),
    supabase.from("fin_movimientos").update({ ...comun, concepto: `Giro desde ${entidad(sale.caja).texto}: ${motivo}`.slice(0, 160) }).eq("id", entra.id).select("id"),
  ]);
  if (r1.error || r2.error || !r1.data?.length || !r2.data?.length) return { error: "No se pudo guardar el giro." };
  refrescar();
  return { ok: `Giro corregido: ${entidad(sale.caja).texto} → ${entidad(entra.caja).texto}, ${bs(nuevoMonto)}.` };
}

/** Giro interno: pasa dinero de una entidad a otra (gasto en una, ingreso en la otra). */
export async function registrarGiro(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerFinanzas();
  const origen = texto(fd, "origen");
  const destino = texto(fd, "destino");
  const m = monto(fd, "monto");
  const fecha = texto(fd, "fecha");
  const concepto = texto(fd, "concepto") || "Giro interno";
  const metodo = texto(fd, "metodo") || "transferencia";
  if (!esCaja(origen) || !esCaja(destino)) return { error: "Elige de qué entidad sale y a cuál entra." };
  if (origen === destino) return { error: "El giro debe ser entre dos entidades distintas." };
  if (!(m > 0)) return { error: "Escribe el monto del giro (en Bs)." };
  if (!FECHA.test(fecha)) return { error: "Pon la fecha del giro." };
  if (!valido(METODOS, metodo)) return { error: "Elige cómo se hizo el giro." };
  const { error } = await supabase.rpc("fin_registrar_giro", {
    origen,
    destino,
    monto: m,
    fecha,
    concepto: concepto.slice(0, 120),
    metodo,
  });
  if (error) return { error: "No se pudo registrar el giro." };
  refrescar();
  return { ok: `Giro registrado: ${entidad(origen).texto} → ${entidad(destino).texto}.` };
}

// ---------- Presupuesto por área ----------

export async function guardarPresupuesto(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, jefe } = await obtenerFinanzas();
  if (!jefe) return { error: "Solo el jefe de Finanzas fija los presupuestos." };
  const caja = cajaDe(fd);
  if (!caja) return { error: "Entidad no válida." };
  const area_id = texto(fd, "area_id");
  const anio = Number(texto(fd, "anio"));
  const m = monto(fd, "monto");
  if (!ID.test(area_id)) return { error: "Elige el área." };
  if (!Number.isInteger(anio) || anio < 2020 || anio > 2100) return { error: "Año no válido." };
  if (!(m >= 0)) return { error: "Escribe el monto del presupuesto (en Bs)." };
  const { error } = await supabase
    .from("fin_presupuestos")
    .upsert({ caja, area_id, anio, monto: m, notas: opcional(fd, "notas") }, { onConflict: "caja,area_id,anio" });
  if (error?.code === "23505") {
    return { error: "Esta área ya tiene presupuesto en otra entidad ese año. Se podrá tener en varias entidades cuando se publique la versión 3.2." };
  }
  if (error) return { error: "No se pudo guardar el presupuesto." };
  refrescar();
  revalidatePath("/", "layout");
  return { ok: "Presupuesto guardado." };
}

// ---------- Solicitudes de fondos ----------

type FilaSolicitud = {
  caja?: string;
  concepto: string;
  detalle: string | null;
  monto: number;
  tipo: string;
  comentario: string | null;
  area: { nombre: string } | null;
  solicitante: { email: string; nombre: string; activo: boolean } | null;
};

/** Cualquier persona activa pide fondos para una de sus áreas. Se avisa por correo a Finanzas. */
export async function crearSolicitud(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  const datos = {
    caja: cajaDe(fd) ?? "astra",
    tipo: texto(fd, "tipo") || "compra",
    concepto: texto(fd, "concepto"),
    detalle: opcional(fd, "detalle"),
    monto: monto(fd, "monto"),
    area_id: opcional(fd, "area_id"),
    factura: texto(fd, "factura"),
    fecha_necesaria: opcional(fd, "fecha_necesaria"),
  };
  if (!valido(TIPOS_SOLICITUD, datos.tipo)) return { error: "Elige el tipo de solicitud." };
  if (datos.concepto.length < 2) return { error: "Escribe para qué es el dinero." };
  if (!(datos.monto > 0)) return { error: "Escribe el monto en Bs." };
  if (!valido(FACTURAS, datos.factura)) return { error: "Indica si habrá factura o no." };
  if (datos.fecha_necesaria && !FECHA.test(datos.fecha_necesaria)) return { error: "Fecha no válida." };
  if (datos.area_id && !estaEnArea(perfil, datos.area_id)) return { error: "Solo puedes pedir fondos para tus áreas." };
  datos.concepto = datos.concepto.slice(0, 160);
  const ev = await leerEvento(supabase, fd);
  if ("error" in ev) return { error: ev.error };

  const { data, error } = await supabase
    .from("fin_solicitudes")
    .insert({ ...datos, ...ev, solicitante_id: perfil.id })
    .select("id")
    .single();
  if (error || !data) return { error: "No se pudo enviar la solicitud." };

  const quien = nombreDe(perfil);
  after(async () => {
    try {
      const admin = crearClienteAdmin();
      const [{ data: s }, { data: jefes }] = await Promise.all([
        admin.from("fin_solicitudes").select("caja, concepto, detalle, monto, tipo, area:areas(nombre)").eq("id", data.id).single(),
        admin
          .from("miembros_area")
          .select("perfil:perfiles!inner(id, email, nombre, activo), area:areas!inner(clave)")
          .eq("rol_area", "jefe")
          .eq("area.clave", "finanzas")
          .eq("perfil.activo", true),
      ]);
      let para = ((jefes ?? []) as unknown as { perfil: { id: string; email: string; nombre: string } }[]).map((j) => j.perfil);
      if (!para.length) {
        const { data: admins } = await admin.from("perfiles").select("id, email, nombre").eq("rol", "admin").eq("activo", true);
        para = admins ?? [];
      }
      para = para.filter((p) => p.id !== perfil.id && p.email);
      if (!s || !para.length) return;
      const fila = s as unknown as FilaSolicitud;
      await avisarSolicitudNueva({
        para: para.map((p) => ({ email: p.email, nombre: nombreDe(p) })),
        solicitante: quien,
        solicitud: { ...fila, tipo: opcion(TIPOS_SOLICITUD, fila.tipo).texto, area: fila.area?.nombre ?? null },
        entidad: { texto: entidad(fila.caja).texto, ruta: `/finanzas/${entidad(fila.caja).valor}/solicitudes` },
      });
    } catch (e) {
      console.error("[correo] Error avisando la solicitud:", e);
    }
  });

  revalidatePath("/solicitudes");
  revalidatePath("/finanzas", "layout");
  return { ok: "Solicitud enviada a Finanzas. Te avisaremos por correo cuando la revisen." };
}

/** Quien la pidió la cancela mientras está por revisar (o el jefe de Finanzas la borra). */
export async function cancelarSolicitud(id: string): Promise<Estado> {
  const { supabase } = await obtenerSesion();
  const { data } = await supabase.from("fin_solicitudes").delete().eq("id", id).select("id");
  if (!data?.length) return { error: "Solo se puede cancelar mientras está por revisar." };
  refrescar();
  return {};
}

function avisarAlSolicitante(id: string, estado: "aprobada" | "rechazada" | "pagada", quien: string) {
  after(async () => {
    try {
      const { data } = await crearClienteAdmin()
        .from("fin_solicitudes")
        .select("concepto, detalle, monto, tipo, comentario, area:areas(nombre), solicitante:perfiles!fin_solicitudes_solicitante_id_fkey(email, nombre, activo)")
        .eq("id", id)
        .single();
      const s = data as unknown as FilaSolicitud | null;
      if (!s?.solicitante?.email || !s.solicitante.activo) return;
      await avisarSolicitudRevisada({
        para: s.solicitante.email,
        nombre: nombreDe(s.solicitante),
        estado,
        revisadoPor: quien,
        comentario: s.comentario,
        solicitud: { ...s, tipo: opcion(TIPOS_SOLICITUD, s.tipo).texto, area: s.area?.nombre ?? null },
      });
    } catch (e) {
      console.error("[correo] Error avisando la revisión:", e);
    }
  });
}

/** Aprobar o rechazar (jefe de Finanzas o admin). */
export async function revisarSolicitud(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil, jefe } = await obtenerFinanzas();
  const estado = texto(fd, "decision");
  if (!jefe) return { error: "Solo el jefe de Finanzas aprueba o rechaza." };
  if (estado !== "aprobada" && estado !== "rechazada") return { error: "Elige aprobar o rechazar." };
  const comentario = opcional(fd, "comentario");
  if (estado === "rechazada" && !comentario) return { error: "Cuenta brevemente por qué se rechaza." };
  // Al aprobar se puede cambiar la entidad que paga.
  const caja = cajaDe(fd);
  const { data, error } = await supabase
    .from("fin_solicitudes")
    .update(caja ? { estado, comentario, caja } : { estado, comentario })
    .eq("id", id)
    .eq("estado", "pendiente")
    .select("solicitante_id");
  if (error || !data?.length) return { error: "No se pudo revisar (quizás ya fue revisada)." };
  if (data[0].solicitante_id !== perfil.id) avisarAlSolicitante(id, estado, nombreDe(perfil));
  refrescar();
  return { ok: estado === "aprobada" ? "Solicitud aprobada." : "Solicitud rechazada." };
}

/** Pagar una solicitud aprobada: registra el gasto y la marca como pagada. */
export async function pagarSolicitud(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerFinanzas();
  const { data: s } = await supabase.from("fin_solicitudes").select("*").eq("id", id).maybeSingle();
  if (!s) return { error: "Solicitud no encontrada." };
  if (s.estado !== "aprobada") return { error: "Solo se pagan solicitudes aprobadas." };
  const caja: Caja = esCaja(s.caja) ? s.caja : "astra";
  const fecha = texto(fd, "fecha");
  const categoria = texto(fd, "categoria") || "otro";
  const metodo = texto(fd, "metodo") || "efectivo";
  const factura = texto(fd, "factura") || s.factura;
  if (!FECHA.test(fecha)) return { error: "Pon la fecha del pago." };
  if (!valido(categoriasDe(caja, "gasto"), categoria) || !valido(METODOS, metodo) || !valido(FACTURAS, factura)) {
    return { error: "Revisa la categoría, el método y la factura." };
  }

  const { error: e1 } = await supabase.from("fin_movimientos").insert({
    caja,
    tipo: "gasto",
    monto: s.monto,
    fecha,
    concepto: s.concepto,
    categoria,
    area_id: s.area_id,
    factura,
    nro_factura: factura === "con" ? opcional(fd, "nro_factura") : null,
    metodo,
    notas: `Solicitud de fondos (${opcion(TIPOS_SOLICITUD, s.tipo).texto.toLowerCase()})`,
    solicitud_id: s.id,
    evento_id: s.evento_id ?? null,
    registrado_por: perfil.id,
  });
  // Si ya existía el gasto de esta solicitud (código 23505), solo falta marcarla.
  if (e1 && e1.code !== "23505") return { error: "No se pudo registrar el gasto." };
  const { data, error } = await supabase.from("fin_solicitudes").update({ estado: "pagada" }).eq("id", id).select("solicitante_id");
  if (error || !data?.length) return { error: "Se registró el gasto, pero no se pudo marcar como pagada. Intenta de nuevo." };
  if (data[0].solicitante_id !== perfil.id) avisarAlSolicitante(id, "pagada", nombreDe(perfil));
  refrescar();
  return { ok: `Pagada. El gasto quedó registrado en ${entidad(caja).texto}.` };
}

/**
 * El jefe de Finanzas o el admin corrige cualquier solicitud, también las del historial.
 * Si ya está pagada, el gasto que generó se corrige igual (monto, concepto, área, evento, entidad, factura).
 */
export async function editarSolicitud(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, jefe } = await obtenerFinanzas();
  if (!jefe) return { error: "Solo el jefe de Finanzas o el admin pueden editar solicitudes." };
  const { data: antes } = await supabase.from("fin_solicitudes").select("id, estado").eq("id", id).maybeSingle();
  if (!antes) return { error: "Solicitud no encontrada." };

  const area = opcional(fd, "area_id");
  const datos = {
    caja: cajaDe(fd),
    tipo: texto(fd, "tipo"),
    concepto: texto(fd, "concepto").slice(0, 160),
    detalle: opcional(fd, "detalle"),
    monto: monto(fd, "monto"),
    area_id: area,
    factura: texto(fd, "factura"),
    fecha_necesaria: opcional(fd, "fecha_necesaria"),
    comentario: opcional(fd, "comentario")?.slice(0, 300) ?? null,
  };
  if (!datos.caja) return { error: "Elige la entidad que paga." };
  if (!valido(TIPOS_SOLICITUD, datos.tipo)) return { error: "Elige el tipo de solicitud." };
  if (datos.concepto.length < 2) return { error: "Escribe para qué es el dinero." };
  if (!(datos.monto > 0)) return { error: "Escribe el monto en Bs." };
  if (!valido(FACTURAS, datos.factura)) return { error: "Indica si hay factura o no." };
  if (datos.fecha_necesaria && !FECHA.test(datos.fecha_necesaria)) return { error: "Fecha no válida." };
  if (area && !ID.test(area)) return { error: "Área no válida." };
  if (antes.estado === "rechazada" && !datos.comentario) return { error: "Una solicitud rechazada necesita el comentario del porqué." };
  const ev = await leerEvento(supabase, fd);
  if ("error" in ev) return { error: ev.error };

  const { data, error } = await supabase.from("fin_solicitudes").update({ ...datos, ...ev }).eq("id", id).select("id");
  if (error || !data?.length) return { error: "No se pudo guardar la solicitud." };

  if (antes.estado === "pagada") {
    const { data: gasto } = await supabase.from("fin_movimientos").select("categoria").eq("solicitud_id", id).maybeSingle();
    // Si cambia la entidad y la categoría no existe en la nueva, queda en "Otro" (o la primera de la lista).
    const lista = categoriasDe(datos.caja, "gasto");
    const categoria = gasto && !valido(lista, gasto.categoria) ? (lista.find((c) => c.valor === "otro") ?? lista[0]).valor : undefined;
    const { error: e2 } = await supabase
      .from("fin_movimientos")
      .update({
        caja: datos.caja,
        monto: datos.monto,
        concepto: datos.concepto,
        area_id: datos.area_id,
        factura: datos.factura,
        evento_id: ev.evento_id,
        ...(categoria ? { categoria } : {}),
      })
      .eq("solicitud_id", id);
    if (e2) {
      refrescar();
      return { error: "Se guardó la solicitud, pero no se pudo corregir su gasto en Ingresos y gastos. Corrígelo ahí." };
    }
  }
  refrescar();
  return { ok: antes.estado === "pagada" ? "Solicitud corregida, y también su gasto en Ingresos y gastos." : "Solicitud guardada." };
}

/**
 * El jefe de Finanzas o el admin borra una solicitud en cualquier estado (también del historial).
 * Si estaba pagada y se marca "borrar_gasto", también se borra su gasto en Ingresos y gastos.
 */
export async function borrarSolicitud(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, jefe } = await obtenerFinanzas();
  if (!jefe) return { error: "Solo el jefe de Finanzas o el admin pueden borrar solicitudes." };
  const { data: s } = await supabase.from("fin_solicitudes").select("estado").eq("id", id).maybeSingle();
  if (!s) return { error: "Solicitud no encontrada." };
  if (s.estado === "pagada" && texto(fd, "borrar_gasto") === "si") {
    const { error: e1 } = await supabase.from("fin_movimientos").delete().eq("solicitud_id", id);
    if (e1) return { error: "No se pudo borrar el gasto de la solicitud." };
  }
  const { data } = await supabase.from("fin_solicitudes").delete().eq("id", id).select("id");
  if (!data?.length) return { error: "No se pudo borrar la solicitud." };
  refrescar();
  return { ok: "Solicitud borrada." };
}

/** Volver a "por revisar" (jefe de Finanzas). */
export async function reabrirSolicitud(id: string): Promise<Estado> {
  const { supabase } = await obtenerFinanzas();
  const { data } = await supabase.from("fin_solicitudes").update({ estado: "pendiente" }).eq("id", id).neq("estado", "pagada").select("id");
  if (!data?.length) return { error: "No se pudo reabrir." };
  refrescar();
  return {};
}

// ---------- Cobros y pagos pendientes ----------

export async function crearPendiente(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerFinanzas();
  const datos = {
    caja: cajaDe(fd) ?? "astra",
    tipo: texto(fd, "tipo"),
    contraparte: texto(fd, "contraparte"),
    concepto: texto(fd, "concepto"),
    monto: monto(fd, "monto"),
    fecha_limite: opcional(fd, "fecha_limite"),
    area_id: opcional(fd, "area_id"),
    notas: opcional(fd, "notas"),
    // Solo los pagos pueden ser impuestos (retenciones, IVA, IT…).
    impuesto: texto(fd, "tipo") === "pagar" && texto(fd, "impuesto") === "si",
  };
  if (datos.tipo !== "cobrar" && datos.tipo !== "pagar") return { error: "Elige si es un cobro o un pago." };
  if (datos.contraparte.length < 2) return { error: datos.tipo === "cobrar" ? "¿Quién nos debe?" : "¿A quién le debemos?" };
  if (datos.concepto.length < 2) return { error: "Escribe el concepto." };
  if (!(datos.monto > 0)) return { error: "Escribe el monto en Bs." };
  if (datos.fecha_limite && !FECHA.test(datos.fecha_limite)) return { error: "Fecha no válida." };
  const ev = await leerEvento(supabase, fd);
  if ("error" in ev) return { error: ev.error };
  const { error } = await supabase.from("fin_pendientes").insert({ ...datos, ...ev, creado_por: perfil.id });
  if (error) return { error: "No se pudo guardar." };
  refrescar();
  return { ok: datos.tipo === "cobrar" ? "Cobro pendiente anotado." : datos.impuesto ? "Impuesto anotado: ya se descuenta del saldo disponible." : "Pago pendiente anotado." };
}

/** Marcar como cobrado / pagado: registra el ingreso o gasto en Movimientos. */
export async function resolverPendiente(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerFinanzas();
  const { data: p } = await supabase.from("fin_pendientes").select("*").eq("id", id).maybeSingle();
  if (!p || p.estado !== "pendiente") return { error: "Ya estaba resuelto." };
  const tipo = p.tipo === "cobrar" ? "ingreso" : "gasto";
  const caja: Caja = esCaja(p.caja) ? p.caja : "astra";
  const categoria = texto(fd, "categoria") || "otro";
  const fecha = texto(fd, "fecha");
  const metodo = texto(fd, "metodo") || "efectivo";
  const factura = texto(fd, "factura");
  if (!FECHA.test(fecha)) return { error: "Pon la fecha." };
  if (!valido(categoriasDe(caja, tipo), categoria) || !valido(METODOS, metodo) || !valido(FACTURAS, factura)) {
    return { error: "Revisa la categoría, el método y la factura." };
  }
  const { error: e1 } = await supabase.from("fin_movimientos").insert({
    caja,
    tipo,
    monto: p.monto,
    fecha,
    concepto: `${p.concepto} · ${p.contraparte}`.slice(0, 160),
    categoria,
    area_id: p.area_id,
    factura,
    nro_factura: factura === "con" ? opcional(fd, "nro_factura") : null,
    metodo,
    pendiente_id: p.id,
    evento_id: p.evento_id ?? null,
    registrado_por: perfil.id,
  });
  if (e1 && e1.code !== "23505") return { error: "No se pudo registrar el movimiento." };
  await supabase.from("fin_pendientes").update({ estado: "hecho", resuelto_en: new Date().toISOString() }).eq("id", id);
  refrescar();
  return { ok: `${tipo === "ingreso" ? "Cobrado. El ingreso" : "Pagado. El gasto"} quedó en ${entidad(caja).texto}.` };
}

/** Marca (o desmarca) un pago pendiente como impuesto, para descontarlo del saldo disponible. */
export async function marcarImpuesto(id: string, impuesto: boolean): Promise<Estado> {
  const { supabase } = await obtenerFinanzas();
  const { data } = await supabase.from("fin_pendientes").update({ impuesto }).eq("id", id).eq("tipo", "pagar").eq("estado", "pendiente").select("id");
  if (!data?.length) return { error: "No se pudo cambiar." };
  refrescar();
  return {};
}

export async function borrarPendiente(id: string): Promise<Estado> {
  const { supabase } = await obtenerFinanzas();
  const { data } = await supabase.from("fin_pendientes").delete().eq("id", id).select("id");
  if (!data?.length) return { error: "Solo el jefe de Finanzas puede borrarlo." };
  refrescar();
  return {};
}

// ---------- OAS (presupuesto FESA) ----------

function leerPeriodo(fd: FormData) {
  const datos = {
    nombre: texto(fd, "nombre"),
    fuente: texto(fd, "fuente") || "FESA",
    monto: monto(fd, "monto"),
    fecha_inicio: opcional(fd, "fecha_inicio"),
    fecha_fin: opcional(fd, "fecha_fin"),
    notas: opcional(fd, "notas"),
  };
  if (datos.nombre.length < 2) return { error: "Ponle un nombre al periodo (ej. Gestión 2027)." } as const;
  if (!(datos.monto >= 0)) return { error: "Escribe el monto del presupuesto." } as const;
  if (datos.fecha_inicio && datos.fecha_fin && datos.fecha_fin < datos.fecha_inicio) {
    return { error: "La fecha de fin no puede ser antes del inicio." } as const;
  }
  return { datos } as const;
}

export async function crearPeriodoOas(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil, jefe } = await obtenerFinanzas();
  if (!jefe) return { error: "Solo el jefe de Finanzas crea periodos del OAS." };
  const r = leerPeriodo(fd);
  if ("error" in r) return { error: r.error };
  const { error } = await supabase.from("oas_periodos").insert({ ...r.datos, creado_por: perfil.id });
  if (error) return { error: "No se pudo crear el periodo." };
  refrescar();
  return { ok: "Periodo creado." };
}

export async function editarPeriodoOas(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerFinanzas();
  const r = leerPeriodo(fd);
  if ("error" in r) return { error: r.error };
  const { data } = await supabase.from("oas_periodos").update(r.datos).eq("id", id).select("id");
  if (!data?.length) return { error: "Solo el jefe de Finanzas cambia el periodo." };
  refrescar();
  return { ok: "Periodo guardado." };
}
