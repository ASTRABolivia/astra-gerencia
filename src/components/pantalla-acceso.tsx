import Image from "next/image";
import type { ReactNode } from "react";
import logo from "../../public/logo-astra.png";

/**
 * Pantalla partida como la portada del brochure: panel azul noche con la marca
 * y panel blanco con el formulario. Se usa en el login y en el cambio de contraseña.
 */
export function PantallaAcceso({ titulo, subtitulo, children, pie }: { titulo: ReactNode; subtitulo: ReactNode; children: ReactNode; pie?: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col justify-between bg-noche px-8 py-10 text-white sm:px-12 lg:py-14">
        <Image src={logo} alt="ASTRA Bolivia" priority className="size-20 lg:size-28" />
        <div className="my-10 lg:my-0">
          <p className="titulo-astra text-5xl !text-white sm:text-6xl lg:text-7xl">
            ASTRA
            <br />
            Bolivia
          </p>
          <p className="mt-5 max-w-sm text-base text-slate-300">
            Formación científica aeroespacial. Este es el portal interno del equipo.
          </p>
        </div>
        <span className="inline-flex w-fit rounded-full bg-white px-4 py-1.5 text-sm font-medium text-noche">Portal de Gerencia</span>
      </div>

      <div className="flex items-center justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-sm">
          <h1 className="titulo-astra text-3xl sm:text-4xl">{titulo}</h1>
          <p className="mt-3 mb-8 text-base font-medium text-rojo">{subtitulo}</p>
          {children}
          {pie && <div className="mt-8 text-sm text-gris">{pie}</div>}
        </div>
      </div>
    </div>
  );
}
