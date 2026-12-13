import Link from "next/link";
import { redirect } from "next/navigation";
import { ContenidoArea } from "@/components/area-general";
import { obtenerAcademy } from "@/lib/academy";

/** Academy → Tareas y talleres (dentro de la vista Academy, con su misma cabecera). */
export default async function TareasAcademy({ searchParams }: { searchParams: Promise<{ iniciativa?: string; terminadas?: string }> }) {
  const { iniciativa, terminadas } = await searchParams;
  const { supabase, perfil, academy, delArea, jefe } = await obtenerAcademy();
  if (!delArea) redirect("/academy");
  return (
    <>
      {jefe && (
        <div className="mb-5 flex justify-end">
          <Link href={`/tareas/nueva?area=${academy.id}`} className="inline-flex min-h-11 items-center rounded-full bg-[#0c1225] px-5 text-sm font-semibold text-white hover:bg-[#1b2440]">
            + Nueva tarea
          </Link>
        </div>
      )}
      <ContenidoArea supabase={supabase} perfil={perfil} area={academy} base="/academy/tareas" filtro={iniciativa} terminadas={terminadas} />
    </>
  );
}
