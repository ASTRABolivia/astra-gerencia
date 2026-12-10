"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PESTANAS = [
  { href: "/arl", texto: "Proyectos" },
  { href: "/arl/pruebas", texto: "Bitácora de pruebas" },
  { href: "/arl/inventario", texto: "Inventario" },
  { href: "/arl/eventos", texto: "Eventos" },
];

/** Pestañas internas de ARL Investigación. */
export function SubnavArl() {
  const ruta = usePathname();
  const activo = (href: string) =>
    href === "/arl" ? ruta === "/arl" || ruta.startsWith("/arl/proyectos") : ruta.startsWith(href);
  return (
    <nav className="flex gap-1 overflow-x-auto">
      {PESTANAS.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={activo(p.href) ? "page" : undefined}
          className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
            activo(p.href) ? "bg-arl text-white" : "text-slate-300 hover:bg-white/10 hover:text-white"
          }`}
        >
          {p.texto}
        </Link>
      ))}
    </nav>
  );
}
