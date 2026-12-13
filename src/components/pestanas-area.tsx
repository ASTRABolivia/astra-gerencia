import Link from "next/link";

/** Pestañas de la vista general de un área: Resumen y Eventos (y, en Academy, inscripciones y grupos). */
export function PestanasArea({ areaId, activa, academy = false }: { areaId: string; activa: "resumen" | "eventos"; academy?: boolean }) {
  const pestanas = [
    ...(academy ? [{ clave: "inscripciones", href: "/academy", texto: "Inscripciones y grupos" } as const] : []),
    { clave: "resumen", href: `/area/${areaId}`, texto: "Tareas y talleres" },
    { clave: "eventos", href: `/area/${areaId}/eventos`, texto: "Eventos" },
  ] as const;
  return (
    <nav className="-mt-2 mb-6 flex gap-1 overflow-x-auto">
      {pestanas.map((p) => (
        <Link
          key={p.clave}
          href={p.href}
          aria-current={activa === p.clave ? "page" : undefined}
          className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ring-1 transition ${
            activa === p.clave ? "bg-noche text-white ring-noche" : "bg-white text-noche ring-linea hover:bg-fondo"
          }`}
        >
          {p.texto}
        </Link>
      ))}
    </nav>
  );
}
