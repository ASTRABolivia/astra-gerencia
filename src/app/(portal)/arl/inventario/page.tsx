import { redirect } from "next/navigation";
import { obtenerArl } from "@/lib/arl";

/** El inventario de ARL pasó al inventario general de ASTRA: se muestra filtrado por ARL. */
export default async function ArlInventarioPage() {
  const { arl } = await obtenerArl();
  redirect(`/inventario?area=${arl.id}`);
}
