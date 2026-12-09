import { SubnavEntidad } from "@/components/finanzas/subnav";
import { entidad, entidadDeRuta, obtenerFinanzas } from "@/lib/finanzas";

/** Una entidad (ASTRA, OAS o Patiño) con sus herramientas. */
export default async function EntidadLayout({ children, params }: { children: React.ReactNode; params: Promise<{ entidad: string }> }) {
  const caja = entidadDeRuta((await params).entidad);
  const e = entidad(caja);
  const { supabase } = await obtenerFinanzas();
  const { count } = await supabase.from("fin_solicitudes").select("id", { count: "exact", head: true }).eq("estado", "pendiente").eq("caja", caja);
  return (
    <>
      <div className="mb-6 rounded-2xl bg-white px-4 py-3 ring-1 ring-linea sm:px-5">
        <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-1">
          <h2 className="titulo-astra flex items-center gap-2 text-lg">
            <span aria-hidden className={`size-2.5 rounded-full ${e.punto}`} />
            {e.texto}
          </h2>
          <p className="text-xs text-gris">{e.detalle}</p>
        </div>
        <SubnavEntidad caja={caja} porRevisar={count ?? 0} />
      </div>
      {children}
    </>
  );
}
