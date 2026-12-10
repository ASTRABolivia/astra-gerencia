import Link from "next/link";
import { redirect } from "next/navigation";
import { Boton, Formulario } from "@/components/formulario";
import { CamposGrabacion } from "@/components/marketing/campos-grabacion";
import { FilasReels } from "@/components/marketing/filas-reels";
import { SeccionMkt } from "@/components/marketing/ui";
import { Tarjeta } from "@/components/ui";
import { crearGrabacion } from "@/lib/acciones/marketing";
import { hoy } from "@/lib/formato";
import { equipoMarketing, obtenerMarketing } from "@/lib/marketing";
import { REELS_POR_SESION } from "@/lib/marketing-opciones";

/** Marketing · Nueva sesión de grabación (solo el jefe). */
export default async function NuevaGrabacionPage() {
  const { supabase, jefe, marketing } = await obtenerMarketing();
  if (!jefe) redirect("/marketing/grabaciones");
  const [equipo, { data: ultima }] = await Promise.all([
    equipoMarketing(supabase, marketing.id),
    supabase.from("mkt_grabaciones").select("fecha").order("fecha", { ascending: false }).limit(1).maybeSingle(),
  ]);
  // Una sesión cada 2 semanas: se sugiere 14 días después de la última.
  const base = ultima?.fecha && ultima.fecha >= hoy() ? new Date(`${ultima.fecha}T00:00:00Z`) : null;
  const sugerida = base ? new Date(base.getTime() + 14 * 864e5).toISOString().slice(0, 10) : hoy();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/marketing/grabaciones" className="text-sm font-semibold text-violet-700 hover:underline">← Grabaciones</Link>
      <Tarjeta className="mt-3">
        <SeccionMkt>Nueva sesión de grabación</SeccionMkt>
        <Formulario accion={crearGrabacion} className="space-y-6">
          <CamposGrabacion equipo={equipo} fechaSugerida={sugerida} />
          <FilasReels inicial={REELS_POR_SESION} />
          <p className="text-xs text-gris">Al crearla, le llega un correo al productor audiovisual y a gestión de redes con la lista de reels.</p>
          <Boton>Crear sesión</Boton>
        </Formulario>
      </Tarjeta>
    </div>
  );
}
