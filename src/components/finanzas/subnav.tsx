"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ENTIDADES } from "@/lib/finanzas-opciones";

const Cuenta = ({ n }: { n?: number }) =>
  n ? <span className="rounded-full bg-rojo px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">{n}</span> : null;

/** Vista general y las tres entidades (ASTRA, OAS, Patiño). */
export function NavEntidades({ porRevisar }: { porRevisar: Record<string, number> }) {
  const ruta = usePathname();
  const total = Object.values(porRevisar).reduce((t, n) => t + n, 0);
  const opciones = [
    { href: "/finanzas", texto: "Vista general", detalle: "Todas las entidades", punto: "bg-noche", cuenta: total, activo: ruta === "/finanzas" },
    ...ENTIDADES.map((e) => ({
      href: `/finanzas/${e.valor}`,
      texto: e.texto,
      detalle: e.nombre,
      punto: e.punto,
      cuenta: porRevisar[e.valor] ?? 0,
      activo: ruta === `/finanzas/${e.valor}` || ruta.startsWith(`/finanzas/${e.valor}/`),
    })),
    { href: "/finanzas/eventos", texto: "Eventos", detalle: "Del área, para Marketing", punto: "bg-violet-500", cuenta: 0, activo: ruta.startsWith("/finanzas/eventos") },
  ];
  return (
    <nav aria-label="Entidades" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {opciones.map((o) => (
        <Link
          key={o.href}
          href={o.href}
          aria-current={o.activo ? "page" : undefined}
          className={`flex min-w-0 items-center gap-3 rounded-2xl px-4 py-3 ring-1 transition ${
            o.activo ? "bg-noche text-white ring-noche shadow-sm" : "bg-white text-noche ring-linea hover:bg-fondo"
          }`}
        >
          <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${o.activo && o.punto === "bg-noche" ? "bg-dorado" : o.punto}`} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-sm font-bold">
              {o.texto}
              <Cuenta n={o.cuenta} />
            </span>
            <span className={`block truncate text-xs ${o.activo ? "text-slate-300" : "text-gris"}`}>{o.detalle}</span>
          </span>
        </Link>
      ))}
    </nav>
  );
}

/** Herramientas dentro de una entidad. */
export function SubnavEntidad({ caja, porRevisar }: { caja: string; porRevisar: number }) {
  const ruta = usePathname();
  const base = `/finanzas/${caja}`;
  const pestanas = [
    { href: base, texto: "Resumen" },
    { href: `${base}/movimientos`, texto: "Ingresos y gastos" },
    { href: `${base}/presupuestos`, texto: "Presupuestos" },
    { href: `${base}/solicitudes`, texto: "Solicitudes", cuenta: porRevisar },
    { href: `${base}/pendientes`, texto: "Cobros y pagos" },
  ];
  const activo = (href: string) => (href === base ? ruta === base : ruta.startsWith(href));
  return (
    <nav aria-label="Herramientas" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
      {pestanas.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={activo(p.href) ? "page" : undefined}
          className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
            activo(p.href) ? "bg-dorado text-noche" : "text-gris hover:bg-fondo hover:text-noche"
          }`}
        >
          {p.texto}
          <Cuenta n={p.cuenta} />
        </Link>
      ))}
    </nav>
  );
}
