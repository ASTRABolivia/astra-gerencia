"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { pestanaAcademy } from "@/components/academy/cabecera";

/** Pestañas de la vista Academy. Un mentor de fuera del área solo ve sus grupos. */
export function SubnavAcademy({ delArea, espera }: { delArea: boolean; espera: { modular: number; taller: number } }) {
  const ruta = usePathname();
  const pestanas = delArea
    ? [
        {
          href: "/academy",
          texto: "Cursos modulares",
          activo: ruta === "/academy" || ["/academy/colegios", "/academy/grupos"].some((r) => ruta.startsWith(r)),
          cuenta: espera.modular,
        },
        { href: "/academy/talleres", texto: "Talleres", activo: ruta.startsWith("/academy/talleres"), cuenta: espera.taller },
        { href: "/academy/estudiantes", texto: "Estudiantes", activo: ruta.startsWith("/academy/estudiantes") },
        { href: "/academy/virtual", texto: "Cursos virtuales", activo: ruta.startsWith("/academy/virtual") },
        { href: "/academy/tareas", texto: "Tareas y talleres", activo: ruta.startsWith("/academy/tareas") },
        { href: "/academy/eventos", texto: "Eventos", activo: ruta.startsWith("/academy/eventos") },
      ]
    : [
        { href: "/academy", texto: "Mis grupos", activo: !ruta.startsWith("/academy/estudiantes") },
        { href: "/academy/estudiantes", texto: "Mis estudiantes", activo: ruta.startsWith("/academy/estudiantes") },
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
          {!!("cuenta" in p && p.cuenta) && (
            <span className="rounded-full bg-dorado px-1.5 text-[11px] font-bold text-noche" title="Estudiantes por ubicar en un grupo">
              {p.cuenta}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
