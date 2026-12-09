import Link from "next/link";
import { redirect } from "next/navigation";
import { CamposProyecto, personasDeArl } from "@/components/arl/campos-proyecto";
import { SeccionArl } from "@/components/arl/ui";
import { Boton, Formulario } from "@/components/formulario";
import { Tarjeta } from "@/components/ui";
import { crearProyecto } from "@/lib/acciones/arl";
import { obtenerArl } from "@/lib/arl";

export default async function NuevoProyectoPage() {
  const { supabase, arl, jefe } = await obtenerArl();
  if (!jefe) redirect("/arl");
  const personas = await personasDeArl(supabase, arl.id);

  return (
    <Tarjeta className="max-w-3xl">
      <SeccionArl>Nuevo proyecto</SeccionArl>
      <Formulario accion={crearProyecto}>
        <CamposProyecto personas={personas} />
        <div className="mt-6 flex gap-3">
          <Boton className="!bg-arl hover:!bg-arl-oscuro">Crear proyecto</Boton>
          <Link href="/arl" className="rounded-full px-5 py-2.5 text-sm text-gris hover:bg-fondo">
            Cancelar
          </Link>
        </div>
      </Formulario>
    </Tarjeta>
  );
}
