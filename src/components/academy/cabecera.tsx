import Image from "next/image";
import type { ReactNode } from "react";
import isotipoClaro from "../../../public/academy-isotipo-claro.png";

/**
 * Cabecera de ASTRA Academy en el portal (vista del área y cursos en línea), con los colores del isotipo:
 * azul noche #0c1225, verde #44ae97 y rojo #b8141f.
 */
export function CabeceraAcademy({ antetitulo, titulo, descripcion, children }: { antetitulo: string; titulo: string; descripcion: ReactNode; children?: ReactNode }) {
  return (
    <header className="relative mb-8 overflow-hidden rounded-3xl bg-[#0c1225] px-6 py-7 sm:px-8">
      <div aria-hidden className="pointer-events-none absolute -top-24 -right-28 size-72 rounded-full border-[10px] border-[#44ae97] sm:-right-16" />
      <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute top-6 right-10 size-7 fill-[#b8141f] sm:right-24">
        <path d="M12 0c.7 5.6 2.4 9.3 12 12-9.6 2.7-11.3 6.4-12 12-.7-5.6-2.4-9.3-12-12C9.6 9.3 11.3 5.6 12 0z" />
      </svg>
      <div className="relative flex flex-wrap items-center gap-5 pr-16 sm:pr-40">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-white/5 ring-1 ring-white/10 sm:size-20">
          <Image src={isotipoClaro} alt="" className="h-auto w-12 sm:w-16" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#44ae97]">{antetitulo}</p>
          <h1 className="titulo-astra mt-1 text-3xl !text-white sm:text-4xl">{titulo}</h1>
          <p className="mt-1.5 text-sm text-slate-300">{descripcion}</p>
        </div>
      </div>
      {children && <div className="relative mt-6">{children}</div>}
    </header>
  );
}

/** Clases de las pestañas de la cabecera (activa: verde del isotipo). */
export const pestanaAcademy = (activa: boolean) =>
  `flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
    activa ? "bg-[#44ae97] text-[#0c1225]" : "text-slate-300 hover:bg-white/10 hover:text-white"
  }`;
