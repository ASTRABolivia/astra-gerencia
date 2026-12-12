"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Pestañas internas de Academy. */
export function SubnavAcademy({ areaId, enRevision }: { areaId: string; enRevision: number }) {
  const ruta = usePathname();
  const pestanas = [
    {
      href: "/academy",
      texto: "Cursos en línea",
      activo: ruta === "/academy" || ruta.startsWith("/academy/cursos") || ruta.startsWith("/academy/lecciones"),
      cuenta: enRevision,
    },
    { href: "/academy/estudiantes", texto: "Estudiantes", activo: ruta.startsWith("/academy/estudiantes") },
    { href: `/area/${areaId}`, texto: "Tareas y talleres", activo: false },
    { href: `/area/${areaId}/eventos`, texto: "Eventos", activo: false },
  ];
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
          {!!p.cuenta && (
            <span className="rounded-full bg-dorado px-1.5 text-[11px] font-bold text-noche" title="Cursos esperando tu visto bueno">
              {p.cuenta}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
