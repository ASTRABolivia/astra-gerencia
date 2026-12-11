/*
 * Inventario: opciones y tipos que también usa el navegador.
 * El stock no se escribe a mano: es la suma de los movimientos (como en la hoja de cálculo).
 */

export const TIPOS_BIEN = [
  { valor: "consumible", texto: "Consumible", detalle: "Se gasta al usarlo (papel, pegamento, tornillos)" },
  { valor: "reutilizable", texto: "Reutilizable", detalle: "Se usa y vuelve (tijeras, herramientas, kits)" },
  { valor: "activo", texto: "Activo fijo", detalle: "Bien de valor (telescopios, impresoras, muebles)" },
] as const;

export const UNIDADES = ["unidad", "paquete", "caja", "rollo", "par", "juego", "kit", "hoja", "pliego", "ml", "l", "g", "kg", "cm", "m", "m²", "galón"] as const;

export const TIPOS_PEDIDO = [
  { valor: "retiro", texto: "Retirar", detalle: "Lo voy a usar y no vuelve (materiales para un taller, un evento…)", verbo: "retirar" },
  { valor: "prestamo", texto: "Pedir prestado", detalle: "Lo uso y lo devuelvo (herramientas, telescopios, kits…)", verbo: "pedir prestado" },
  { valor: "compra", texto: "Pedir que se compre", detalle: "No hay o no alcanza: se pide a Finanzas", verbo: "comprar" },
  { valor: "alta", texto: "Avisar que añadí algo", detalle: "Traje, me donaron o fabricamos algo para el inventario", verbo: "añadir" },
] as const;
export type TipoPedido = (typeof TIPOS_PEDIDO)[number]["valor"];

export const ESTADOS_PEDIDO = [
  { valor: "pendiente", texto: "Por revisar", clase: "bg-[#fbf0d9] text-[#7a5410]" },
  { valor: "aprobado", texto: "Aprobado", clase: "bg-[#e3e6f3] text-noche" },
  { valor: "rechazado", texto: "Rechazado", clase: "bg-[#f7e3e1] text-rojo" },
  { valor: "atendido", texto: "Listo", clase: "bg-emerald-100 text-emerald-800" },
] as const;

/** Qué significa "atendido" según el tipo de pedido. */
export const TEXTO_ATENDIDO: Record<TipoPedido, string> = {
  retiro: "Entregado",
  prestamo: "Prestado",
  compra: "Comprado y recibido",
  alta: "Añadido al inventario",
};

export const ORIGENES = [
  { valor: "donacion", texto: "Donación" },
  { valor: "fabricacion", texto: "Lo fabricamos" },
  { valor: "compra_propia", texto: "Lo compré yo" },
  { valor: "encontrado", texto: "Estaba en ASTRA sin registrar" },
  { valor: "otro", texto: "Otro" },
] as const;

export const TIPOS_MOVIMIENTO = [
  { valor: "inicial", texto: "Inventario inicial", signo: 1 },
  { valor: "compra", texto: "Compra", signo: 1 },
  { valor: "donacion", texto: "Donación", signo: 1 },
  { valor: "fabricacion", texto: "Fabricación", signo: 1 },
  { valor: "devolucion", texto: "Devolución", signo: 1 },
  { valor: "ajuste", texto: "Ajuste (conteo)", signo: 0 },
  { valor: "entrega", texto: "Entrega (consumo)", signo: -1 },
  { valor: "prestamo", texto: "Préstamo", signo: -1 },
  { valor: "perdida", texto: "Pérdida o robo", signo: -1 },
  { valor: "baja", texto: "Baja (daño o vencimiento)", signo: -1 },
] as const;
export type TipoMovimiento = (typeof TIPOS_MOVIMIENTO)[number]["valor"];

/** Movimientos que se pueden registrar a mano desde "Control" (los préstamos y devoluciones van por su flujo). */
export const MOVIMIENTOS_MANUALES = TIPOS_MOVIMIENTO.filter((t) => !["prestamo", "devolucion", "inicial"].includes(t.valor));

export type Opcion = { valor: string; texto: string };
export const opcionInv = <T extends Opcion>(lista: readonly T[], v: string | null | undefined): T => lista.find((o) => o.valor === v) ?? lista[lista.length - 1];

export type Categoria = { codigo: string; nombre: string; orden: number };
export type Subcategoria = { categoria: string; codigo: string; nombre: string };
export type Ubicacion = { id: string; codigo: string; ambiente: string | null; descripcion: string | null; activa: boolean };

