import { NavEntidades } from "@/components/finanzas/subnav";
import { obtenerFinanzas } from "@/lib/finanzas";

/** Pestaña Finanzas: azul noche con acentos dorados. Vista general y una vista por entidad. */
export default async function FinanzasLayout({ children }: { children: React.ReactNode }) {
  const { supabase, jefe } = await obtenerFinanzas();
  const { data } = await supabase.from("fin_solicitudes").select("caja").eq("estado", "pendiente");
  const porRevisar = (data ?? []).reduce<Record<string, number>>((t, s) => ({ ...t, [s.caja]: (t[s.caja] ?? 0) + 1 }), {});
  return (
    <>
      <header className="relative mb-4 overflow-hidden rounded-3xl bg-noche px-6 py-7 sm:px-8">
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-28 size-72 rounded-full border-[10px] border-dorado/80 sm:-right-16" />
        <div className="relative flex flex-wrap items-center gap-5 pr-16 sm:pr-40">
          <span aria-hidden className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-dorado text-2xl font-extrabold text-noche sm:size-20 sm:text-3xl">
            Bs
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-dorado">ASTRA Bolivia</p>
            <h1 className="titulo-astra mt-1 text-3xl !text-white sm:text-4xl">Finanzas</h1>
            <p className="mt-1.5 text-sm text-slate-300">
              ASTRA, OAS y Patiño, cada una con sus cuentas.
              {!jefe && <span className="text-slate-400"> · Vista de miembro</span>}
            </p>
          </div>
        </div>
      </header>
      <div className="mb-8">
        <NavEntidades porRevisar={porRevisar} />
      </div>
      {children}
    </>
  );
}
