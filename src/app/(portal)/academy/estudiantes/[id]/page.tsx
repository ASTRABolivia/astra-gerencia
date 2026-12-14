import Link from "next/link";
import { notFound } from "next/navigation";
import { Boton, BotonAccion, BotonConfirmar, Formulario } from "@/components/formulario";
import { Avatar, Seccion, Tarjeta, campo, etiqueta } from "@/components/ui";
import { AvatarEstudiante } from "@/components/academy/avatar-estudiante";
import { FotoEstudiante } from "@/components/academy/foto-estudiante";
import { fotosDe, obtenerAcademy } from "@/lib/academy";
import { borrarNota, cambiarEstadoInscripcion, crearNota, editarEstudiante, editarNota, guardarNotas, moverInscripcion } from "@/lib/acciones/academy";
import {
  SELECT_GRUPO,
  edad,
  enlaceWhatsapp,
  estadoInscripcion,
  textoGrupo,
  tituloGrupo,
  TIPOS_GRUPO,
  mentoresDe,
  nombreTipo,
  type Grupo,
  type Inscripcion,
} from "@/lib/academy-opciones";
import { fecha, fechaHora, hoy, nombreDe } from "@/lib/formato";

type Nota = {
  id: string;
  fecha: string;
  titulo: string;
  calificacion: number | null;
  comentario: string;
  autor_id: string | null;
  autor: { nombre: string; email: string } | null;
};

