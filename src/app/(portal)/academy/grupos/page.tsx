import Link from "next/link";
import { CamposGrupo } from "@/components/academy/campos-grupo";
import { Boton, Formulario } from "@/components/formulario";
import { Tarjeta } from "@/components/ui";
import { obtenerAcademy } from "@/lib/academy";
import { crearGrupo } from "@/lib/acciones/academy";
import { SELECT_GRUPO, textoGrupo, tituloGrupo, type Grupo } from "@/lib/academy-opciones";
import { fecha } from "@/lib/formato";

/** Grupos presenciales con su mentor. Cada grupo es una lista. */
export default async function Grupos() {
  const { supabase, academy, jefe, perfil } = await obtenerAcademy();
  const [{ data: gruposData }, { data: inscritos }, { data: mentores }, { data: iniciativas }] = await Promise.all([
    supabase.from("ac_grupos").select(SELECT_GRUPO).order("abierto", { ascending: false }).order("colegio").order("nivel").order("inicio"),
    supabase.from("ac_inscripciones").select("grupo_id, estado").not("grupo_id", "is", null).in("estado", ["asignada", "confirmada"]),
    jefe ? supabase.from("perfiles").select("id, nombre, email").eq("activo", true).order("nombre") : Promise.resolve({ data: [] }),
    jefe
      ? supabase.from("iniciativas").select("id, nombre").eq("area_id", academy.id).in("tipo", ["taller", "curso"]).eq("estado", "activa").order("nombre")
      : Promise.resolve({ data: [] }),
  ]);
  const grupos = (gruposData ?? []) as unknown as Grupo[];
  const lista = (inscritos ?? []) as { grupo_id: string; estado: string }[];
  const mios = grupos.filter((g) => g.mentor_id === perfil.id);
  const colegios = [...new Set(grupos.map((g) => g.colegio).filter(Boolean))].sort();

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-4">
        {mios.length > 0 && grupos.length > mios.length && <p className="text-sm text-gris">Eres mentor de {mios.length === 1 ? "1 grupo" : `${mios.length} grupos`} (marcados con ★).</p>}
        {grupos.length === 0 ? (
          <Tarjeta className="text-center text-sm text-gris">
            {jefe ? "Todavía no hay grupos. Crea el primero: aparecerá en el formulario de inscripción de ASTRA Academy." : "Todavía no hay grupos."}
          </Tarjeta>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {grupos.map((g) => {
              const n = lista.filter((x) => x.grupo_id === g.id).length;
              const confirmados = lista.filter((x) => x.grupo_id === g.id && x.estado === "confirmada").length;
              const lleno = g.cupo != null && n >= g.cupo;
              return (
                <li key={g.id}>
                  <Link href={`/academy/grupos/${g.id}`} className="flex h-full flex-col rounded-2xl bg-white p-5 ring-1 ring-linea transition hover:ring-2 hover:ring-noche">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-base font-bold text-noche">
                        {g.mentor_id === perfil.id && <span title="Eres el mentor">★ </span>}
                        {tituloGrupo(g)}
                      </p>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${!g.abierto ? "bg-slate-100 text-slate-600" : lleno ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-900"}`}>
                        {!g.abierto ? "Cerrado" : lleno ? "Lleno" : "Abierto"}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-gris">{textoGrupo(g)}</p>
                    <p className="mt-3 text-sm text-noche">
                      <strong>{n}</strong>
                      {g.cupo != null && ` de ${g.cupo}`} inscritos · {confirmados} confirmados
                    </p>
                    <p className="mt-auto pt-3 text-xs text-gris">
                      Mentor: {g.mentor ? g.mentor.nombre || g.mentor.email : "sin asignar"}
                      {g.inicio && ` · Empieza el ${fecha(g.inicio)}`}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {jefe && (
        <Tarjeta className="h-fit">
          <h2 className="titulo-astra mb-1 text-sm tracking-wide">Nuevo grupo</h2>
          <p className="mb-4 text-xs text-gris">En el formulario, cada estudiante ve los horarios de su colegio y su curso. Si un grupo se llena, los demás quedan en espera.</p>
          <Formulario accion={crearGrupo} className="space-y-4">
            <CamposGrupo colegios={colegios} mentores={(mentores ?? []) as { id: string; nombre: string; email: string }[]} iniciativas={(iniciativas ?? []) as { id: string; nombre: string }[]} />
            <Boton className="w-full">Crear grupo</Boton>
          </Formulario>
        </Tarjeta>
      )}
    </div>
  );
}
