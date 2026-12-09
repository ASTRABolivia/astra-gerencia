"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { avisarSolicitudNueva, avisarSolicitudRevisada } from "../correo";
import {
  CATEGORIAS_GASTO,
  CATEGORIAS_INGRESO,
  CATEGORIAS_OAS,
  FACTURAS,
  METODOS,
  TIPOS_SOLICITUD,
  obtenerFinanzas,
  opcion,
} from "../finanzas";
import { estaEnArea, nombreDe } from "../formato";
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
function monto(fd: FormData, k: string): number {
  let t = texto(fd, k).replace(/\s|bs/gi, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

const refrescar = () => {
  revalidatePath("/finanzas", "layout");
  revalidatePath("/solicitudes");
};

// ---------- Movimientos (ingresos y gastos) ----------

function leerMovimiento(fd: FormData) {
  const caja = texto(fd, "caja") === "oas" ? "oas" : "astra";
  const tipo = caja === "oas" ? "gasto" : texto(fd, "tipo");
  const categorias = caja === "oas" ? CATEGORIAS_OAS : tipo === "ingreso" ? CATEGORIAS_INGRESO : CATEGORIAS_GASTO;
  const datos = {
    caja,
    tipo,
    monto: monto(fd, "monto"),
    fecha: texto(fd, "fecha"),
    concepto: texto(fd, "concepto"),
    categoria: texto(fd, "categoria") || "otro",
    area_id: caja === "oas" ? null : opcional(fd, "area_id"),
    factura: texto(fd, "factura"),
    nro_factura: texto(fd, "factura") === "con" ? opcional(fd, "nro_factura") : null,
    metodo: texto(fd, "metodo") || "efectivo",
    notas: opcional(fd, "notas"),
    oas_periodo_id: caja === "oas" ? opcional(fd, "oas_periodo_id") : null,
  };
  if (tipo !== "ingreso" && tipo !== "gasto") return { error: "Elige si es ingreso o gasto." } as const;
  if (!(datos.monto > 0)) return { error: "Escribe un monto mayor a 0 (en Bs)." } as const;
  if (!FECHA.test(datos.fecha)) return { error: "Pon la fecha." } as const;
  if (datos.concepto.length < 2) return { error: "Escribe el concepto (qué se compró o cobró)." } as const;
  if (!valido(categorias, datos.categoria)) return { error: "Elige la categoría." } as const;
  if (!valido(FACTURAS, datos.factura)) return { error: "Indica si tiene factura o no." } as const;
  if (!valido(METODOS, datos.metodo)) return { error: "Elige cómo se pagó." } as const;
  if (datos.area_id && !ID.test(datos.area_id)) return { error: "Área no válida." } as const;
  if (caja === "oas" && !(datos.oas_periodo_id && ID.test(datos.oas_periodo_id))) return { error: "Elige el periodo del OAS." } as const;
  datos.concepto = datos.concepto.slice(0, 160);
  datos.nro_factura = datos.nro_factura?.slice(0, 40) ?? null;
  return { datos } as const;
}

export async function registrarMovimiento(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerFinanzas();
  const r = leerMovimiento(fd);
  if ("error" in r) return { error: r.error };
  const { error } = await supabase.from("fin_movimientos").insert({ ...r.datos, registrado_por: perfil.id });
  if (error) return { error: "No se pudo registrar el movimiento." };
  refrescar();
  return { ok: `${r.datos.tipo === "ingreso" ? "Ingreso" : "Gasto"} registrado.` };
}

export async function editarMovimiento(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerFinanzas();
  const r = leerMovimiento(fd);
  if ("error" in r) return { error: r.error };
  // La caja (ASTRA u OAS) no cambia al editar.
  const cambios: Partial<typeof r.datos> = { ...r.datos };
  delete cambios.caja;
  const { data, error } = await supabase
    .from("fin_movimientos")
    .update(cambios)
    .eq("id", id)
    .select("id");
  if (error || !data?.length) return { error: "No se pudo guardar el movimiento." };
  refrescar();
  return { ok: "Movimiento guardado." };
}

export async function borrarMovimiento(id: string): Promise<Estado> {
  const { supabase } = await obtenerFinanzas();
  const { data } = await supabase.from("fin_movimientos").delete().eq("id", id).select("id");
  if (!data?.length) return { error: "Solo el jefe de Finanzas puede borrar movimientos." };
  refrescar();
  return {};
}

// ---------- Presupuesto por área ----------

export async function guardarPresupuesto(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, jefe } = await obtenerFinanzas();
  if (!jefe) return { error: "Solo el jefe de Finanzas fija los presupuestos." };
  const area_id = texto(fd, "area_id");
  const anio = Number(texto(fd, "anio"));
  const m = monto(fd, "monto");
  if (!ID.test(area_id)) return { error: "Elige el área." };
  if (!Number.isInteger(anio) || anio < 2020 || anio > 2100) return { error: "Año no válido." };
  if (!(m >= 0)) return { error: "Escribe el monto del presupuesto (en Bs)." };
  const { error } = await supabase
    .from("fin_presupuestos")
    .upsert({ area_id, anio, monto: m, notas: opcional(fd, "notas") }, { onConflict: "area_id,anio" });
  if (error) return { error: "No se pudo guardar el presupuesto." };
  refrescar();
  revalidatePath("/", "layout");
  return { ok: "Presupuesto guardado." };
}

// ---------- Solicitudes de fondos ----------

type FilaSolicitud = {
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

  const { data, error } = await supabase
    .from("fin_solicitudes")
    .insert({ ...datos, solicitante_id: perfil.id })
    .select("id")
    .single();
  if (error || !data) return { error: "No se pudo enviar la solicitud." };

  const quien = nombreDe(perfil);
  after(async () => {
    try {
      const admin = crearClienteAdmin();
      const [{ data: s }, { data: jefes }] = await Promise.all([
        admin.from("fin_solicitudes").select("concepto, detalle, monto, tipo, area:areas(nombre)").eq("id", data.id).single(),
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
  const { data, error } = await supabase
    .from("fin_solicitudes")
    .update({ estado, comentario })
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
  const fecha = texto(fd, "fecha");
  const categoria = texto(fd, "categoria") || "otro";
  const metodo = texto(fd, "metodo") || "efectivo";
  const factura = texto(fd, "factura") || s.factura;
  if (!FECHA.test(fecha)) return { error: "Pon la fecha del pago." };
  if (!valido(CATEGORIAS_GASTO, categoria) || !valido(METODOS, metodo) || !valido(FACTURAS, factura)) {
    return { error: "Revisa la categoría, el método y la factura." };
  }

  const { error: e1 } = await supabase.from("fin_movimientos").insert({
    caja: "astra",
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
    registrado_por: perfil.id,
  });
  // Si ya existía el gasto de esta solicitud (código 23505), solo falta marcarla.
  if (e1 && e1.code !== "23505") return { error: "No se pudo registrar el gasto." };
  const { data, error } = await supabase.from("fin_solicitudes").update({ estado: "pagada" }).eq("id", id).select("solicitante_id");
  if (error || !data?.length) return { error: "Se registró el gasto, pero no se pudo marcar como pagada. Intenta de nuevo." };
  if (data[0].solicitante_id !== perfil.id) avisarAlSolicitante(id, "pagada", nombreDe(perfil));
  refrescar();
  return { ok: "Pagada. El gasto quedó registrado en Movimientos." };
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
    tipo: texto(fd, "tipo"),
    contraparte: texto(fd, "contraparte"),
    concepto: texto(fd, "concepto"),
    monto: monto(fd, "monto"),
    fecha_limite: opcional(fd, "fecha_limite"),
    area_id: opcional(fd, "area_id"),
    notas: opcional(fd, "notas"),
  };
  if (datos.tipo !== "cobrar" && datos.tipo !== "pagar") return { error: "Elige si es un cobro o un pago." };
  if (datos.contraparte.length < 2) return { error: datos.tipo === "cobrar" ? "¿Quién nos debe?" : "¿A quién le debemos?" };
  if (datos.concepto.length < 2) return { error: "Escribe el concepto." };
  if (!(datos.monto > 0)) return { error: "Escribe el monto en Bs." };
  if (datos.fecha_limite && !FECHA.test(datos.fecha_limite)) return { error: "Fecha no válida." };
  const { error } = await supabase.from("fin_pendientes").insert({ ...datos, creado_por: perfil.id });
  if (error) return { error: "No se pudo guardar." };
  refrescar();
  return { ok: datos.tipo === "cobrar" ? "Cobro pendiente anotado." : "Pago pendiente anotado." };
}

/** Marcar como cobrado / pagado: registra el ingreso o gasto en Movimientos. */
export async function resolverPendiente(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerFinanzas();
  const { data: p } = await supabase.from("fin_pendientes").select("*").eq("id", id).maybeSingle();
  if (!p || p.estado !== "pendiente") return { error: "Ya estaba resuelto." };
  const tipo = p.tipo === "cobrar" ? "ingreso" : "gasto";
  const categoria = texto(fd, "categoria") || "otro";
  const fecha = texto(fd, "fecha");
  const metodo = texto(fd, "metodo") || "efectivo";
  const factura = texto(fd, "factura");
  if (!FECHA.test(fecha)) return { error: "Pon la fecha." };
  if (!valido(tipo === "ingreso" ? CATEGORIAS_INGRESO : CATEGORIAS_GASTO, categoria) || !valido(METODOS, metodo) || !valido(FACTURAS, factura)) {
    return { error: "Revisa la categoría, el método y la factura." };
  }
  const { error: e1 } = await supabase.from("fin_movimientos").insert({
    caja: "astra",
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
    registrado_por: perfil.id,
  });
  if (e1 && e1.code !== "23505") return { error: "No se pudo registrar el movimiento." };
  await supabase.from("fin_pendientes").update({ estado: "hecho", resuelto_en: new Date().toISOString() }).eq("id", id);
  refrescar();
  return { ok: tipo === "ingreso" ? "Cobrado. El ingreso quedó en Movimientos." : "Pagado. El gasto quedó en Movimientos." };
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
