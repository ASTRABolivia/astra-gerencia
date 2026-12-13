import { redirect } from "next/navigation";
import { EventosArea } from "@/components/eventos";
import { obtenerAcademy } from "@/lib/academy";

/** Academy → Eventos (talleres abiertos, entregas de certificados…). Marketing los ve para su contenido. */
export default async function EventosAcademy() {
  const { supabase, perfil, academy, delArea, jefe } = await obtenerAcademy();
  if (!delArea) redirect("/academy");
  return <EventosArea supabase={supabase} areaId={academy.id} perfil={perfil} jefe={jefe} />;
}
