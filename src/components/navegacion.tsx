"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Enlace = { href: string; texto: string };

export function Navegacion({ enlaces }: { enlaces: Enlace[] }) {
  const ruta = usePathname();
  const activo = (href: string) => (href === "/" ? ruta === "/" : ruta === href || ruta.startsWith(href + "/"));
  return (
    <nav className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
      {enlaces.map((e) => (
        <Link
          key={e.href}
          href={e.href}
          className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${
            activo(e.href) ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-white"
          }`}
        >
          {e.texto}
        </Link>
      ))}
    </nav>
  );
}
