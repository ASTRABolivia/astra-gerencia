import Link from "next/link";
import { redirect } from "next/navigation";
import { EventosArea } from "@/components/eventos";
import { obtenerAcademy } from "@/lib/academy";

/**
 * Academy → Eventos (talleres abiertos, entregas de certificados…). Marketing los ve para su contenido.
 * Un evento de tipo taller o curso es también un taller/curso del área: aquí se enlaza con sus grupos y sus tareas.
 */
export default async function EventosAcademy() {
  const { supabase, perfil, academy, delArea, jefe } = await obtenerAcademy();
  if (!delArea) redirect("/academy");
  const [{ data: iniciativas }, { data: grupos }] = await Promise.all([
    supabase.from("iniciativas").select("id, tipo, evento_id").eq("area_id", academy.id).not("evento_id", "is", null),
    supabase.from("ac_grupos").select("iniciativa_id").eq("tipo", "taller").not("iniciativa_id", "is", null),
  ]);
  const porEvento = new Map(((iniciativas ?? []) as { id: string; tipo: string; evento_id: string }[]).map((i) => [i.evento_id, i]));
  const gruposDe = (id: string) => ((grupos ?? []) as { iniciativa_id: string }[]).filter((g) => g.iniciativa_id === id).length;
  return (
    <EventosArea
      supabase={supabase}
      areaId={academy.id}
      perfil={perfil}
      jefe={jefe}
      extraDe={(e) => {
        const ini = porEvento.get(e.id);
        if (!ini) return null;
        const n = gruposDe(ini.id);
        return (
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
            {ini.tipo === "taller" && (
              <Link href={`/academy/talleres?taller=${ini.id}#t-${ini.id}`} className="text-[#9a5a12] hover:underline">
                Taller · {n ? `${n} ${n === 1 ? "grupo" : "grupos"}` : "sin grupos todavía"} →
              </Link>
            )}
            <Link href={`/academy/tareas?iniciativa=${ini.id}`} className="text-rojo hover:underline">
              Sus tareas →
            </Link>
          </p>
        );
      }}
    />
  );
}
