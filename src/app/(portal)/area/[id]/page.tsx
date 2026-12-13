import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ContenidoArea } from "@/components/area-general";
import { PestanasArea } from "@/components/pestanas-area";
import { Titulo, botonPrincipal } from "@/components/ui";
import { esJefeDe, estaEnArea } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import type { Area } from "@/lib/tipos";

/** Vista general de un área (mientras no tenga herramientas propias, como ARL). */
export default async function AreaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ iniciativa?: string; terminadas?: string }>;
}) {
  const { id } = await params;
  const { iniciativa: filtro, terminadas } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, perfil } = await obtenerSesion();

  const { data: areaData } = await supabase.from("areas").select("*").eq("id", id).maybeSingle();
  const area = areaData as Area | null;
  if (!area) notFound();
  if (area.clave === "arl") redirect("/arl");
  if (area.clave === "finanzas") redirect("/finanzas");
  if (area.clave === "marketing") redirect("/marketing");
  if (area.clave === "academy") redirect(`/academy/tareas${filtro ? `?iniciativa=${filtro}` : terminadas ? "?terminadas=1" : ""}`);
  if (!estaEnArea(perfil, area.id)) redirect("/");

  const jefe = esJefeDe(perfil, area.id);
  return (
    <>
      <Titulo
        subtitulo={area.descripcion ?? (jefe ? "Tareas del área" : "Tus tareas en esta área")}
        accion={
          jefe && (
            <Link href={`/tareas/nueva?area=${area.id}`} className={botonPrincipal}>
              + Nueva tarea
            </Link>
          )
        }
      >
        {area.nombre}
      </Titulo>
      <PestanasArea areaId={area.id} activa="resumen" />
      <ContenidoArea supabase={supabase} perfil={perfil} area={area} base={`/area/${area.id}`} filtro={filtro} terminadas={terminadas} />
    </>
  );
}
