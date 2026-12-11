import type { PersonaResumen } from "./tipos";

/*
 * Finanzas de ASTRA Bolivia. Todo en bolivianos (Bs).
 * Tres entidades con cuentas separadas: ASTRA, OAS y Patiño (columna "caja").
 * Los montos solo los ven Finanzas y el admin; los jefes de área ven el presupuesto de su área.
 */

export const ENTIDADES = [
  {
    valor: "astra",
    texto: "ASTRA",
    nombre: "ASTRA Bolivia",
    detalle: "Caja principal de ASTRA Bolivia",
    punto: "bg-rojo",
    acento: "text-rojo",
  },
  {
    valor: "oas",
    texto: "OAS",
    nombre: "Observatorio Astronómico San Agustín",
    detalle: "Operaciones del observatorio (aporte de FESA)",
    punto: "bg-dorado",
    acento: "text-[#a67c1f]",
  },
  {
    valor: "patino",
    texto: "Patiño",
    nombre: "Fundación Patiño",
    detalle: "Ingresos por talleres y operaciones con la Fundación Patiño",
    punto: "bg-emerald-600",
    acento: "text-emerald-700",
  },
] as const;

export type Caja = (typeof ENTIDADES)[number]["valor"];
export const esCaja = (v: string | null | undefined): v is Caja => ENTIDADES.some((e) => e.valor === v);
export const entidad = (c: string | null | undefined) => ENTIDADES.find((e) => e.valor === c) ?? ENTIDADES[0];
/** Herramientas de cada entidad (pestañas). */
export const HERRAMIENTAS = ["movimientos", "presupuestos", "solicitudes", "pendientes"] as const;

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

export const CATEGORIAS_INGRESO_OAS = [
  { valor: "aporte_fesa", texto: "Aporte de FESA" },
  { valor: "visitas", texto: "Visitas y actividades" },
  { valor: "donacion", texto: "Donaciones" },
  { valor: "otro", texto: "Otro ingreso" },
] as const;

export const CATEGORIAS_INGRESO_PATINO = [
  { valor: "talleres", texto: "Talleres" },
  { valor: "operaciones", texto: "Operaciones" },
  { valor: "otro", texto: "Otro ingreso" },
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
  { valor: "adelanto", texto: "Adelanto", detalle: "Recibes el dinero antes y luego rindes cuentas" },
  { valor: "sueldo_mentor", texto: "Sueldo mentor(a)", detalle: "Fondo para pagarle a la mentora o al mentor" },
] as const;

export const ESTADOS_SOLICITUD = [
  { valor: "pendiente", texto: "Por revisar", clase: "bg-[#fbf0d9] text-[#7a5410]" },
  { valor: "aprobada", texto: "Aprobada", clase: "bg-[#e3e6f3] text-noche" },
  { valor: "rechazada", texto: "Rechazada", clase: "bg-[#f7e3e1] text-[#8a2a24]" },
  { valor: "pagada", texto: "Pagada", clase: "bg-emerald-50 text-emerald-800" },
] as const;

export type TipoMovimiento = "ingreso" | "gasto";
export type Factura = (typeof FACTURAS)[number]["valor"];
export type EstadoSolicitud = (typeof ESTADOS_SOLICITUD)[number]["valor"];
export type TipoSolicitud = (typeof TIPOS_SOLICITUD)[number]["valor"];

/** Busca la opción de una lista por su valor (o la primera, si no existe). */
export function opcion<T extends { valor: string }>(lista: readonly T[], valor: string | null | undefined): T {
  return lista.find((o) => o.valor === valor) ?? lista[0];
}

type OpcionSimple = { readonly valor: string; readonly texto: string };

/** Lista de categorías que corresponde a la entidad y al tipo de movimiento. */
export function categoriasDe(caja: Caja, tipo: TipoMovimiento): readonly OpcionSimple[] {
  if (caja === "oas") return tipo === "ingreso" ? CATEGORIAS_INGRESO_OAS : CATEGORIAS_OAS;
  if (caja === "patino") return tipo === "ingreso" ? CATEGORIAS_INGRESO_PATINO : CATEGORIAS_GASTO;
  return tipo === "ingreso" ? CATEGORIAS_INGRESO : CATEGORIAS_GASTO;
}

/** Categoría especial de los giros internos entre entidades. */
export const GIRO = "giro";
export const esGiro = (m: { categoria: string }) => m.categoria === GIRO;
/** Ingresos y gastos "de verdad" (sin contar los giros entre entidades). */
export const sinGiros = <T extends { categoria: string }>(lista: readonly T[]) => lista.filter((m) => !esGiro(m));

export const categoriaDe = (caja: Caja, tipo: TipoMovimiento, valor: string) =>
  valor === GIRO ? "Giro interno" : opcion(categoriasDe(caja, tipo), valor).texto;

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

/** Evento al que se vincula un registro de dinero (para saber a dónde fue). */
export type EventoFin = { id: string; titulo: string; fecha: string; area: { nombre: string } | null };
const EMBED_EVENTO = "evento:eventos(id, titulo, fecha, area:areas(nombre))";

/** "Lanzamiento de verano · 20 ene 2027" */
export function textoEvento(e: Pick<EventoFin, "titulo" | "fecha">): string {
  const f = new Intl.DateTimeFormat("es-BO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${e.fecha}T00:00:00Z`));
  return `${e.titulo} · ${f.replace(".", "")}`;
}

/** Impuestos por pagar (retenciones, IVA, IT…): se descuentan del saldo para ver lo disponible. */
export const impuestosPorPagar = (pendientes: { tipo: string; estado?: string; impuesto?: boolean; monto: number | string }[]) =>
  suma(pendientes.filter((p) => p.tipo === "pagar" && p.impuesto && (p.estado ?? "pendiente") === "pendiente"));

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
  giro_id: string | null;
  evento_id: string | null;
  registrado_por: string | null;
  creado_en: string;
  area: { id: string; nombre: string } | null;
  autor: PersonaResumen | null;
  evento: EventoFin | null;
};
export const SELECT_MOVIMIENTO =
  `*, area:areas(id, nombre), autor:perfiles!fin_movimientos_registrado_por_fkey(id, nombre, email), ${EMBED_EVENTO}`;

export type Solicitud = {
  id: string;
  caja: Caja;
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
  evento_id: string | null;
  creado_en: string;
  area: { id: string; nombre: string } | null;
  solicitante: PersonaResumen | null;
  revisor: PersonaResumen | null;
  evento: EventoFin | null;
};
export const SELECT_SOLICITUD =
  `*, area:areas(id, nombre), solicitante:perfiles!fin_solicitudes_solicitante_id_fkey(id, nombre, email), revisor:perfiles!fin_solicitudes_revisado_por_fkey(id, nombre, email), ${EMBED_EVENTO}`;

export type Pendiente = {
  id: string;
  caja: Caja;
  tipo: "cobrar" | "pagar";
  contraparte: string;
  concepto: string;
  monto: number;
  fecha_limite: string | null;
  area_id: string | null;
  estado: "pendiente" | "hecho";
  impuesto: boolean;
  evento_id: string | null;
  notas: string | null;
  creado_en: string;
  resuelto_en: string | null;
  area: { id: string; nombre: string } | null;
  evento: EventoFin | null;
};
export const SELECT_PENDIENTE = `*, area:areas(id, nombre), ${EMBED_EVENTO}`;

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

export type Presupuesto = { id: string; caja: Caja; area_id: string; anio: number; monto: number; notas: string | null };

/** Monto de referencia que FESA paga para las operaciones del OAS. */
export const MONTO_FESA = 8880.8;
