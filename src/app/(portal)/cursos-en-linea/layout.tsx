import { CabeceraAcademy } from "@/components/academy/cabecera";
import { SubnavNexus } from "@/components/nexus/subnav";
import { obtenerNexus } from "@/lib/nexus";
import { URL_NEXUS } from "@/lib/nexus-opciones";

/** Pestaña "Academy · cursos en línea" (la plataforma de astrabolivia.org/academy): la gestiona el área Academy. */
export default async function NexusLayout({ children }: { children: React.ReactNode }) {
  const { supabase, jefe } = await obtenerNexus();
  const { count } = jefe
    ? await supabase.from("nx_cursos").select("id", { count: "exact", head: true }).eq("estado", "revision")
    : { count: 0 };
  return (
    <>
      <CabeceraAcademy
        antetitulo="ASTRA Academy · Plataforma"
        titulo="Cursos en línea"
        descripcion={
          <>
            Los cursos de astrabolivia.org/academy.{" "}
            <a href={URL_NEXUS} target="_blank" rel="noreferrer" className="font-semibold text-[#44ae97] hover:underline">
              Abrir ASTRA Academy ↗
            </a>
          </>
        }
      >
        <SubnavNexus enRevision={count ?? 0} />
      </CabeceraAcademy>
      {children}
    </>
  );
}
