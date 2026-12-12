import { SubnavAcademy } from "@/components/academy/subnav";
import { obtenerAcademy } from "@/lib/academy";
import { URL_ACADEMY } from "@/lib/academy-opciones";

/** Pestaña Academy: azul noche con acento celeste. */
export default async function AcademyLayout({ children }: { children: React.ReactNode }) {
  const { supabase, academy, jefe } = await obtenerAcademy();
  const { count } = jefe
    ? await supabase.from("aca_cursos").select("id", { count: "exact", head: true }).eq("estado", "revision")
    : { count: 0 };
  return (
    <>
      <header className="relative mb-8 overflow-hidden rounded-3xl bg-noche px-6 py-7 sm:px-8">
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-28 size-72 rounded-full border-[10px] border-sky-400 sm:-right-16" />
        <div className="relative flex flex-wrap items-center gap-5 pr-16 sm:pr-40">
          <span aria-hidden className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-sky-400 text-3xl text-noche sm:size-20">
            ▶
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-300">Educación</p>
            <h1 className="titulo-astra mt-1 text-3xl !text-white sm:text-4xl">Academy</h1>
            <p className="mt-1.5 text-sm text-slate-300">
              Cursos en línea de divulgación científica.{" "}
              <a href={URL_ACADEMY} target="_blank" rel="noreferrer" className="font-semibold text-dorado hover:underline">
                Ver el portal de estudiantes ↗
              </a>
            </p>
          </div>
        </div>
        <div className="relative mt-6">
          <SubnavAcademy areaId={academy.id} enRevision={count ?? 0} />
        </div>
      </header>
      {children}
    </>
  );
}
