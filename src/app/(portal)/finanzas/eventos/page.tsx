import { EventosArea } from "@/components/eventos";
import { obtenerFinanzas } from "@/lib/finanzas";

/** Finanzas · Eventos del área (Marketing los ve para sus campañas). */
export default async function FinanzasEventosPage() {
  const { supabase, finanzas, jefe, perfil } = await obtenerFinanzas();
  return <EventosArea supabase={supabase} areaId={finanzas.id} perfil={perfil} jefe={jefe} />;
}
