"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Pestañas de la vista Academy. Un mentor de fuera del área solo ve sus grupos. */
export function SubnavAcademy({ areaId, delArea, espera }: { areaId: string; delArea: boolean; espera: number }) {
  const ruta = usePathname();
  const pestanas = delArea
    ? [
        { href: "/academy", texto: "Inscripciones", activo: ruta === "/academy", cuenta: espera },
        { href: "/academy/grupos", texto: "Grupos y listas", activo: ruta.startsWith("/academy/grupos") },
        { href: `/area/${areaId}`, texto: "Tareas y talleres", activo: false },
        { href: `/area/${areaId}/eventos`, texto: "Eventos", activo: false },
      ]
    : [{ href: "/academy/grupos", texto: "Mis grupos", activo: true }];
  return (
    <nav className="flex gap-1 overflow-x-auto">
      {pestanas.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={p.activo ? "page" : undefined}
          className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
            p.activo ? "bg-sky-400 text-noche" : "text-slate-300 hover:bg-white/10 hover:text-white"
          }`}
        >
          {p.texto}
          {!!("cuenta" in p && p.cuenta) && (
            <span className="rounded-full bg-dorado px-1.5 text-[11px] font-bold text-noche" title="Inscripciones nuevas o en espera de grupo">
              {p.cuenta}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
