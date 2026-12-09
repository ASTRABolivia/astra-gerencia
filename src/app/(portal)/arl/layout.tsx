import Image from "next/image";
import { SubnavArl } from "@/components/arl/subnav";
import { obtenerArl } from "@/lib/arl";

/** Pestaña ARL Investigación: identidad visual del brochure de Astra Rocket Lab. */
export default async function ArlLayout({ children }: { children: React.ReactNode }) {
  const { jefe } = await obtenerArl();
  return (
    <>
      <header className="relative mb-8 overflow-hidden rounded-3xl bg-noche px-6 py-7 sm:px-8">
        {/* Arco rojo, como el borde de las fotos del brochure */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-28 size-72 rounded-full border-[10px] border-arl sm:-right-16"
        />
        <div className="relative flex flex-wrap items-center gap-5">
          <Image src="/arl-logo.png" alt="Astra Rocket Lab" width={84} height={75} priority className="h-auto w-16 sm:w-[84px]" />
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-arl">Astra Rocket Lab</p>
            <h1 className="titulo-astra mt-1 text-3xl !text-white sm:text-4xl">ARL Investigación</h1>
            <p className="mt-1.5 text-sm text-slate-300">
              Desarrollamos tecnología. Impulsamos el futuro.
              {!jefe && <span className="text-slate-400"> · Vista de miembro</span>}
            </p>
          </div>
        </div>
        <div className="relative mt-6">
          <SubnavArl />
        </div>
      </header>
      {children}
    </>
  );
}
