import { SubnavMkt } from "@/components/marketing/subnav";
import { obtenerMarketing } from "@/lib/marketing";
import { ROLES_MKT, op } from "@/lib/marketing-opciones";

/** Pestaña Marketing y Comunicación: azul noche con acento morado. */
export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const { supabase, jefe, roles, veGrabaciones } = await obtenerMarketing();
  const [{ count: piezas }, { count: guiones }] = jefe
    ? await Promise.all([
        supabase.from("mkt_piezas").select("id", { count: "exact", head: true }).eq("estado", "revision"),
        supabase.from("mkt_grabacion_videos").select("id", { count: "exact", head: true }).eq("estado_guion", "revision"),
      ])
    : [{ count: 0 }, { count: 0 }];
  const porAprobar = (piezas ?? 0) + (guiones ?? 0);
  return (
    <>
      <header className="relative mb-8 overflow-hidden rounded-3xl bg-noche px-6 py-7 sm:px-8">
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-28 size-72 rounded-full border-[10px] border-violet-500 sm:-right-16" />
        <div className="relative flex flex-wrap items-center gap-5 pr-16 sm:pr-40">
          <span aria-hidden className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-violet-500 text-3xl text-white sm:size-20">
            ✦
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-300">Comunicación y Marketing</p>
            <h1 className="titulo-astra mt-1 text-3xl !text-white sm:text-4xl">Marketing</h1>
            <p className="mt-1.5 text-sm text-slate-300">
              Divulgación, promoción, educación y fidelización.
              {jefe ? (
                porAprobar > 0 && <span className="font-semibold text-dorado"> · {porAprobar} para tu visto bueno</span>
              ) : (
                <span className="text-slate-400"> · {roles.length ? roles.map((r) => op(ROLES_MKT, r).texto).join(", ") : "Vista de miembro"}</span>
              )}
            </p>
          </div>
        </div>
        <div className="relative mt-6">
          <SubnavMkt grabaciones={veGrabaciones} jefe={jefe} porAprobar={piezas ?? 0} />
        </div>
      </header>
      {children}
    </>
  );
}
