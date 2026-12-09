import type { ReactNode } from "react";

/** Botón principal de ARL (rojo del brochure), para enlaces. */
export const botonArl =
  "inline-flex items-center justify-center rounded-full bg-arl px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-arl-oscuro";

/** Pastilla de color para estados, resultados y líneas. */
export function Etiqueta({ children, clase = "bg-[#eef0f5] text-noche" }: { children: ReactNode; clase?: string }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${clase}`}>{children}</span>;
}

/** Cifra grande, como en las láminas del brochure. */
export function Cifra({ valor, texto, alerta = false }: { valor: ReactNode; texto: string; alerta?: boolean }) {
  return (
    <div className={`rounded-2xl p-5 ${alerta ? "bg-arl text-white" : "bg-white ring-1 ring-linea"}`}>
      <p className={`text-3xl font-extrabold tabular-nums ${alerta ? "text-white" : "text-noche"}`}>{valor}</p>
      <p className={`mt-1 text-xs font-semibold uppercase tracking-wide ${alerta ? "text-white/85" : "text-gris"}`}>{texto}</p>
    </div>
  );
}

/** Encabezado de sección dentro de ARL (con raya roja). */
export function SeccionArl({ children, accion }: { children: ReactNode; accion?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className="titulo-astra flex items-center gap-2.5 text-sm tracking-wide">
        <span aria-hidden className="h-4 w-1 rounded-full bg-arl" />
        {children}
      </h2>
      {accion}
    </div>
  );
}
