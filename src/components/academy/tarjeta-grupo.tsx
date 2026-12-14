import Link from "next/link";
import { cursosDe, mentoresDe, textoGrupo, type Grupo } from "@/lib/academy-opciones";
import { fecha } from "@/lib/formato";

/** Tarjeta de un grupo (curso modular o taller): cursos, horario, mentores y cuántos estudiantes tiene. */
export function TarjetaGrupo({
  grupo: g,
  inscritos,
  confirmados,
  yo,
  conColegio = false,
}: {
  grupo: Grupo;
  inscritos: number;
  confirmados: number;
  yo?: string;
  /** Muestra el colegio o lugar en el título (en la vista de talleres, que no está ordenada por colegio). */
  conColegio?: boolean;
}) {
  const lleno = g.cupo != null && inscritos >= g.cupo;
  const mentores = mentoresDe(g);
  const titulo = conColegio ? [g.colegio, cursosDe(g)].filter(Boolean).join(" · ") : cursosDe(g) || g.programa;
  return (
    <Link
      href={`/academy/grupos/${g.id}`}
      className="flex h-full flex-col rounded-2xl bg-white p-5 ring-1 ring-linea transition hover:-translate-y-0.5 hover:ring-[#44ae97]"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-lg font-bold leading-snug text-noche">
          {mentores.some((m) => m.id === yo) && <span title="Eres mentor de este grupo">★ </span>}
          {titulo}
        </p>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
            !g.abierto ? "bg-slate-100 text-slate-600" : lleno ? "bg-amber-100 text-amber-900" : "bg-[#e8f5f1] text-[#2f8a76]"
          }`}
        >
          {!g.abierto ? "Cerrado" : lleno ? "Lleno" : "Abierto"}
        </span>
      </div>
      {g.tipo === "taller" && g.para_todos && <p className="mt-1 text-xs font-semibold text-[#9a5a12]">Abierto a estudiantes de cualquier colegio</p>}
      <p className="mt-1 text-sm text-gris">{textoGrupo(g)}</p>
      <p className="mt-3 text-sm text-noche">
        <strong>{inscritos}</strong>
        {g.cupo != null && ` de ${g.cupo}`} estudiantes · {confirmados} confirmados
      </p>
      <p className="mt-auto pt-3 text-xs text-gris">
        {mentores.length > 1 ? "Mentores" : "Mentor"}: {mentores.length ? mentores.map((m) => m.nombre || m.email).join(", ") : "sin asignar"}
        {g.inicio && ` · Empieza el ${fecha(g.inicio)}`}
      </p>
    </Link>
  );
}
