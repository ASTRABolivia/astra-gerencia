import Link from "next/link";
import type { ReactNode } from "react";
import { estaVencida, fecha, iniciales, nombreDe, textoEstado, textoPrioridad } from "@/lib/formato";
import type { EstadoTarea, Prioridad, Tarea } from "@/lib/tipos";

export const campo =
  "mt-1 block w-full rounded-lg border-0 bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-[var(--marca)] focus:outline-none";
export const etiqueta = "block text-sm font-medium text-slate-700";

export function Tarjeta({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 ${className}`}>{children}</div>;
}

export function Titulo({ children, accion }: { children: ReactNode; accion?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{children}</h1>
      {accion}
    </div>
  );
}

export function InsigniaEstado({ estado }: { estado: EstadoTarea }) {
  const e = textoEstado(estado);
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${e.clase}`}>
      {e.texto}
    </span>
  );
}

export function InsigniaPrioridad({ prioridad }: { prioridad: Prioridad }) {
  const p = textoPrioridad(prioridad);
  return <span className={`text-xs font-medium ${p.clase}`}>● {p.texto}</span>;
}

export function Barra({ valor }: { valor: number }) {
  const color = valor >= 100 ? "bg-emerald-500" : "bg-[var(--marca)]";
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-full min-w-16 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, valor)}%` }} />
      </div>
      <span className="w-9 text-right text-xs tabular-nums text-slate-500">{valor}%</span>
    </div>
  );
}

export function Avatar({ persona }: { persona: { nombre: string; email: string } | null }) {
  return (
    <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[11px] font-semibold text-white">
      {iniciales(persona)}
    </span>
  );
}

export function FechaEntrega({ tarea }: { tarea: Pick<Tarea, "fecha_entrega" | "estado"> }) {
  const vencida = estaVencida(tarea);
  return (
    <span className={vencida ? "font-medium text-rose-600" : "text-slate-600"}>
      {fecha(tarea.fecha_entrega)}
      {vencida && " · vencida"}
    </span>
  );
}

export function ListaTareas({ tareas, vacio }: { tareas: Tarea[]; vacio: string }) {
  if (!tareas.length) {
    return <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{vacio}</p>;
  }
  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
      <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_110px_130px_120px_140px] gap-4 border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-xs font-medium uppercase tracking-wide text-slate-500 lg:grid">
        <span>Tarea</span>
        <span>Responsable</span>
        <span>Inicio</span>
        <span>Entrega</span>
        <span>Estado</span>
        <span>Avance</span>
      </div>
      <ul className="divide-y divide-slate-100">
        {tareas.map((t) => (
          <li key={t.id}>
            <Link
              href={`/tareas/${t.id}`}
              className="grid gap-2 px-5 py-4 transition hover:bg-slate-50 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_110px_130px_120px_140px] lg:items-center lg:gap-4"
            >
              <div className="min-w-0">
                <p className="font-medium text-slate-900 lg:truncate">{t.titulo}</p>
                <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">{t.area?.nombre}</span>
                  <InsigniaPrioridad prioridad={t.prioridad} />
                </p>
              </div>
              <div className="flex min-w-0 items-center gap-2 text-sm text-slate-700">
                <Avatar persona={t.responsable} />
                <span className="truncate">{nombreDe(t.responsable)}</span>
              </div>
              <span className="text-sm text-slate-600">
                <span className="text-slate-400 lg:hidden">Inicio: </span>
                {fecha(t.fecha_inicio)}
              </span>
              <span className="text-sm">
                <span className="text-slate-400 lg:hidden">Entrega: </span>
                <FechaEntrega tarea={t} />
              </span>
              <span>
                <InsigniaEstado estado={t.estado} />
              </span>
              <Barra valor={t.avance} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
