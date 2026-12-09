"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Enlace = { href: string; texto: string };
export type Vista = { href: string; texto: string; /** Color del punto del área. */ punto: string };

export function Navegacion({ enlaces, vistas }: { enlaces: Enlace[]; vistas: Vista[] }) {
  const ruta = usePathname();
  const activo = (href: string) => {
    if (href === "/") return ruta === "/";
    // "Nueva tarea" no debe encender también "Tareas".
    if (href === "/tareas" && ruta.startsWith("/tareas/nueva")) return false;
    return ruta === href || ruta.startsWith(href + "/");
  };
  const clase = (on: boolean) =>
    `flex items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
      on ? "bg-white text-noche" : "text-slate-300 hover:bg-noche-suave hover:text-white"
    }`;
  return (
    <nav className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
      {enlaces.map((e) => (
        <Link key={e.href} href={e.href} aria-current={activo(e.href) ? "page" : undefined} className={clase(activo(e.href))}>
          {e.texto}
        </Link>
      ))}
      {vistas.length > 0 && (
        <>
          <span className="mx-1 w-px shrink-0 bg-white/15 lg:mx-0 lg:mt-6 lg:mb-2 lg:h-auto lg:w-auto lg:bg-transparent lg:px-3.5 lg:text-[11px] lg:font-semibold lg:uppercase lg:tracking-widest lg:text-dorado">
            <span className="hidden lg:inline">Mis áreas</span>
          </span>
          {vistas.map((v) => (
            <Link key={v.href} href={v.href} aria-current={activo(v.href) ? "page" : undefined} className={clase(activo(v.href))}>
              <span aria-hidden className={`size-2 shrink-0 rounded-full ${v.punto}`} />
              {v.texto}
            </Link>
          ))}
        </>
      )}
    </nav>
  );
}