export type Producto = {
  id: string;
  codigo: string;
  nombre: string;
  especificacion: string | null;
  categoria: string;
  subcategoria: string;
  tipo_bien: "consumible" | "reutilizable" | "activo";
  unidad: string;
  stock_minimo: number;
  ubicacion_id: string | null;
  area_id: string | null;
  costo_ref: number | null;
  activo: boolean;
  notas: string | null;
  creado_en: string;
  area: { id: string; nombre: string } | null;
  ubicacion: { id: string; codigo: string; descripcion: string | null } | null;
  stock: { stock: number; prestado: number; ultimo_movimiento: string | null } | null;
};
/** El stock se lee aparte (vista inv_stock) y se junta con `conStock`. */
export const SELECT_PRODUCTO = "*, area:areas(id, nombre), ubicacion:inv_ubicaciones(id, codigo, descripcion)";

type PersonaCorta = { id: string; nombre: string; email: string } | null;

export type Pedido = {
  id: string;
  numero: number;
  tipo: TipoPedido;
  producto_id: string | null;
  nombre_nuevo: string | null;
  cantidad: number;
  unidad: string | null;
  area_id: string | null;
  solicitante_id: string;
  motivo: string | null;
  evento_id: string | null;
  fecha_necesaria: string | null;
  fecha_devolucion: string | null;
  costo_estimado: number | null;
  origen: string | null;
  estado: "pendiente" | "aprobado" | "rechazado" | "atendido";
  comentario: string | null;
  revisado_en: string | null;
  atendido_en: string | null;
  fin_solicitud_id: string | null;
  creado_en: string;
  producto: { id: string; codigo: string; nombre: string; unidad: string } | null;
  area: { id: string; nombre: string } | null;
  evento: { id: string; titulo: string; fecha: string } | null;
  solicitante: PersonaCorta;
  revisor: PersonaCorta;
  solicitud: { id: string; estado: string; caja: string } | null;
};
export const SELECT_PEDIDO =
  "*, producto:inv_productos(id, codigo, nombre, unidad), area:areas(id, nombre), evento:eventos(id, titulo, fecha), solicitante:perfiles!inv_pedidos_solicitante_id_fkey(id, nombre, email), revisor:perfiles!inv_pedidos_revisado_por_fkey(id, nombre, email), solicitud:fin_solicitudes(id, estado, caja)";

export type Movimiento = {
  id: string;
  producto_id: string;
  fecha: string;
  tipo: TipoMovimiento;
  cantidad: number;
  persona_id: string | null;
  pedido_id: string | null;
  prestamo_id: string | null;
  fecha_devolucion: string | null;
  devuelto: number;
  no_devuelto: number;
  notas: string | null;
  creado_en: string;
  ubicacion: { codigo: string } | null;
  persona: PersonaCorta;
  autor: PersonaCorta;
  evento: { id: string; titulo: string; fecha: string } | null;
};
export const SELECT_MOVIMIENTO_INV =
  "*, ubicacion:inv_ubicaciones(codigo), persona:perfiles!inv_movimientos_persona_id_fkey(id, nombre, email), autor:perfiles!inv_movimientos_registrado_por_fkey(id, nombre, email), evento:eventos(id, titulo, fecha)";

/** Préstamo con su producto (para la lista de "afuera"). */
export type Prestamo = Movimiento & { producto: { id: string; codigo: string; nombre: string; unidad: string; area_id: string | null } | null };

export const num = (n: number | string | null | undefined) => Number(n ?? 0);
/** 12 → "12"; 2,5 → "2,5" */
export const cant = (n: number | string | null | undefined) =>
  num(n).toLocaleString("es-BO", { maximumFractionDigits: 2 });
export const pendienteDe = (p: Pick<Movimiento, "cantidad" | "devuelto" | "no_devuelto">) => -num(p.cantidad) - num(p.devuelto) - num(p.no_devuelto);

/** Estado del stock de un producto. */
export function estadoStock(p: Pick<Producto, "stock_minimo" | "stock">): { texto: string; clase: string; nivel: 0 | 1 | 2 } {
  const s = num(p.stock?.stock);
  if (s <= 0) return { texto: "Agotado", clase: "bg-[#f7e3e1] text-rojo", nivel: 2 };
  if (num(p.stock_minimo) > 0 && s <= num(p.stock_minimo)) return { texto: "Por reponer", clase: "bg-[#fbf0d9] text-[#7a5410]", nivel: 1 };
  return { texto: "Hay", clase: "bg-emerald-100 text-emerald-800", nivel: 0 };
}

export const nombrePedido = (p: Pick<Pedido, "producto" | "nombre_nuevo">) => p.producto?.nombre ?? p.nombre_nuevo ?? "—";
