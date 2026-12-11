import "server-only";
import { esAdmin, esJefeDe } from "./formato";
import { SELECT_PRODUCTO, type Categoria, type Producto, type Subcategoria, type Ubicacion } from "./inventario-opciones";
import type { obtenerSesion } from "./sesion";
import type { Perfil } from "./tipos";

export * from "./inventario-opciones";

type Cliente = Awaited<ReturnType<typeof obtenerSesion>>["supabase"];

/** ¿Controla el inventario de esa área? (null = General → solo el admin) */
export const controla = (perfil: Perfil, areaId: string | null | undefined) => esJefeDe(perfil, areaId ?? null);

/** ¿Controla algo del inventario? (jefes de alguna área y admin) */
export const controlaAlgo = (perfil: Perfil) => esAdmin(perfil) || perfil.areas.some((a) => a.rol_area === "jefe");

/** Áreas cuyo inventario controla (para listas). El admin: todas + General. */
export function areasControladas(perfil: Perfil, todas: { id: string; nombre: string }[]) {
  if (esAdmin(perfil)) return todas;
  return todas.filter((a) => esJefeDe(perfil, a.id));
}

/** Junta cada producto con su stock (de la vista inv_stock). */
export async function conStock(supabase: Cliente, productos: Omit<Producto, "stock">[]): Promise<Producto[]> {
  if (!productos.length) return [];
  const ids = productos.map((p) => p.id);
  const { data } = await (ids.length > 150 ? supabase.from("inv_stock").select("*") : supabase.from("inv_stock").select("*").in("producto_id", ids));
  const mapa = new Map((data ?? []).map((s) => [s.producto_id as string, s]));
  return productos.map((p) => {
    const s = mapa.get(p.id);
    return { ...p, stock: { stock: Number(s?.stock ?? 0), prestado: Number(s?.prestado ?? 0), ultimo_movimiento: (s?.ultimo_movimiento as string) ?? null } };
  });
}

/** Catálogo completo con stock. */
export async function obtenerProductos(supabase: Cliente, soloActivos = true): Promise<Producto[]> {
  let q = supabase.from("inv_productos").select(SELECT_PRODUCTO).order("codigo");
  if (soloActivos) q = q.eq("activo", true);
  const { data } = await q;
  return conStock(supabase, (data ?? []) as unknown as Omit<Producto, "stock">[]);
}

/** Categorías, subcategorías y ubicaciones (para formularios y filtros). */
export async function obtenerListas(supabase: Cliente) {
  const [{ data: c }, { data: s }, { data: u }, { data: a }] = await Promise.all([
    supabase.from("inv_categorias").select("*").order("orden"),
    supabase.from("inv_subcategorias").select("*").order("nombre"),
    supabase.from("inv_ubicaciones").select("*").eq("activa", true).order("codigo"),
    supabase.from("inv_ambientes").select("*").order("nombre"),
  ]);
  return {
    categorias: (c ?? []) as Categoria[],
    subcategorias: (s ?? []) as Subcategoria[],
    ubicaciones: (u ?? []) as Ubicacion[],
    ambientes: (a ?? []) as { letra: string; nombre: string; tipo: string | null }[],
  };
}
