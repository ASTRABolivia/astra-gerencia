import Link from "next/link";
import { redirect } from "next/navigation";
import { Boton, Formulario } from "@/components/formulario";
import { CamposPieza } from "@/components/marketing/campos-pieza";
import { SeccionMkt } from "@/components/marketing/ui";
import { Tarjeta } from "@/components/ui";
import { crearPieza } from "@/lib/acciones/marketing";
import { hoy } from "@/lib/formato";
import { cuentasColaborativas, equipoMarketing, obtenerMarketing } from "@/lib/marketing";
import { SELECT_EVENTO, type Evento } from "@/lib/marketing-opciones";

/** Marketing · Nueva publicación (solo el jefe). */
export default async function NuevaPiezaPage({
  searchParams,
}: {
  searchParams: Promise<{ fecha?: string; evento?: string; campana?: string }>;
}) {
  const q = await searchParams;
  const { supabase, jefe, marketing } = await obtenerMarketing();
  if (!jefe) redirect("/marketing/produccion");
  const [equipo, { data: campanas }, { data: eventos }, cuentas] = await Promise.all([
    equipoMarketing(supabase, marketing.id),
    supabase.from("iniciativas").select("id, nombre").eq("area_id", marketing.id).eq("estado", "activa").order("nombre"),
    supabase.from("eventos").select(SELECT_EVENTO).gte("fecha", hoy().slice(0, 8) + "01").order("fecha"),
    cuentasColaborativas(supabase),
  ]);
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/marketing" className="text-sm font-semibold text-violet-700 hover:underline">← Calendario</Link>
      <Tarjeta className="mt-3">
        <SeccionMkt>Nueva publicación</SeccionMkt>
        <Formulario accion={crearPieza} className="space-y-5">
          <CamposPieza equipo={equipo} campanas={campanas ?? []} eventos={(eventos ?? []) as unknown as Evento[]} cuentas={cuentas} inicial={q} />
          <p className="text-xs text-gris">
            Si eliges responsable, le llega un correo, la publicación pasa a “En producción” y aparece en sus tareas.
            Después de crearla podrás subir archivos de referencia (documentos, imágenes o videos).
          </p>
          <Boton>Crear publicación</Boton>
        </Formulario>
      </Tarjeta>
    </div>
  );
}
