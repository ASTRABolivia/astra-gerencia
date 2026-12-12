import Link from "next/link";
import { CamposCurso } from "@/components/academy/campos-curso";
import { Boton, Formulario } from "@/components/formulario";
import { Tarjeta } from "@/components/ui";
import { obtenerAcademy } from "@/lib/academy";
import { crearCurso } from "@/lib/acciones/academy";

export default async function NuevoCurso() {
  const { supabase, academy } = await obtenerAcademy();
  const { data: iniciativas } = await supabase
    .from("iniciativas")
    .select("id, nombre")
    .eq("area_id", academy.id)
    .eq("tipo", "curso")
    .eq("estado", "activa")
    .order("nombre");
  return (
    <div className="max-w-3xl">
      <Link href="/academy" className="text-sm font-semibold text-rojo hover:underline">
        ← Cursos en línea
      </Link>
      <h2 className="titulo-astra mt-3 mb-6 text-2xl">Nuevo curso</h2>
      <Tarjeta>
        <Formulario accion={crearCurso} className="flex flex-col gap-5">
          <CamposCurso iniciativas={iniciativas ?? []} />
          <p className="text-xs text-gris">El curso empieza como borrador: nadie lo ve hasta que el jefe de Academy lo publique. Después podrás armar su temario.</p>
          <Boton className="self-start">Crear curso</Boton>
        </Formulario>
      </Tarjeta>
    </div>
  );
}
