import type { PersonaResumen } from "./tipos";

/*
 * Finanzas de ASTRA Bolivia. Todo en bolivianos (Bs).
 * Los montos solo los ven Finanzas y el admin; cada área ve sus solicitudes y su presupuesto.
 */

export const CATEGORIAS_INGRESO = [
  { valor: "talleres", texto: "Talleres y cursos" },
  { valor: "patrocinio", texto: "Patrocinios" },
  { valor: "donacion", texto: "Donaciones" },
  { valor: "venta", texto: "Venta de kits y productos" },
  { valor: "aporte", texto: "Aportes" },
  { valor: "otro", texto: "Otro ingreso" },
] as const;

export const CATEGORIAS_GASTO = [
  { valor: "materiales", texto: "Materiales" },
  { valor: "equipos", texto: "Equipos" },
  { valor: "transporte", texto: "Transporte" },
  { valor: "alimentacion", texto: "Alimentación" },
  { valor: "servicios", texto: "Servicios" },
  { valor: "personal", texto: "Personal y honorarios" },
  { valor: "marketing", texto: "Publicidad y marketing" },
  { valor: "otro", texto: "Otro gasto" },
] as const;

/** Gastos de operación del Observatorio Astronómico San Agustín. */
export const CATEGORIAS_OAS = [
  { valor: "mantenimiento", texto: "Mantenimiento" },
  { valor: "equipos", texto: "Equipos y telescopios" },
  { valor: "servicios", texto: "Servicios básicos" },
  { valor: "actividades", texto: "Talleres y actividades" },
  { valor: "personal", texto: "Personal" },
  { valor: "limpieza", texto: "Limpieza e insumos" },
  { valor: "transporte", texto: "Transporte" },
  { valor: "otro", texto: "Otro" },
] as const;

export const METODOS = [
  { valor: "efectivo", texto: "Efectivo" },
  { valor: "transferencia", texto: "Transferencia" },
  { valor: "qr", texto: "QR" },
  { valor: "tarjeta", texto: "Tarjeta" },
  { valor: "otro", texto: "Otro" },
] as const;

export const FACTURAS = [
  { valor: "con", texto: "Con factura", clase: "bg-emerald-50 text-emerald-800" },
  { valor: "sin", texto: "Sin factura", clase: "bg-[#eef0f5] text-gris" },
] as const;

export const TIPOS_SOLICITUD = [
  { valor: "compra", texto: "Compra", detalle: "Finanzas compra o paga directamente" },
  { valor: "reembolso", texto: "Reembolso", detalle: "Ya lo pagaste tú y pides que te devuelvan" },
  { valor: "adelanto", texto: "Adelanto de fondos", detalle: "Recibes el dinero antes y luego rindes cuentas" },
] as const;

export const ESTADOS_SOLICITUD = [
  { valor: "pendiente", texto: "Por revisar", clase: "bg-[#fbf0d9] text-[#7a5410]" },
  { valor: "aprobada", texto: "Aprobada", clase: "bg-[#e3e6f3] text-noche" },
  { valor: "rechazada", texto: "Rechazada", clase: "bg-[#f7e3e1] text-[#8a2a24]" },
  { valor: "pagada", texto: "Pagada", clase: "bg-emerald-50 text-emerald-800" },
] as const;

export type Caja = "astra" | "oas";
export type TipoMovimiento = "ingreso" | "gasto";
export type Factura = (typeof FACTURAS)[number]["valor"];
export type EstadoSolicitud = (typeof ESTADOS_SOLICITUD)[number]["valor"];
export type TipoSolicitud = (typeof TIPOS_SOLICITUD)[number]["valor"];

/** Busca la opción de una lista por su valor (o la primera, si no existe). */
export function opcion<T extends { valor: string }>(lista: readonly T[], valor: string | null | undefined): T {
  return lista.find((o) => o.valor === valor) ?? lista[0];
}

type OpcionSimple = { readonly valor: string; readonly texto: string };

/** Lista de categorías que corresponde a la caja y al tipo de movimiento. */
export const categoriasDe = (caja: Caja, tipo: TipoMovimiento): readonly OpcionSimple[] =>
  caja === "oas" ? CATEGORIAS_OAS : tipo === "ingreso" ? CATEGORIAS_INGRESO : CATEGORIAS_GASTO;

export const categoriaDe = (caja: Caja, tipo: TipoMovimiento, valor: string) => opcion(categoriasDe(caja, tipo), valor).texto;

/** 1234.5 → "Bs 1.234,50" */
export function bs(n: number | string | null | undefined): string {
  return `Bs ${Number(n ?? 0).toLocaleString("es-BO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const suma = (lista: { monto: number | string }[]) => lista.reduce((t, m) => t + Number(m.monto), 0);

/** "2027-03" → "marzo 2027" */
export function nombreMes(ym: string): string {
  const [a, m] = ym.split("-").map(Number);
  return new Intl.DateTimeFormat("es-BO", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(a, m - 1, 1)));
}

/** Primer día del mes siguiente a "2027-03" → "2027-04-01". */
export function finDeMes(ym: string): string {
  const [a, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 10);
}

export type Movimiento = {
  id: string;
  caja: Caja;
  tipo: TipoMovimiento;
  monto: number;
  fecha: string;
  concepto: string;
  categoria: string;
  area_id: string | null;
  factura: Factura;
  nro_factura: string | null;
  metodo: string;
  notas: string | null;
  oas_periodo_id: string | null;
  solicitud_id: string | null;
  pendiente_id: string | null;
  registrado_por: string | null;
  creado_en: string;
  area: { id: string; nombre: string } | null;
  autor: PersonaResumen | null;
};
export const SELECT_MOVIMIENTO =
  "*, area:areas(id, nombre), autor:perfiles!fin_movimientos_registrado_por_fkey(id, nombre, email)";

export type Solicitud = {
  id: string;
  solicitante_id: string;
  area_id: string | null;
  tipo: TipoSolicitud;
  concepto: string;
  detalle: string | null;
  monto: number;
  factura: Factura;
  fecha_necesaria: string | null;
  estado: EstadoSolicitud;
  comentario: string | null;
  revisado_por: string | null;
  revisado_en: string | null;
  pagado_en: string | null;
  creado_en: string;
  area: { id: string; nombre: string } | null;
  solicitante: PersonaResumen | null;
  revisor: PersonaResumen | null;
};
export const SELECT_SOLICITUD =
  "*, area:areas(id, nombre), solicitante:perfiles!fin_solicitudes_solicitante_id_fkey(id, nombre, email), revisor:perfiles!fin_solicitudes_revisado_por_fkey(id, nombre, email)";

export type Pendiente = {
  id: string;
  tipo: "cobrar" | "pagar";
  contraparte: string;
  concepto: string;
  monto: number;
  fecha_limite: string | null;
  area_id: string | null;
  estado: "pendiente" | "hecho";
  notas: string | null;
  creado_en: string;
  resuelto_en: string | null;
  area: { id: string; nombre: string } | null;
};
export const SELECT_PENDIENTE = "*, area:areas(id, nombre)";

export type PeriodoOas = {
  id: string;
  nombre: string;
  fuente: string;
  monto: number;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  notas: string | null;
  creado_en: string;
};

export type Presupuesto = { id: string; area_id: string; anio: number; monto: number; notas: string | null };

/** Monto fijo que FESA paga para las operaciones del OAS. */
export const MONTO_FESA = 8880.8;
