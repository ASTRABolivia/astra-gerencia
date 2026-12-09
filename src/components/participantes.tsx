import { Avatar } from "./ui";
import { nombreDe } from "@/lib/formato";
import { etiquetaGrado, ordenar, type Participante } from "@/lib/participantes";
import type { PersonaResumen } from "@/lib/tipos";

/** Responsable 1 y el resto de participantes con su grado. */
export function Participantes({
  responsable,
  participantes,
  oscuro = false,
}: {
  responsable: PersonaResumen | null;
  participantes?: Participante[] | null;
  oscuro?: boolean;
}) {
  const lista = ordenar(participantes);
  const pastilla = (texto: string, principal = false) => (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        principal ? "bg-noche text-dorado" : oscuro ? "bg-white/10 text-slate-200" : "bg-fondo text-gris ring-1 ring-linea"
      }`}
    >
      {texto}
    </span>
  );
  return (
    <ul className="space-y-2">
      <li className="flex items-center gap-2">
        <Avatar persona={responsable} />
        <span className="min-w-0 truncate">{nombreDe(responsable)}</span>
        {responsable && pastilla(lista.length ? "Responsable 1" : "Responsable", true)}
      </li>
      {lista.map((p) => (
        <li key={p.perfil_id} className="flex items-center gap-2">
          <Avatar persona={p.persona ?? null} claro={p.grado === "apoyo"} />
          <span className="min-w-0 truncate">{nombreDe(p.persona)}</span>
          {pastilla(etiquetaGrado(p))}
        </li>
      ))}
    </ul>
  );
}
