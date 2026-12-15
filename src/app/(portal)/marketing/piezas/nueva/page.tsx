import Link from "next/link";
import { redirect } from "next/navigation";
import { CamposPieza } from "@/components/marketing/campos-pieza";
import { FormularioNuevaPieza } from "@/components/marketing/formulario-nueva-pieza";
import { SeccionMkt } from "@/components/marketing/ui";
import { Tarjeta } from "@/components/ui";
import { hoy } from "@/lib/formato";
import { googleConfigurado, leerConexion } from "@/lib/google";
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
  const [equipo, { data: campanas }, { data: eventos }, cuentas, conexion] = await Promise.all([
    equipoMarketing(supabase, marketing.id),
    supabase.from("iniciativas").select("id, nombre").eq("area_id", marketing.id).eq("estado", "activa").order("nombre"),
    supabase.from("eventos").select(SELECT_EVENTO).gte("fecha", hoy().slice(0, 8) + "01").order("fecha"),
    cuentasColaborativas(supabase),
    googleConfigurado() ? leerConexion() : Promise.resolve(null),
  ]);
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/marketing" className="text-sm font-semibold text-violet-700 hover:underline">← Calendario</Link>
      <Tarjeta className="mt-3">
        <SeccionMkt>Nueva publicación</SeccionMkt>
        <FormularioNuevaPieza drive={!!conexion}>
          <CamposPieza equipo={equipo} campanas={campanas ?? []} eventos={(eventos ?? []) as unknown as Evento[]} cuentas={cuentas} inicial={q} />
        </FormularioNuevaPieza>
      </Tarjeta>
    </div>
  );
}
