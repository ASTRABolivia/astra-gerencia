"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { pestanaAcademy } from "@/components/academy/cabecera";

/** Pestañas internas de los cursos en línea. */
export function SubnavNexus({ enRevision }: { enRevision: number }) {
  const ruta = usePathname();
  const pestanas = [
    {
      href: "/cursos-en-linea",
      texto: "Cursos en línea",
      activo: ruta === "/cursos-en-linea" || ruta.startsWith("/cursos-en-linea/cursos") || ruta.startsWith("/cursos-en-linea/lecciones"),
      cuenta: enRevision,
    },
    { href: "/cursos-en-linea/estudiantes", texto: "Estudiantes", activo: ruta.startsWith("/cursos-en-linea/estudiantes") },
  ];
  return (
    <nav className="flex gap-1 overflow-x-auto">
      {pestanas.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={p.activo ? "page" : undefined}
          className={pestanaAcademy(p.activo)}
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