/** Perfil del estudiante: sus datos, los de su familia, su grupo y las notas que van dejando los mentores. */
export default async function PerfilEstudiante({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, jefe, perfil, delArea } = await obtenerAcademy();
  const { data } = await supabase.from("ac_inscripciones").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const e = data as Inscripcion;
  const [{ data: grupoData }, { data: notasData }, { data: gruposData }] = await Promise.all([
    e.grupo_id ? supabase.from("ac_grupos").select(SELECT_GRUPO).eq("id", e.grupo_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("ac_notas").select("*, autor:perfiles!ac_notas_autor_id_fkey(nombre, email)").eq("inscripcion_id", id).order("fecha", { ascending: false }).order("creado_en", { ascending: false }),
    jefe ? supabase.from("ac_grupos").select(SELECT_GRUPO).order("colegio").order("nivel") : Promise.resolve({ data: [] }),
  ]);
  const grupo = grupoData as unknown as Grupo | null;
  const fotos = await fotosDe(supabase, [e]);
  const notas = (notasData ?? []) as unknown as Nota[];
  const grupos = (gruposData ?? []) as unknown as Grupo[];
  const conNota = notas.filter((n) => n.calificacion != null);
  const promedio = conNota.length ? Math.round(conNota.reduce((t, n) => t + Number(n.calificacion), 0) / conNota.length) : null;
  const est = estadoInscripcion(e.estado);
  const anios = edad(e.est_fecha_nacimiento);
  const puedeEditarNota = (n: Nota) => jefe || n.autor_id === perfil.id;
  const dato = (titulo: string, valor: React.ReactNode) => (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-gris">{titulo}</dt>
      <dd className="mt-0.5 text-sm text-noche">{valor || "—"}</dd>
    </div>
  );
  const camposNota = (n?: Nota) => (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_130px_110px]">
      <label className={etiqueta}>
        Qué se evaluó
        <input name="titulo" required maxLength={120} defaultValue={n?.titulo} placeholder="Ej.: Lanzamiento del cohete de agua" className={campo} />
      </label>
      <label className={etiqueta}>
        Fecha
        <input name="fecha" type="date" defaultValue={n?.fecha ?? hoy()} className={campo} />
      </label>
      <label className={etiqueta}>
        Nota (0–100)
        <input name="calificacion" inputMode="decimal" maxLength={6} defaultValue={n?.calificacion ?? ""} placeholder="Opcional" className={campo} />
      </label>
      <label className={`${etiqueta} sm:col-span-3`}>
        Comentario
        <textarea name="comentario" rows={2} maxLength={2000} defaultValue={n?.comentario} placeholder="Cómo le fue, en qué mejorar…" className={campo} />
      </label>
    </div>
  );

  return (
    <div className="space-y-6">
      {grupo ? (
        <Link href={`/academy/grupos/${grupo.id}`} className="text-sm font-semibold text-rojo hover:underline">
          ← {tituloGrupo(grupo)}
        </Link>
      ) : (
        <Link href="/academy" className="text-sm font-semibold text-rojo hover:underline">
          ← Colegios
        </Link>
      )}

      <div className="flex flex-wrap items-center gap-5">
        <AvatarEstudiante id={e.id} nombre={e.est_nombres} foto={fotos[e.id]} tamano="lg" />
        <div className="min-w-0">
          <h2 className="titulo-astra text-3xl">
            {e.est_nombres} {e.est_apellidos}
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gris">
            {[anios != null && `${anios} años`, e.est_curso, e.est_colegio].filter(Boolean).join(" · ")}
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${est.clase}`}>{est.nombre}</span>
            {e.modalidad === "presencial" && (
              <span className="rounded-full bg-fondo px-2.5 py-0.5 text-xs font-semibold text-noche ring-1 ring-linea">{nombreTipo(e.oferta)}</span>
            )}
          </p>
          {jefe && (
            <div className="mt-2">
              <FotoEstudiante inscripcionId={e.id} tieneFoto={!!e.foto_path} />
            </div>
          )}
        </div>
        {jefe && e.estado === "asignada" && (
          <div className="ml-auto rounded-2xl bg-[#e8f5f1] p-4 ring-1 ring-[#44ae97]">
            <p className="mb-2 text-sm font-semibold text-noche">¿Está en el grupo?</p>
            <BotonAccion accion={cambiarEstadoInscripcion.bind(null, e.id, "confirmada")}>Confirmar en el grupo</BotonAccion>
            <p className="mt-2 max-w-[16rem] text-xs text-gris">A la familia le llegará un correo con sus datos y los de la clase.</p>
          </div>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          {/* Notas */}
          <Tarjeta>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <Seccion>Notas ({notas.length})</Seccion>
              {promedio != null && (
                <span className="rounded-full bg-[#e8f5f1] px-3 py-1 text-sm font-bold text-[#2f8a76]">Promedio: {promedio}</span>
              )}
            </div>
            <details className="mb-5 rounded-2xl bg-fondo p-4" open={notas.length === 0}>
              <summary className="cursor-pointer text-sm font-semibold text-noche">+ Nueva nota</summary>
              <Formulario accion={crearNota.bind(null, e.id)} className="mt-3 space-y-3">
                {camposNota()}
                <Boton>Guardar nota</Boton>
              </Formulario>
            </details>
            {notas.length === 0 ? (
              <p className="text-sm text-gris">Todavía no hay notas. El mentor del grupo las va anotando después de cada clase o actividad.</p>
            ) : (
              <ul className="divide-y divide-linea">
                {notas.map((n) => (
                  <li key={n.id} className="py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-noche">{n.titulo}</p>
                        <p className="text-xs text-gris">
                          {fecha(n.fecha)} · {n.autor ? nombreDe(n.autor) : "Alguien del equipo"}
                        </p>
                      </div>
                      {n.calificacion != null && (
                        <span className="rounded-xl bg-[#0c1225] px-3 py-1.5 text-lg font-black text-white">{Number(n.calificacion)}</span>
                      )}
                    </div>
                    {n.comentario && <p className="mt-2 whitespace-pre-line text-sm text-noche">{n.comentario}</p>}
                    {puedeEditarNota(n) && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs font-semibold text-rojo">Editar</summary>
                        <Formulario accion={editarNota.bind(null, n.id)} className="mt-3 space-y-3">
                          {camposNota(n)}
                          <Boton variante="secundario">Guardar cambios</Boton>
                        </Formulario>
                        <div className="mt-3">
                          <BotonConfirmar accion={borrarNota.bind(null, n.id)} pregunta={`¿Borrar la nota “${n.titulo}”?`}>
                            Borrar nota
                          </BotonConfirmar>
                        </div>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>

          {/* Datos */}
          <Tarjeta>
            <Seccion className="mb-4">Datos del estudiante</Seccion>
            <dl className="grid gap-4 sm:grid-cols-2">
              {dato("Fecha de nacimiento", e.est_fecha_nacimiento ? `${fecha(e.est_fecha_nacimiento)}${anios != null ? ` (${anios} años)` : ""}` : "")}
              {dato("Ciudad", e.est_ciudad)}
              {dato(e.es_adulto ? "Institución" : "Colegio", e.est_colegio)}
              {dato(e.es_adulto ? "Ocupación" : "Curso", e.est_curso)}
              {dato("Salud", e.salud ? <span className="text-[#8a2a24]">{e.salud}</span> : "")}
              {dato("Fotos y videos", e.autoriza_fotos ? "Sí autoriza" : "No autoriza")}
              {dato("Cómo nos conoció", e.como_nos_conocio)}
              {dato("Inscrito el", fechaHora(e.creado_en))}
            </dl>
          </Tarjeta>

          <Tarjeta>
            <Seccion className="mb-4">{e.es_adulto ? "Contacto" : "Mamá, papá o tutor"}</Seccion>
            <dl className="grid gap-4 sm:grid-cols-2">
              {!e.es_adulto && dato("Nombre", `${e.tut_nombre}${e.tut_parentesco ? ` (${e.tut_parentesco})` : ""}`)}
              {dato(
                "Celular (WhatsApp)",
                <a href={enlaceWhatsapp(e.tut_celular)} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 hover:underline">
                  {e.tut_celular}
                </a>,
              )}
              {dato("Correo", e.tut_correo ? <a href={`mailto:${e.tut_correo}`} className="text-rojo hover:underline">{e.tut_correo}</a> : "")}
            </dl>
          </Tarjeta>

          {jefe && (
            <details className="rounded-2xl bg-white p-5 ring-1 ring-linea">
              <summary className="cursor-pointer text-sm font-semibold text-noche">Corregir datos</summary>
              <Formulario accion={editarEstudiante.bind(null, e.id)} className="mt-4 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ["est_nombres", "Nombres", e.est_nombres],
                      ["est_apellidos", "Apellidos", e.est_apellidos],
                      ["est_colegio", "Colegio", e.est_colegio],
                      ["est_curso", "Curso", e.est_curso],
                      ["est_ciudad", "Ciudad", e.est_ciudad],
                      ["tut_nombre", "Mamá, papá o tutor", e.tut_nombre],
                      ["tut_parentesco", "Parentesco", e.tut_parentesco],
                      ["tut_celular", "Celular (WhatsApp)", e.tut_celular],
                      ["tut_correo", "Correo", e.tut_correo],
                    ] as const
                  ).map(([n, t, v]) => (
                    <label key={n} className={etiqueta}>
                      {t}
                      <input name={n} defaultValue={v} className={campo} />
                    </label>
                  ))}
                  <label className={etiqueta}>
                    Fecha de nacimiento
                    <input name="est_fecha_nacimiento" type="date" defaultValue={e.est_fecha_nacimiento ?? ""} className={campo} />
                  </label>
                  <label className={`${etiqueta} sm:col-span-2`}>
                    Salud
                    <textarea name="salud" rows={2} defaultValue={e.salud} className={campo} />
                  </label>
                  <label className="flex items-center gap-2 text-sm text-noche sm:col-span-2">
                    <input type="checkbox" name="autoriza_fotos" defaultChecked={e.autoriza_fotos} className="size-4 accent-noche" />
                    Autoriza fotos y videos
                  </label>
                </div>
                <Boton>Guardar datos</Boton>
              </Formulario>
            </details>
          )}
        </div>

        <div className="space-y-6">
          <Tarjeta>
            <Seccion className="mb-4">Grupo</Seccion>
            {grupo ? (
              <div className="space-y-2 text-sm">
                <Link href={`/academy/grupos/${grupo.id}`} className="font-semibold text-noche hover:underline">
                  {tituloGrupo(grupo)}
                </Link>
                <p className="text-gris">{textoGrupo(grupo)}</p>
                {mentoresDe(grupo).length ? (
                  mentoresDe(grupo).map((m) => (
                    <p key={m.id} className="flex items-center gap-2 text-noche">
                      <Avatar persona={m} /> Mentor: {nombreDe(m)}
                    </p>
                  ))
                ) : (
                  <p className="text-gris">Mentor: sin asignar</p>
                )}
              </div>
            ) : (
              <p className="text-sm text-gris">Todavía no tiene grupo.</p>
            )}
            {jefe && e.modalidad === "presencial" && (
              <div className="mt-5 space-y-3 border-t border-linea pt-4">
                <Formulario accion={moverInscripcion.bind(null, e.id)} className="space-y-2">
                  <label className={etiqueta}>
                    {grupo ? "Cambiar de grupo" : "Asignar grupo"}
                    <select name="grupo_id" defaultValue={e.grupo_id ?? ""} className={campo}>
                      <option value="">Sin grupo (en espera)</option>
                      {TIPOS_GRUPO.map((t) => (
                        <optgroup key={t.clave} label={t.plural}>
                          {grupos
                            .filter((x) => x.tipo === t.clave)
                            .map((x) => (
                              <option key={x.id} value={x.id}>
                                {tituloGrupo(x)} · {textoGrupo(x)}
                              </option>
                            ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <Boton variante="secundario" className="text-xs">
                    Guardar
                  </Boton>
                </Formulario>
                <div className="flex flex-wrap gap-2">
                  {e.estado !== "confirmada" && e.grupo_id && <BotonAccion accion={cambiarEstadoInscripcion.bind(null, e.id, "confirmada")}>Confirmar</BotonAccion>}
                  {e.estado === "confirmada" && (
                    <BotonAccion accion={cambiarEstadoInscripcion.bind(null, e.id, "asignada")} variante="secundario">
                      Volver a «por confirmar»
                    </BotonAccion>
                  )}
                  {e.estado !== "baja" ? (
                    <BotonAccion accion={cambiarEstadoInscripcion.bind(null, e.id, "baja")} variante="peligro">
                      Dar de baja
                    </BotonAccion>
                  ) : (
                    <BotonAccion accion={cambiarEstadoInscripcion.bind(null, e.id, e.grupo_id ? "asignada" : "espera")} variante="secundario">
                      Reactivar
                    </BotonAccion>
                  )}
                </div>
              </div>
            )}
          </Tarjeta>

          {(delArea || (grupo && mentoresDe(grupo).some((m) => m.id === perfil.id))) && (
            <Tarjeta>
              <Seccion className="mb-3">Observaciones del equipo</Seccion>
              <Formulario accion={guardarNotas.bind(null, e.id)} className="space-y-2">
                <textarea name="notas" rows={4} defaultValue={e.notas} maxLength={1000} placeholder="Datos útiles para el equipo (no se ve en la hoja de notas)" className={campo} />
                <Boton variante="secundario" className="text-xs">
                  Guardar
                </Boton>
              </Formulario>
            </Tarjeta>
          )}
        </div>
      </div>
    </div>
  );
}
