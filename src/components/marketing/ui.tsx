import type { ReactNode } from "react";
import { FORMATOS, PILARES, REDES, op, type Formato, type Pilar } from "@/lib/marketing-opciones";

/** Botón principal de Marketing (morado), para enlaces. */
export const botonMkt =
  "inline-flex items-center justify-center rounded-full bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-700";

export function SeccionMkt({ children, accion }: { children: ReactNode; accion?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className="titulo-astra flex items-center gap-2.5 text-sm tracking-wide">
        <span aria-hidden className="h-4 w-1 rounded-full bg-violet-500" />
        {children}
      </h2>
      {accion}
    </div>
  );
}

export function ChipPilar({ pilar }: { pilar: Pilar | string }) {
  const p = op(PILARES, pilar);
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.chip}`}>{p.texto}</span>;
}

export function Chip({ children, clase = "bg-[#eef0f5] text-noche" }: { children: ReactNode; clase?: string }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${clase}`}>{children}</span>;
}

export const textoFormato = (f: Formato | string) => op(FORMATOS, f).texto;
export const redesCortas = (redes: string[]) => redes.map((r) => op(REDES, r).corto).join(" · ");

/** Barra de meta (gráficas o videos del mes). */
export function Meta({ titulo, hechas, planificadas, meta }: { titulo: string; hechas: number; planificadas: number; meta?: number }) {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-linea">
      <p className="text-xs font-semibold uppercase tracking-wide text-gris">{titulo}</p>
      <p className="mt-1 text-2xl font-extrabold tabular-nums text-noche">
        {planificadas}
        {meta ? <span className="text-sm font-semibold text-gris"> de {meta}</span> : <span className="text-sm font-semibold text-gris"> en el mes</span>}
      </p>
      {meta ? (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#eceef4]">
          <div className="h-full rounded-full bg-violet-500" style={{ width: `${Math.min(100, (planificadas / meta) * 100)}%` }} />
        </div>
      ) : null}
      <p className="mt-1.5 text-[11px] text-gris">{hechas} publicada{hechas === 1 ? "" : "s"}</p>
    </div>
  );
}
