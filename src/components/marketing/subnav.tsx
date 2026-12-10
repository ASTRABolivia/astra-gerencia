"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Pestañas internas de Marketing. */
export function SubnavMkt({ grabaciones, jefe, porAprobar }: { grabaciones: boolean; jefe: boolean; porAprobar: number }) {
  const ruta = usePathname();
  const pestanas = [
    { href: "/marketing", texto: "Calendario", activo: ruta === "/marketing" },
    { href: "/marketing/produccion", texto: "Producción", activo: ruta.startsWith("/marketing/produccion") || ruta.startsWith("/marketing/piezas"), cuenta: jefe ? porAprobar : 0 },
    ...(grabaciones ? [{ href: "/marketing/grabaciones", texto: "Grabaciones", activo: ruta.startsWith("/marketing/grabaciones") }] : []),
    { href: "/marketing/campanas", texto: "Campañas", activo: ruta.startsWith("/marketing/campanas") },
    { href: "/marketing/eventos", texto: "Eventos", activo: ruta.startsWith("/marketing/eventos") },
    { href: "/marketing/equipo", texto: "Equipo", activo: ruta.startsWith("/marketing/equipo") },
  ];
  return (
    <nav className="flex gap-1 overflow-x-auto">
      {pestanas.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={p.activo ? "page" : undefined}
          className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
            p.activo ? "bg-violet-500 text-white" : "text-slate-300 hover:bg-white/10 hover:text-white"
          }`}
        >
          {p.texto}
          {!!p.cuenta && (
            <span className="rounded-full bg-dorado px-1.5 text-[11px] font-bold text-noche" title="Para tu visto bueno">
              {p.cuenta}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
