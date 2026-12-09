"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Pestañas internas de Finanzas. */
export function SubnavFinanzas({ porRevisar }: { porRevisar: number }) {
  const ruta = usePathname();
  const pestanas = [
    { href: "/finanzas", texto: "Resumen" },
    { href: "/finanzas/movimientos", texto: "Ingresos y gastos" },
    { href: "/finanzas/presupuestos", texto: "Presupuestos" },
    { href: "/finanzas/solicitudes", texto: "Solicitudes", cuenta: porRevisar },
    { href: "/finanzas/pendientes", texto: "Cobros y pagos" },
    { href: "/finanzas/oas", texto: "OAS" },
  ];
  const activo = (href: string) => (href === "/finanzas" ? ruta === "/finanzas" : ruta.startsWith(href));
  return (
    <nav className="flex gap-1 overflow-x-auto">
      {pestanas.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={activo(p.href) ? "page" : undefined}
          className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
            activo(p.href) ? "bg-dorado text-noche" : "text-slate-300 hover:bg-white/10 hover:text-white"
          }`}
        >
          {p.texto}
          {!!p.cuenta && (
            <span className="rounded-full bg-rojo px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">{p.cuenta}</span>
          )}
        </Link>
      ))}
    </nav>
  );
}
