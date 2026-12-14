import Link from "next/link";
import { after } from "next/server";
import { CamposGrupo } from "@/components/academy/campos-grupo";
import { Boton, BotonAccion, Formulario } from "@/components/formulario";
import { Seccion, Tarjeta } from "@/components/ui";
import { obtenerAcademy } from "@/lib/academy";
import { crearGrupo, ubicarPendientes } from "@/lib/acciones/academy";
import { NIVELES, SELECT_GRUPO, edad, enlaceWhatsapp, mentoresDe, rutaColegio, type Grupo, type Inscripcion } from "@/lib/academy-opciones";
import { avisarInscripcionesNuevas } from "@/lib/avisos-academy";
import { estadoGoogle, respaldarAcademy } from "@/lib/google";
import { URL_NEXUS } from "@/lib/nexus-opciones";

/**
 * Academy → Cursos modulares. Cada colegio es como un proyecto: al entrar se ven sus cursos modulares y sus talleres,
 * y en cada grupo la lista de estudiantes con su perfil y notas. Abajo, quienes esperan un curso modular.
 * Los talleres tienen su propia pestaña (/academy/talleres). Un mentor de fuera del área ve aquí todos sus grupos.
 */
export default async function ColegiosAcademy() {
  const { supabase, academy, delArea, jefe } = await obtenerAcademy();
  const [{ data: gruposData }, { data: inscritosData }, { data: porUbicarData }, { data: mentores }, { data: iniciativas }, google] = await Promise.all([
    supabase.from("ac_grupos").select(SELECT_GRUPO).order("colegio").order("nivel"),
    supabase.from("ac_inscripciones").select("grupo_id").not("grupo_id", "is", null).in("estado", ["asignada", "confirmada"]),
    delArea
      ? supabase.from("ac_inscripciones").select("*").eq("modalidad", "presencial").eq("oferta", "modular").in("estado", ["nueva", "espera"]).order("creado_en")
      : Promise.resolve({ data: [] }),
    jefe ? supabase.from("perfiles").select("id, nombre, email").eq("activo", true).order("nombre") : Promise.resolve({ data: [] }),
    jefe
      ? supabase.from("iniciativas").select("id, nombre, tipo").eq("area_id", academy.id).in("tipo", ["taller", "curso"]).eq("estado", "activa").order("nombre")
      : Promise.resolve({ data: [] }),
    delArea ? estadoGoogle() : Promise.resolve(null),
  ]);
  const todos = (gruposData ?? []) as unknown as Grupo[];
  // El área ve aquí los cursos modulares (los talleres, en su pestaña); un mentor de fuera del área, todos sus grupos.
  const grupos = delArea ? todos.filter((g) => g.tipo !== "taller") : todos;
  const talleresDe = (colegio: string) => todos.filter((g) => g.tipo === "taller" && (g.colegio.trim() || "Sin colegio") === colegio).length;
  const enGrupo = new Map<string, number>();
  for (const x of (inscritosData ?? []) as { grupo_id: string }[]) enGrupo.set(x.grupo_id, (enGrupo.get(x.grupo_id) ?? 0) + 1);
  const porUbicar = (porUbicarData ?? []) as Inscripcion[];

  // Colegios (como proyectos): sus grupos, estudiantes y mentores.
  const colegios = new Map<string, Grupo[]>();
  for (const g of grupos) {
    const c = g.colegio.trim() || "Sin colegio";
    colegios.set(c, [...(colegios.get(c) ?? []), g]);
  }
  const totalEstudiantes = [...enGrupo.values()].reduce((a, b) => a + b, 0);

  if (delArea) after(() => avisarInscripcionesNuevas().then(() => respaldarAcademy()).then(() => undefined));

  return (
    <div className="space-y-8">
      {delArea && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(
            [
              [colegios.size, "Colegios"],
              [grupos.length, "Cursos modulares"],
              [totalEstudiantes, "Estudiantes en grupos"],
              [porUbicar.length, "Por ubicar en un grupo"],
            ] as const
          ).map(([n, t]) => (
            <div key={t} className={`rounded-2xl bg-white p-4 ring-1 ${t === "Por ubicar en un grupo" && n > 0 ? "ring-[#b8141f]" : "ring-linea"}`}>
              <p className="text-2xl font-black text-noche">{n}</p>
              <p className="text-xs text-gris">{t}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-8">
          <section>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <Seccion>{delArea ? "Colegios" : "Tus grupos"}</Seccion>
              {delArea && (
                <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <a href={`${URL_NEXUS}/inscripcion`} target="_blank" rel="noreferrer" className="font-semibold text-rojo hover:underline">
                    Formulario de inscripción ↗
                  </a>
                  {google?.hoja && (
                    <a href={google.hoja} target="_blank" rel="noreferrer" className="font-semibold text-rojo hover:underline">
                      Hoja de Google ↗
                    </a>
                  )}
                </span>
              )}
            </div>
            {colegios.size === 0 ? (
              <Tarjeta className="text-center text-sm text-gris">
                {jefe ? "Todavía no hay cursos modulares. Crea el primero en el panel de la derecha: su colegio aparecerá aquí y en el formulario." : "Todavía no hay grupos."}
              </Tarjeta>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                {[...colegios].map(([colegio, gs]) => {
                  const estudiantes = gs.reduce((a, g) => a + (enGrupo.get(g.id) ?? 0), 0);
                  const mentoresColegio = [...new Set(gs.flatMap((g) => mentoresDe(g).map((m) => m.nombre || m.email)))];
                  const talleres = talleresDe(colegio);
                  const niveles = gs.map((g) => g.nivel).filter(Boolean) as string[];
                  return (
                    <li key={colegio}>
                      <Link
                        href={rutaColegio(colegio)}
                        className="flex h-full flex-col rounded-2xl bg-white p-5 ring-1 ring-linea transition hover:-translate-y-0.5 hover:ring-[#44ae97]"
                      >
                        <p className="text-[11px] font-bold uppercase tracking-wide text-[#2f8a76]">Colegio</p>
                        <p className="mt-1 text-lg font-bold leading-snug text-noche">{colegio}</p>
                        <p className="mt-2 text-sm text-gris">
                          {gs.length} {delArea ? (gs.length === 1 ? "curso modular" : "cursos modulares") : gs.length === 1 ? "grupo" : "grupos"} · {estudiantes}{" "}
                          {estudiantes === 1 ? "estudiante" : "estudiantes"}
                          {delArea && talleres > 0 && ` · ${talleres} ${talleres === 1 ? "taller" : "talleres"}`}
                        </p>
                        {niveles.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {NIVELES.filter((n) => niveles.includes(n.clave)).map((n) => (
                              <span key={n.clave} className="rounded-full bg-[#e8f5f1] px-2.5 py-0.5 text-[11px] font-semibold text-[#2f8a76]">
                                {n.nombre}
                              </span>
                            ))}
                          </div>
                        )}
                        <p className="mt-auto pt-4 text-xs text-gris">
                          {mentoresColegio.length ? `Mentores: ${mentoresColegio.join(", ")}` : "Sin mentores asignados"}
                        </p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {delArea && (
            <section>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <Seccion>Por ubicar en un curso modular ({porUbicar.length})</Seccion>
                {jefe && porUbicar.length > 0 && (
                  <BotonAccion accion={ubicarPendientes} variante="secundario">
                    Ubicar a quienes esperan
                  </BotonAccion>
                )}
              </div>
              {porUbicar.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-gris">Todos los inscritos a cursos modulares tienen grupo.</p>
              ) : (
                <ul className="divide-y divide-linea overflow-hidden rounded-2xl bg-white ring-1 ring-linea">
                  {porUbicar.map((i) => {
                    const anios = edad(i.est_fecha_nacimiento);
                    return (
                      <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <Link href={`/academy/estudiantes/${i.id}`} className="min-w-0 hover:underline">
                          <p className="font-semibold text-noche">
                            {i.est_nombres} {i.est_apellidos}
                            {anios != null && <span className="font-normal text-gris"> · {anios} años</span>}
                          </p>
                          <p className="text-sm text-gris">
                            {i.est_colegio} · {i.est_curso}
                          </p>
                        </Link>
                        <span className="flex flex-wrap items-center gap-3 text-sm">
                          <a href={enlaceWhatsapp(i.tut_celular)} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 hover:underline">
                            WhatsApp {i.tut_celular}
                          </a>
                          <Link href={`/academy/estudiantes/${i.id}`} className="font-semibold text-rojo hover:underline">
                            {jefe ? "Asignar grupo →" : "Ver perfil →"}
                          </Link>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </div>

        {jefe && (
          <Tarjeta className="h-fit">
            <h2 className="titulo-astra mb-1 text-sm tracking-wide">Nuevo curso modular</h2>
            <p className="mb-4 text-xs text-gris">Un curso modular es un grupo de un colegio (por ejemplo, 3° y 4° de primaria) con su horario y sus mentores. Los talleres se crean en la pestaña Talleres.</p>
            <Formulario accion={crearGrupo} className="space-y-4">
              <CamposGrupo
                tipo="modular"
                colegios={[...new Set(todos.map((g) => g.colegio.trim()).filter(Boolean))]}
                mentores={(mentores ?? []) as { id: string; nombre: string; email: string }[]}
                iniciativas={(iniciativas ?? []) as { id: string; nombre: string; tipo: string }[]}
              />
              <Boton className="w-full">Crear curso modular</Boton>
            </Formulario>
          </Tarjeta>
        )}
      </div>
    </div>
  );
}
