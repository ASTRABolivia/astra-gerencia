"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Pestañas del inventario. "Control" solo para jefes y admin. */
export function SubnavInventario({ control, porAtender }: { control: boolean; porAtender: number }) {
  const ruta = usePathname();
  const pestanas = [
    { href: "/inventario", texto: "Catálogo" },
    { href: "/inventario/pedir", texto: "Pedir algo" },
    { href: "/inventario/pedidos", texto: "Mis pedidos" },
    ...(control ? [{ href: "/inventario/control", texto: "Control" }] : []),
  ];
  const activo = (href: string) => (href === "/inventario" ? ruta === "/inventario" || ruta.startsWith("/inventario/producto") : ruta.startsWith(href));
  return (
    <nav className="mb-8 flex gap-1 overflow-x-auto rounded-full bg-white p-1 ring-1 ring-linea">
      {pestanas.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={activo(p.href) ? "page" : undefined}
          className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
            activo(p.href) ? "bg-noche text-white" : "text-gris hover:bg-fondo hover:text-noche"
          }`}
        >
          {p.texto}
          {p.href === "/inventario/control" && porAtender > 0 && (
            <span className="rounded-full bg-rojo px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">{porAtender}</span>
          )}
        </Link>
      ))}
    </nav>
  );
}
