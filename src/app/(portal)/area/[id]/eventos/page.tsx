import { notFound, redirect } from "next/navigation";
import { EventosArea } from "@/components/eventos";
import { PestanasArea } from "@/components/pestanas-area";
import { Titulo } from "@/components/ui";
import { esJefeDe, estaEnArea } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import type { Area } from "@/lib/tipos";

/** Eventos de un área (Academy, etc.): los carga el área y Marketing los ve para sus campañas. */
export default async function EventosAreaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, perfil } = await obtenerSesion();
  const { data } = await supabase.from("areas").select("*").eq("id", id).maybeSingle();
  const area = data as Area | null;
  if (!area) notFound();
  if (area.clave === "arl") redirect("/arl/eventos");
  if (area.clave === "finanzas") redirect("/finanzas/eventos");
  if (area.clave === "marketing") redirect("/marketing/eventos");
  if (area.clave === "academy") redirect("/academy/eventos");
  if (!estaEnArea(perfil, area.id)) redirect("/");
  return (
    <>
      <Titulo subtitulo="Talleres, cursos, entregas de certificados… Marketing los ve para preparar su contenido.">{area.nombre}</Titulo>
      <PestanasArea areaId={area.id} activa="eventos" />
      <EventosArea supabase={supabase} areaId={area.id} perfil={perfil} jefe={esJefeDe(perfil, area.id)} />
    </>
  );
}
