import { campo, etiqueta } from "@/components/ui";
import { textoEvento, type EventoFin } from "@/lib/finanzas-opciones";

/** Lista para vincular un registro de dinero con un evento (agrupada por área). */
export function CampoEvento({
  eventos,
  valor,
  ayuda,
  className = "",
  id,
}: {
  eventos: EventoFin[];
  valor?: string | null;
  ayuda?: string;
  className?: string;
  id?: string;
}) {
  const grupos = new Map<string, EventoFin[]>();
  for (const e of eventos) {
    const area = e.area?.nombre ?? "Otras áreas";
    grupos.set(area, [...(grupos.get(area) ?? []), e]);
  }
  return (
    <label htmlFor={id} className={`${etiqueta} ${className}`}>
      Evento (opcional)
      <select id={id} name="evento_id" defaultValue={valor ?? ""} className={campo}>
        <option value="">Sin evento</option>
        {[...grupos].map(([area, lista]) => (
          <optgroup key={area} label={area}>
            {lista.map((e) => (
              <option key={e.id} value={e.id}>{textoEvento(e)}</option>
            ))}
          </optgroup>
        ))}
      </select>
      {ayuda && <span className="mt-1 block text-xs font-normal text-gris">{ayuda}</span>}
    </label>
  );
}

/** Etiqueta pequeña con el evento vinculado. */
export function PildoraEvento({ evento }: { evento: EventoFin | null }) {
  if (!evento) return null;
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#ede9fe] px-2 py-0.5 text-[11px] font-semibold text-[#4c1d95]">
      <span aria-hidden>★</span>
      <span className="truncate">{textoEvento(evento)}</span>
    </span>
  );
}
