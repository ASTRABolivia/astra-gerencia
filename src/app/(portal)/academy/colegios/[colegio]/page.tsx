import Link from "next/link";
import { notFound } from "next/navigation";
import { CamposGrupo } from "@/components/academy/campos-grupo";
import { Boton, Formulario } from "@/components/formulario";
import { Seccion, Tarjeta } from "@/components/ui";
import { obtenerAcademy } from "@/lib/academy";
import { crearGrupo } from "@/lib/acciones/academy";
import { NIVELES, SELECT_GRUPO, nombreNivel, textoGrupo, type Grupo } from "@/lib/academy-opciones";
import { fecha } from "@/lib/formato";

/** Un colegio: sus grupos (cursos), con horario, mentor y cuántos estudiantes tiene cada uno. */
export default async function ColegioAcademy({ params }: { params: Promise<{ colegio: string }> }) {
  const colegio = decodeURIComponent((await params).colegio);
  const { supabase, academy, jefe, perfil } = await obtenerAcademy();
  const sinColegio = colegio === "Sin colegio";
  const consulta = supabase.from("ac_grupos").select(SELECT_GRUPO).order("nivel").order("inicio");
  const [{ data: gruposData }, { data: inscritos }, { data: mentores }, { data: iniciativas }] = await Promise.all([
    sinColegio ? consulta.eq("colegio", "") : consulta.ilike("colegio", colegio.replace(/[%_]/g, "\\$&")),
    supabase.from("ac_inscripciones").select("grupo_id, estado").not("grupo_id", "is", null).in("estado", ["asignada", "confirmada"]),
    jefe ? supabase.from("perfiles").select("id, nombre, email").eq("activo", true).order("nombre") : Promise.resolve({ data: [] }),
    jefe
      ? supabase.from("iniciativas").select("id, nombre").eq("area_id", academy.id).in("tipo", ["taller", "curso"]).eq("estado", "activa").order("nombre")
      : Promise.resolve({ data: [] }),
  ]);
  const grupos = ((gruposData ?? []) as unknown as Grupo[]).sort(
    (a, b) => NIVELES.findIndex((n) => n.clave === a.nivel) - NIVELES.findIndex((n) => n.clave === b.nivel),
  );
  if (!grupos.length && !jefe) notFound();
  const lista = (inscritos ?? []) as { grupo_id: string; estado: string }[];

  return (
    <div className="space-y-6">
      <Link href="/academy" className="text-sm font-semibold text-rojo hover:underline">
        ← Colegios
      </Link>
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wide text-[#2f8a76]">Colegio</p>
        <h2 className="titulo-astra mt-1 text-3xl">{colegio}</h2>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="min-w-0">
          <Seccion className="mb-4">Cursos ({grupos.length})</Seccion>
          {grupos.length === 0 ? (
            <Tarjeta className="text-center text-sm text-gris">Este colegio todavía no tiene grupos.</Tarjeta>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {grupos.map((g) => {
                const n = lista.filter((x) => x.grupo_id === g.id).length;
                const confirmados = lista.filter((x) => x.grupo_id === g.id && x.estado === "confirmada").length;
                const lleno = g.cupo != null && n >= g.cupo;
                return (
                  <li key={g.id}>
                    <Link
                      href={`/academy/grupos/${g.id}`}
                      className="flex h-full flex-col rounded-2xl bg-white p-5 ring-1 ring-linea transition hover:-translate-y-0.5 hover:ring-[#44ae97]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-lg font-bold leading-snug text-noche">
                          {g.mentor_id === perfil.id && <span title="Eres el mentor">★ </span>}
                          {nombreNivel(g.nivel) || g.programa}
                        </p>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                            !g.abierto ? "bg-slate-100 text-slate-600" : lleno ? "bg-amber-100 text-amber-900" : "bg-[#e8f5f1] text-[#2f8a76]"
                          }`}
                        >
                          {!g.abierto ? "Cerrado" : lleno ? "Lleno" : "Abierto"}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-gris">{textoGrupo(g)}</p>
                      <p className="mt-3 text-sm text-noche">
                        <strong>{n}</strong>
                        {g.cupo != null && ` de ${g.cupo}`} estudiantes · {confirmados} confirmados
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
        </section>

        {jefe && !sinColegio && (
          <Tarjeta className="h-fit">
            <h3 className="titulo-astra mb-1 text-sm tracking-wide">Nuevo curso en {colegio}</h3>
            <p className="mb-4 text-xs text-gris">Elige los cursos (por ejemplo, 5° y 6° de primaria), el horario y el mentor.</p>
            <Formulario accion={crearGrupo} className="space-y-4">
              <CamposGrupo
                colegioInicial={colegio}
                mentores={(mentores ?? []) as { id: string; nombre: string; email: string }[]}
                iniciativas={(iniciativas ?? []) as { id: string; nombre: string }[]}
              />
              <Boton className="w-full">Crear curso</Boton>
            </Formulario>
          </Tarjeta>
        )}
      </div>
    </div>
  );
}
