"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Enlace = { href: string; texto: string };

export function Navegacion({ enlaces }: { enlaces: Enlace[] }) {
  const ruta = usePathname();
  const activo = (href: string) => {
    if (href === "/") return ruta === "/";
    // "Nueva tarea" no debe encender también "Tareas".
    if (href === "/tareas" && ruta.startsWith("/tareas/nueva")) return false;
    return ruta === href || ruta.startsWith(href + "/");
  };
  return (
    <nav className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
      {enlaces.map((e) => (
        <Link
          key={e.href}
          href={e.href}
          aria-current={activo(e.href) ? "page" : undefined}
          className={`whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
            activo(e.href) ? "bg-white text-noche" : "text-slate-300 hover:bg-noche-suave hover:text-white"
          }`}
        >
          {e.texto}
        </Link>
      ))}
    </nav>
  );
}
