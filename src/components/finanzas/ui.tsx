import type { ReactNode } from "react";

export const botonDorado =
  "inline-flex items-center justify-center rounded-full bg-dorado px-5 py-2.5 text-sm font-semibold text-noche transition hover:bg-[#efc370]";

const TONOS = {
  normal: "bg-white ring-1 ring-linea text-noche",
  verde: "bg-white ring-1 ring-linea text-emerald-700",
  rojo: "bg-white ring-1 ring-linea text-rojo",
  noche: "bg-noche text-white",
  alerta: "bg-rojo text-white",
};

/** Cifra grande con su etiqueta. */
export function Cifra({
  valor,
  texto,
  detalle,
  tono = "normal",
}: {
  valor: ReactNode;
  texto: string;
  detalle?: ReactNode;
  tono?: keyof typeof TONOS;
}) {
  const oscuro = tono === "noche" || tono === "alerta";
  return (
    <div className={`rounded-2xl p-5 ${TONOS[tono]}`}>
      <p className={`text-xs font-semibold uppercase tracking-wide ${oscuro ? (tono === "noche" ? "text-dorado" : "text-white/85") : "text-gris"}`}>{texto}</p>
      <p className="mt-1.5 text-2xl font-extrabold tabular-nums sm:text-[1.7rem]">{valor}</p>
      {detalle && <p className={`mt-1 text-xs ${oscuro ? "text-white/70" : "text-gris"}`}>{detalle}</p>}
    </div>
  );
}

/** Encabezado de sección dentro de Finanzas (con raya dorada). */
export function SeccionFin({ children, accion }: { children: ReactNode; accion?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className="titulo-astra flex items-center gap-2.5 text-sm tracking-wide">
        <span aria-hidden className="h-4 w-1 rounded-full bg-dorado" />
        {children}
      </h2>
      {accion}
    </div>
  );
}

/** Barra de avance de un presupuesto: dorada, roja si se pasó. */
export function BarraPresupuesto({ usado, total }: { usado: number; total: number }) {
  const pct = total > 0 ? (usado / total) * 100 : usado > 0 ? 100 : 0;
  const color = pct > 100 ? "bg-rojo" : pct >= 85 ? "bg-[#d9a441]" : "bg-noche";
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-[#eceef4]" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, pct)}%` }} />
    </div>
  );
}

export function Pildora({ children, clase = "bg-[#eef0f5] text-noche" }: { children: ReactNode; clase?: string }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${clase}`}>{children}</span>;
}

/** Selector de opciones como botones (radio), en el estilo del portal. */
export function Opciones({
  nombre,
  opciones,
  valor,
  columnas = 2,
}: {
  nombre: string;
  opciones: readonly { valor: string; texto: string }[];
  valor?: string;
  columnas?: 2 | 3;
}) {
  return (
    <div className={`mt-1.5 grid gap-2 ${columnas === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
      {opciones.map((o) => (
        <label key={o.valor} className="cursor-pointer">
          <input type="radio" name={nombre} value={o.valor} required defaultChecked={valor === o.valor} className="peer sr-only" />
          <span className="block rounded-xl bg-white px-2 py-2 text-center text-sm font-semibold text-gris ring-1 ring-linea transition peer-checked:bg-noche peer-checked:text-white peer-checked:ring-noche peer-focus-visible:ring-2 peer-focus-visible:ring-dorado">
            {o.texto}
          </span>
        </label>
      ))}
    </div>
  );
}
