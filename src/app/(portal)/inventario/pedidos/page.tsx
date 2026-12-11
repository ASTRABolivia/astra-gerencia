import Link from "next/link";
import { BotonConfirmar } from "@/components/formulario";
import { TarjetaPedido } from "@/components/inventario/tarjeta-pedido";
import { Seccion } from "@/components/ui";
import { cancelarPedido } from "@/lib/acciones/inventario";
import { SELECT_PEDIDO, nombrePedido, type Pedido } from "@/lib/inventario";
import { obtenerSesion } from "@/lib/sesion";

/** Mis pedidos de inventario. */
export default async function MisPedidosPage() {
  const { supabase, perfil } = await obtenerSesion();
  const { data } = await supabase.from("inv_pedidos").select(SELECT_PEDIDO).eq("solicitante_id", perfil.id).order("creado_en", { ascending: false }).limit(100);
  const pedidos = (data ?? []) as unknown as Pedido[];
  const abiertos = pedidos.filter((p) => p.estado === "pendiente" || p.estado === "aprobado");
  const cerrados = pedidos.filter((p) => p.estado === "atendido" || p.estado === "rechazado");

  if (!pedidos.length) {
    return (
      <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-gris">
        Aún no hiciste pedidos. <Link href="/inventario/pedir" className="font-semibold text-rojo hover:underline">Pedir algo</Link>
      </p>
    );
  }
  return (
    <>
      <section className="mb-10">
        <Seccion className="mb-4">En curso</Seccion>
        {abiertos.length === 0 && <p className="text-sm text-gris">No tienes pedidos en curso.</p>}
        <ul className="grid gap-4 xl:grid-cols-2">
          {abiertos.map((p) => (
            <TarjetaPedido key={p.id} p={p} mostrarSolicitante={false}>
              {p.estado === "pendiente" && (
                <div className="mt-3">
                  <BotonConfirmar accion={cancelarPedido.bind(null, p.id)} pregunta={`¿Cancelar el pedido de "${nombrePedido(p)}"?`} variante="secundario">
                    Cancelar pedido
                  </BotonConfirmar>
                </div>
              )}
            </TarjetaPedido>
          ))}
        </ul>
      </section>
      <section>
        <Seccion className="mb-4">Historial</Seccion>
        {cerrados.length === 0 && <p className="text-sm text-gris">Aún no hay pedidos cerrados.</p>}
        <ul className="grid gap-4 xl:grid-cols-2">
          {cerrados.map((p) => <TarjetaPedido key={p.id} p={p} mostrarSolicitante={false} />)}
        </ul>
      </section>
    </>
  );
}
