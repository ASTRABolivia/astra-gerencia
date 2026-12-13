"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Pestañas internas de Academy → Cursos virtuales (sobre fondo claro). */
export function SubnavNexus({ enRevision }: { enRevision: number }) {
  const ruta = usePathname();
  const pestanas = [
    {
      href: "/academy/virtual",
      texto: "Cursos",
      activo: ruta === "/academy/virtual" || ruta.startsWith("/academy/virtual/cursos") || ruta.startsWith("/academy/virtual/lecciones"),
      cuenta: enRevision,
    },
    { href: "/academy/virtual/estudiantes", texto: "Estudiantes", activo: ruta.startsWith("/academy/virtual/estudiantes") },
  ];
  return (
    <nav className="flex gap-1 overflow-x-auto">
      {pestanas.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={p.activo ? "page" : undefined}
          className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ring-1 transition ${
            p.activo ? "bg-[#0c1225] text-white ring-[#0c1225]" : "bg-white text-noche ring-linea hover:ring-[#44ae97]"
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
