import { EventosArea } from "@/components/eventos";
import { obtenerArl } from "@/lib/arl";

/** ARL · Eventos: lanzamientos, pruebas abiertas, ferias… (Marketing los ve para sus campañas). */
export default async function ArlEventosPage() {
  const { supabase, arl, jefe, perfil } = await obtenerArl();
  return <EventosArea supabase={supabase} areaId={arl.id} perfil={perfil} jefe={jefe} />;
}
