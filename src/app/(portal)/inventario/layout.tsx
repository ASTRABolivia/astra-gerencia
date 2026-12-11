import { SubnavInventario } from "@/components/inventario/subnav";
import { Titulo } from "@/components/ui";
import { controla, controlaAlgo } from "@/lib/inventario";
import { obtenerSesion } from "@/lib/sesion";

/** Inventario de ASTRA: catálogo, pedidos de los miembros y control (jefes y admin). */
export default async function InventarioLayout({ children }: { children: React.ReactNode }) {
  const { supabase, perfil } = await obtenerSesion();
  const control = controlaAlgo(perfil);
  // Pedidos que esperan a quien controla (RLS ya filtra por sus áreas).
  const { data } = control ? await supabase.from("inv_pedidos").select("area_id").in("estado", ["pendiente", "aprobado"]) : { data: [] };
  const count = (data ?? []).filter((p) => controla(perfil, p.area_id)).length;
  return (
    <>
      <Titulo subtitulo="Qué hay, dónde está y quién lo tiene">Inventario</Titulo>
      <SubnavInventario control={control} porAtender={count ?? 0} />
      {children}
    </>
  );
}
