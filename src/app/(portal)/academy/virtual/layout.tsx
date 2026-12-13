import { SubnavNexus } from "@/components/nexus/subnav";
import { obtenerNexus } from "@/lib/nexus";
import { URL_NEXUS } from "@/lib/nexus-opciones";

/** Academy → Cursos virtuales: los cursos de la plataforma astrabolivia.org/academy (los gestiona el área Academy). */
export default async function VirtualLayout({ children }: { children: React.ReactNode }) {
  const { supabase, jefe } = await obtenerNexus();
  const { count } = jefe
    ? await supabase.from("nx_cursos").select("id", { count: "exact", head: true }).eq("estado", "revision")
    : { count: 0 };
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <SubnavNexus enRevision={count ?? 0} />
        <a href={URL_NEXUS} target="_blank" rel="noreferrer" className="text-sm font-semibold text-rojo hover:underline">
          Abrir la plataforma ASTRA Academy ↗
        </a>
      </div>
      {children}
    </>
  );
}
