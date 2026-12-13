import { SubnavAcademy } from "@/components/academy/subnav";
import { obtenerAcademy } from "@/lib/academy";

/** Vista del área Academy: inscripciones presenciales, grupos con su mentor y listas. Azul noche con acento celeste. */
export default async function AcademyLayout({ children }: { children: React.ReactNode }) {
  const { supabase, academy, delArea } = await obtenerAcademy();
  const { count } = delArea
    ? await supabase.from("ac_inscripciones").select("id", { count: "exact", head: true }).eq("modalidad", "presencial").in("estado", ["nueva", "espera"])
    : { count: 0 };
  return (
    <>
      <header className="relative mb-8 overflow-hidden rounded-3xl bg-noche px-6 py-7 sm:px-8">
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-28 size-72 rounded-full border-[10px] border-sky-400 sm:-right-16" />
        <div className="relative flex flex-wrap items-center gap-5 pr-16 sm:pr-40">
          <span aria-hidden className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-sky-400 text-3xl text-noche sm:size-20">
            🎓
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-300">Educación</p>
            <h1 className="titulo-astra mt-1 text-3xl !text-white sm:text-4xl">{academy.nombre}</h1>
            <p className="mt-1.5 text-sm text-slate-300">Inscripciones presenciales, grupos con su mentor y listas de estudiantes.</p>
          </div>
        </div>
        <div className="relative mt-6">
          <SubnavAcademy areaId={academy.id} delArea={delArea} espera={count ?? 0} />
        </div>
      </header>
      {children}
    </>
  );
}
