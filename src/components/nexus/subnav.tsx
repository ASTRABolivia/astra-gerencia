"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Pestañas internas de Nexus. */
export function SubnavNexus({ enRevision }: { enRevision: number }) {
  const ruta = usePathname();
  const pestanas = [
    {
      href: "/nexus",
      texto: "Cursos en línea",
      activo: ruta === "/nexus" || ruta.startsWith("/nexus/cursos") || ruta.startsWith("/nexus/lecciones"),
      cuenta: enRevision,
    },
    { href: "/nexus/estudiantes", texto: "Estudiantes", activo: ruta.startsWith("/nexus/estudiantes") },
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
