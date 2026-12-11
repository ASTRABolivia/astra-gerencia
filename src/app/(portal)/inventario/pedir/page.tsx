import { FormPedido } from "@/components/inventario/form-pedido";
import { Tarjeta } from "@/components/ui";
import { esAdmin, hoy } from "@/lib/formato";
import { TIPOS_PEDIDO, num, obtenerListas, obtenerProductos, type TipoPedido } from "@/lib/inventario";
import { obtenerSesion } from "@/lib/sesion";

/** Pedir algo del inventario. */
export default async function PedirPage({ searchParams }: { searchParams: Promise<{ producto?: string; tipo?: string }> }) {
  const sp = await searchParams;
  const { supabase, perfil } = await obtenerSesion();
  const desde = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const [productos, { categorias }, { data: eventos }, { data: todasAreas }] = await Promise.all([
    obtenerProductos(supabase),
    obtenerListas(supabase),
    supabase.from("eventos").select("id, titulo, fecha, area:areas(nombre)").gte("fecha", desde).order("fecha").limit(100),
    esAdmin(perfil) ? supabase.from("areas").select("id, nombre").order("nombre") : Promise.resolve({ data: null }),
  ]);
  const areas = todasAreas ?? perfil.areas.map((a) => ({ id: a.area_id, nombre: a.area?.nombre ?? "—" }));
  const tipo = TIPOS_PEDIDO.some((t) => t.valor === sp.tipo) ? (sp.tipo as TipoPedido) : undefined;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <Tarjeta>
        <FormPedido
          productos={productos.map((p) => ({
            id: p.id,
            codigo: p.codigo,
            nombre: p.nombre,
            unidad: p.unidad,
            disponible: num(p.stock?.stock),
            categoria: p.categoria,
            area: p.area?.nombre ?? "General (admin)",
          }))}
          categorias={Object.fromEntries(categorias.map((c) => [c.codigo, c.nombre]))}
          eventos={((eventos ?? []) as unknown as { id: string; titulo: string; fecha: string; area: { nombre: string } | null }[]).map((e) => ({ id: e.id, titulo: e.titulo, fecha: e.fecha, area: e.area?.nombre ?? "" }))}
          areas={areas}
          productoInicial={productos.some((p) => p.id === sp.producto) ? sp.producto : undefined}
          tipoInicial={tipo}
          hoy={hoy()}
        />
      </Tarjeta>
      <aside className="space-y-3 text-sm text-gris">
        <div className="rounded-2xl bg-white p-5 ring-1 ring-linea">
          <p className="titulo-astra mb-3 text-sm tracking-wide">¿Cómo funciona?</p>
          <ol className="list-decimal space-y-2 pl-4">
            <li>Haces el pedido.</li>
            <li>Lo revisa el <b className="text-noche">jefe del área</b> del producto (lo General, el admin). Te llega un correo.</li>
            <li>Cuando te lo entregan, el stock se descuenta solo.</li>
            <li>Si es un préstamo, al devolverlo vuelve al stock.</li>
          </ol>
        </div>
        <p className="px-2 text-xs">Tus pedidos y su estado están en <b className="text-noche">Mis pedidos</b>.</p>
      </aside>
    </div>
  );
}
