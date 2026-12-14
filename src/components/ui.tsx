import Link from "next/link";
import type { ReactNode } from "react";
import { estaVencida, fecha, iniciales, nombreDe, textoEstado, textoPrioridad } from "@/lib/formato";
import { textoFase, textoTipoIniciativa } from "@/lib/contexto-tarea";
import type { EstadoTarea, Prioridad, Tarea } from "@/lib/tipos";

export const campo =
  "mt-1.5 block w-full rounded-xl border-0 bg-white px-3.5 py-2.5 text-sm text-tinta ring-1 ring-linea placeholder:text-slate-400 focus:ring-2 focus:ring-noche focus:outline-none";
export const etiqueta = "block text-sm font-medium text-noche";

/** Clases del botón principal, para enlaces que se ven como botón. */
export const botonPrincipal =
  "inline-flex items-center justify-center rounded-full bg-noche px-5 py-2.5 text-sm font-medium text-white transition hover:bg-noche-suave";

export function Tarjeta({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-white p-6 ring-1 ring-linea ${className}`}>{children}</div>;
}

/** Título de página al estilo del brochure: grueso, en mayúsculas, con subtítulo rojo opcional. */
export function Titulo({ children, subtitulo, accion }: { children: ReactNode; subtitulo?: ReactNode; accion?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="titulo-astra text-3xl sm:text-4xl">{children}</h1>
        {subtitulo && <p className="mt-2 text-base font-medium text-rojo">{subtitulo}</p>}
      </div>
      {accion}
    </div>
  );
}

/** Encabezado de sección (h2) en mayúsculas gruesas. */
export function Seccion({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <h2 className={`titulo-astra text-sm tracking-wide ${className}`}>{children}</h2>;
}

/** Etiqueta azul noche con texto dorado, como "Gestión 2027". */
export function Pastilla({ children }: { children: ReactNode }) {
  return <span className="inline-flex rounded-full bg-noche px-3.5 py-1 text-xs font-medium text-dorado">{children}</span>;
}

export function InsigniaEstado({ estado }: { estado: EstadoTarea }) {
  const e = textoEstado(estado);
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${e.clase}`}>{e.texto}</span>;
}

export function InsigniaPrioridad({ prioridad }: { prioridad: Prioridad }) {
  const p = textoPrioridad(prioridad);
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${p.clase}`}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {p.texto}
    </span>
  );
}

export function Barra({ valor }: { valor: number }) {
  const color = valor >= 100 ? "bg-emerald-600" : "bg-noche";
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-2 w-full min-w-16 overflow-hidden rounded-full bg-[#eceef4]">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, valor)}%` }} />
      </div>
      <span className="w-9 text-right text-xs font-medium tabular-nums text-noche">{valor}%</span>
    </div>
  );
}

export function Avatar({ persona, claro = false }: { persona: { nombre: string; email: string } | null; claro?: boolean }) {
  return (
    <span
      className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
        claro ? "bg-dorado text-noche" : "bg-noche text-dorado"
      }`}
    >
      {iniciales(persona)}
    </span>
  );
}

export function FechaEntrega({ tarea }: { tarea: Pick<Tarea, "fecha_entrega" | "estado"> }) {
  const vencida = estaVencida(tarea);
  return (
    <span className={vencida ? "font-medium text-rojo" : "text-gris"}>
      {fecha(tarea.fecha_entrega)}
      {vencida && " · vencida"}
    </span>
  );
}

/** Proyecto de ARL y su etapa, o la campaña / taller / curso de la tarea. */
export function ContextoTarea({ tarea }: { tarea: Pick<Tarea, "proyecto" | "fase" | "iniciativa" | "pieza_id"> }) {
  if (tarea.pieza_id) {
    return (
      <>
        <span className="inline-flex shrink-0 items-center rounded-full bg-violet-100 px-2 py-0.5 font-semibold text-violet-800">Publicación de Marketing</span>
        {tarea.iniciativa ? (
          <span className="inline-flex min-w-0 items-center rounded-full bg-[#e3e6f3] px-2 py-0.5 font-medium text-noche">
            <span className="truncate">Campaña: {tarea.iniciativa.nombre}</span>
          </span>
        ) : (
          <span className="inline-flex items-center rounded-full bg-fondo px-2 py-0.5 font-medium text-gris ring-1 ring-linea">Contenido regular</span>
        )}
      </>
    );
  }
  if (tarea.proyecto) {
    const fase = textoFase(tarea.fase);
    return (
      <span className="inline-flex min-w-0 items-center gap-1 rounded-full bg-[#f7e3e1] px-2 py-0.5 font-medium text-[#8a2a24]">
        <span className="truncate">Proyecto: {tarea.proyecto.nombre}</span>
        {fase && <span className="shrink-0 font-semibold">· {fase}</span>}
      </span>
    );
  }
  if (tarea.iniciativa) {
    return (
      <span className="inline-flex min-w-0 items-center rounded-full bg-[#e3e6f3] px-2 py-0.5 font-medium text-noche">
        <span className="truncate">{textoTipoIniciativa(tarea.iniciativa.tipo)}: {tarea.iniciativa.nombre}</span>
      </span>
    );
  }
  return null;
}

export function ListaTareas({
  tareas,
  vacio,
  contexto = true,
  extra,
}: {
  tareas: Tarea[];
  vacio: string;
  /** Mostrar proyecto/campaña de cada tarea. */
  contexto?: boolean;
  /** Avisos extra debajo del título (p. ej. seguimiento de lo que asigné). */
  extra?: (t: Tarea) => ReactNode;
}) {
  if (!tareas.length) {
    return <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-gris">{vacio}</p>;
  }
  return (
    <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-linea">
      <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_110px_130px_120px_140px] gap-4 bg-noche px-6 py-3 text-xs font-semibold uppercase tracking-wider text-white lg:grid">
        <span>Tarea</span>
        <span>Responsable</span>
        <span>Inicio</span>
        <span>Entrega</span>
        <span>Estado</span>
        <span>Avance</span>
      </div>
      <ul className="divide-y divide-linea">
        {tareas.map((t) => (
          <li key={t.id}>
            <Link
              href={t.pieza_id ? `/marketing/piezas/${t.pieza_id}` : `/tareas/${t.id}`}
              className="grid gap-2 px-6 py-4 transition hover:bg-fondo lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_110px_130px_120px_140px] lg:items-center lg:gap-4"
            >
              <div className="min-w-0">
                <p className="font-medium text-noche lg:truncate">{t.titulo}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-gris">
                  <span className="rounded-full bg-fondo px-2 py-0.5 font-medium text-noche ring-1 ring-linea">{t.area?.nombre}</span>
                  {contexto && <ContextoTarea tarea={t} />}
                  <InsigniaPrioridad prioridad={t.prioridad} />
                  {extra?.(t)}
                </p>
              </div>
              <div className="flex min-w-0 items-center gap-2 text-sm text-noche">
                <Avatar persona={t.responsable} />
                <span className="truncate">{nombreDe(t.responsable)}</span>
                {!!t.participantes?.length && (
                  <span
                    title={`${t.participantes.length} persona${t.participantes.length === 1 ? "" : "s"} más en la tarea`}
                    className="shrink-0 rounded-full bg-fondo px-2 py-0.5 text-xs font-semibold text-gris ring-1 ring-linea"
                  >
                    +{t.participantes.length}
                  </span>
                )}
              </div>
              <span className="text-sm text-gris">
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
