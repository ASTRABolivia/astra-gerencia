import Link from "next/link";
import { CamposGrupo } from "@/components/academy/campos-grupo";
import { TarjetaGrupo } from "@/components/academy/tarjeta-grupo";
import { Boton, BotonAccion, Formulario } from "@/components/formulario";
import { Seccion, Tarjeta } from "@/components/ui";
import { obtenerAcademy } from "@/lib/academy";
import { crearGrupo, ubicarPendientes } from "@/lib/acciones/academy";
import { SELECT_GRUPO, edad, enlaceWhatsapp, type Grupo, type Inscripcion } from "@/lib/academy-opciones";
import { fecha } from "@/lib/formato";
import { URL_NEXUS } from "@/lib/nexus-opciones";

type Taller = {
  id: string;
  nombre: string;
  estado: string;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  descripcion: string | null;
  evento: { id: string; titulo: string; fecha: string; fecha_fin: string | null; lugar: string | null; hora: string | null } | null;
};

/**
 * Academy → Talleres. Los talleres funcionan por edades y aceptan uno o varios cursos. Cada taller del área
 * (los de «Tareas y talleres» y los eventos de tipo taller, como los Talleres de Verano de OAS) muestra sus grupos.
 */
export default async function TalleresAcademy({ searchParams }: { searchParams: Promise<{ taller?: string }> }) {
  const { taller: elegido } = await searchParams;
  const { supabase, academy, delArea, jefe, perfil } = await obtenerAcademy();
  const [{ data: gruposData }, { data: inscritosData }, { data: porUbicarData }, { data: talleresData }, { data: mentores }] = await Promise.all([
    supabase.from("ac_grupos").select(SELECT_GRUPO).order("inicio", { nullsFirst: false }).order("colegio"),
    supabase.from("ac_inscripciones").select("grupo_id, estado").not("grupo_id", "is", null).in("estado", ["asignada", "confirmada"]),
    delArea
      ? supabase.from("ac_inscripciones").select("*").eq("modalidad", "presencial").eq("oferta", "taller").in("estado", ["nueva", "espera"]).order("creado_en")
      : Promise.resolve({ data: [] }),
    supabase
      .from("iniciativas")
      .select("id, nombre, estado, fecha_inicio, fecha_fin, descripcion, evento:eventos(id, titulo, fecha, fecha_fin, lugar, hora)")
      .eq("area_id", academy.id)
      .eq("tipo", "taller")
      .order("fecha_inicio", { ascending: false, nullsFirst: false }),
    jefe ? supabase.from("perfiles").select("id, nombre, email").eq("activo", true).order("nombre") : Promise.resolve({ data: [] }),
  ]);
  const todos = (gruposData ?? []) as unknown as Grupo[];
  const grupos = todos.filter((g) => g.tipo === "taller");
  const lista = (inscritosData ?? []) as { grupo_id: string; estado: string }[];
  const porUbicar = (porUbicarData ?? []) as Inscripcion[];
  const inscritos = (id: string) => lista.filter((x) => x.grupo_id === id).length;
  const confirmados = (id: string) => lista.filter((x) => x.grupo_id === id && x.estado === "confirmada").length;
  // Talleres activos y los terminados que todavía tienen grupos.
  const talleres = ((talleresData ?? []) as unknown as Taller[]).filter((t) => t.estado === "activa" || grupos.some((g) => g.iniciativa_id === t.id));
  const sueltos = grupos.filter((g) => !g.iniciativa_id || !talleres.some((t) => t.id === g.iniciativa_id));
  const enTalleres = grupos.reduce((a, g) => a + inscritos(g.id), 0);

  const tarjetas = (gs: Grupo[]) => (
    <ul className="grid gap-4 md:grid-cols-2">
      {gs.map((g) => (
        <li key={g.id}>
          <TarjetaGrupo grupo={g} inscritos={inscritos(g.id)} confirmados={confirmados(g.id)} yo={perfil.id} conColegio />
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-8">
      {delArea && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(
            [
              [talleres.length, "Talleres"],
              [grupos.length, "Grupos de taller"],
              [enTalleres, "Estudiantes en talleres"],
              [porUbicar.length, "Por ubicar en un taller"],
            ] as const
          ).map(([n, t]) => (
            <div key={t} className={`rounded-2xl bg-white p-4 ring-1 ${t === "Por ubicar en un taller" && n > 0 ? "ring-[#b8141f]" : "ring-linea"}`}>
              <p className="text-2xl font-black text-noche">{n}</p>
              <p className="text-xs text-gris">{t}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Seccion>Talleres</Seccion>
            <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <a href={`${URL_NEXUS}/inscripcion`} target="_blank" rel="noreferrer" className="font-semibold text-rojo hover:underline">
                Formulario de inscripción ↗
              </a>
              <Link href="/academy/eventos" className="font-semibold text-rojo hover:underline" title="Un evento de tipo «Taller» aparece aquí solo">
                + Nuevo taller (como evento)
              </Link>
            </span>
          </div>

          {talleres.length === 0 && sueltos.length === 0 && (
            <Tarjeta className="text-center text-sm text-gris">
              Todavía no hay talleres. Carga un evento de tipo «Taller» en la pestaña Eventos: aparece aquí solo, sin crearlo otra vez.
            </Tarjeta>
          )}

          {talleres.map((t) => {
            const gs = grupos.filter((g) => g.iniciativa_id === t.id);
            const desde = t.evento?.fecha ?? t.fecha_inicio;
            const hasta = t.evento?.fecha_fin ?? t.fecha_fin;
            const lugar = t.evento?.lugar || t.descripcion;
            return (
              <section key={t.id} id={`t-${t.id}`} className={`scroll-mt-24 rounded-3xl p-5 ring-1 ${elegido === t.id ? "bg-[#e8f5f1] ring-[#44ae97]" : "bg-fondo ring-linea"}`}>
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#9a5a12]">
                      Taller{t.evento ? " · evento de Academy" : ""}
                      {t.estado === "terminada" && " · terminado"}
                    </p>
                    <h3 className="mt-1 text-xl font-bold leading-snug text-noche">{t.evento?.titulo ?? t.nombre}</h3>
                    {t.evento && t.evento.titulo.trim().toLowerCase() !== t.nombre.trim().toLowerCase() && (
                      <p className="text-xs text-gris">En «Tareas y talleres»: {t.nombre}</p>
                    )}
                    <p className="mt-1 text-sm text-gris">
                      {[desde && (hasta && hasta !== desde ? `${fecha(desde)} – ${fecha(hasta)}` : fecha(desde)), lugar].filter(Boolean).join(" · ") || "Sin fechas"}
                      {" · "}
                      {gs.length} {gs.length === 1 ? "grupo" : "grupos"} · {gs.reduce((a, g) => a + inscritos(g.id), 0)} estudiantes
                    </p>
                  </div>
                  <span className="flex flex-wrap gap-3 text-sm">
                    <Link href={`/academy/tareas?iniciativa=${t.id}`} className="font-semibold text-gris hover:underline">
                      Sus tareas
                    </Link>
                    {jefe && (
                      <Link href={`/academy/grupos/nuevo?tipo=taller&taller=${t.id}`} className="font-semibold text-rojo hover:underline">
                        + Grupo para este taller
                      </Link>
                    )}
                  </span>
                </div>
                {gs.length ? tarjetas(gs) : <p className="text-sm text-gris">Todavía no tiene grupos{jefe ? ": crea el primero con «+ Grupo para este taller»." : "."}</p>}
              </section>
            );
          })}

          {sueltos.length > 0 && (
            <section>
              <Seccion className="mb-4">{talleres.length ? "Otros grupos de taller" : "Grupos de taller"}</Seccion>
              {tarjetas(sueltos)}
            </section>
          )}

          {delArea && (
            <section>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <Seccion>Por ubicar en un taller ({porUbicar.length})</Seccion>
                {jefe && porUbicar.length > 0 && (
                  <BotonAccion accion={ubicarPendientes} variante="secundario">
                    Ubicar a quienes esperan
                  </BotonAccion>
                )}
              </div>
              {porUbicar.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-gris">Todos los inscritos a talleres tienen grupo.</p>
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
            <h2 className="titulo-astra mb-1 text-sm tracking-wide">Nuevo grupo de taller</h2>
            <p className="mb-4 text-xs text-gris">
              Elige el taller, los cursos que acepta (uno o varios), las edades, el horario y cuántos mentores tiene. Puede ser en un colegio o abierto a
              estudiantes de cualquier colegio.
            </p>
            <Formulario accion={crearGrupo} className="space-y-4">
              <CamposGrupo
                key={elegido ?? ""}
                tipo="taller"
                iniciativaInicial={elegido ?? ""}
                colegios={[...new Set(todos.map((g) => g.colegio.trim()).filter(Boolean))]}
                mentores={(mentores ?? []) as { id: string; nombre: string; email: string }[]}
                iniciativas={talleres.filter((t) => t.estado === "activa").map((t) => ({ id: t.id, nombre: t.evento?.titulo ?? t.nombre, tipo: "taller" }))}
              />
              <Boton className="w-full">Crear grupo de taller</Boton>
            </Formulario>
          </Tarjeta>
        )}
      </div>
    </div>
  );
}
