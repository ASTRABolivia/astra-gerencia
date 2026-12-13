import Link from "next/link";
import { after } from "next/server";
import { Boton, BotonAccion, Formulario } from "@/components/formulario";
import { Tarjeta, campo } from "@/components/ui";
import { obtenerAcademy } from "@/lib/academy";
import { cambiarEstadoInscripcion, guardarNotas, moverInscripcion, ubicarPendientes } from "@/lib/acciones/academy";
import { ESTADOS_INSCRIPCION, SELECT_GRUPO, edad, enlaceWhatsapp, estadoInscripcion, textoGrupo, tituloGrupo, type Grupo, type Inscripcion } from "@/lib/academy-opciones";
import { fechaHora } from "@/lib/formato";
import { URL_NEXUS } from "@/lib/nexus-opciones";
import { estadoGoogle, respaldarAcademy } from "@/lib/google";
import { redirect } from "next/navigation";

type Busqueda = { ver?: string; estado?: string; colegio?: string; q?: string };

/** Bandeja de inscripciones: lo que llega del formulario de ASTRA Academy (astrabolivia.org/academy/inscripcion). */
export default async function Inscripciones({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { supabase, delArea, jefe } = await obtenerAcademy();
  if (!delArea) redirect("/academy/grupos");
  const b = await searchParams;
  const virtual = b.ver === "virtual";
  const q = (b.q ?? "").trim().slice(0, 60);

  let consulta = supabase
    .from("ac_inscripciones")
    .select("*")
    .eq("modalidad", virtual ? "virtual" : "presencial")
    .order("creado_en", { ascending: false })
    .limit(300);
  if (b.estado) consulta = consulta.eq("estado", b.estado);
  if (b.colegio) consulta = consulta.eq("est_colegio", b.colegio);
  if (q) {
    const limpio = q.replace(/[%_,().*]/g, " ");
    consulta = consulta.or(`est_nombres.ilike.%${limpio}%,est_apellidos.ilike.%${limpio}%,tut_nombre.ilike.%${limpio}%,tut_celular.ilike.%${limpio}%,est_colegio.ilike.%${limpio}%`);
  }
  const [{ data }, { data: gruposData }, { data: conteoData }, google] = await Promise.all([
    consulta,
    supabase.from("ac_grupos").select(SELECT_GRUPO).order("colegio").order("nivel"),
    supabase.from("ac_inscripciones").select("estado, est_colegio").eq("modalidad", "presencial"),
    estadoGoogle(),
  ]);
  const inscripciones = (data ?? []) as Inscripcion[];
  const grupos = (gruposData ?? []) as unknown as Grupo[];
  const porId = new Map(grupos.map((g) => [g.id, g]));
  const conteo = (conteoData ?? []) as { estado: string; est_colegio: string }[];
  const colegios = [...new Set(conteo.map((c) => c.est_colegio).filter(Boolean))].sort();
  const cuantos = (e: string) => conteo.filter((c) => c.estado === e).length;

  // Si hubo cambios desde el último respaldo, se copian a la hoja de Google sin hacer esperar a la página.
  after(() => respaldarAcademy().then(() => undefined));

  const filtro = (cambios: Busqueda) => {
    const p = new URLSearchParams(Object.entries({ ...b, ...cambios }).filter(([, v]) => v) as [string, string][]);
    return `/academy${p.size ? `?${p}` : ""}`;
  };
  const chip = (activo: boolean) =>
    `whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 transition ${activo ? "bg-noche text-white ring-noche" : "bg-white text-noche ring-linea hover:bg-fondo"}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={filtro({ ver: undefined, estado: undefined })} className={chip(!virtual)}>Presenciales</Link>
        <Link href={filtro({ ver: "virtual", estado: undefined, colegio: undefined })} className={chip(virtual)}>Virtuales (cursos en línea)</Link>
        <span className="mx-1 h-5 w-px bg-linea" />
        <a href={`/gerencia/academy/exportar?ver=${virtual ? "virtual" : "presencial"}`} className="text-sm font-semibold text-rojo hover:underline">Descargar para Excel</a>
        {google?.hoja && (
          <a href={google.hoja} target="_blank" rel="noreferrer" className="text-sm font-semibold text-rojo hover:underline">
            Hoja de Google ↗
          </a>
        )}
        <a href={`${URL_NEXUS}/inscripcion`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-rojo hover:underline">
          Formulario de inscripción ↗
        </a>
      </div>

      {!virtual && (
        <div className="grid gap-3 sm:grid-cols-4">
          {(["nueva", "espera", "asignada", "confirmada"] as const).map((e) => (
            <Link key={e} href={filtro({ estado: b.estado === e ? undefined : e })} className={`rounded-2xl bg-white p-4 ring-1 transition hover:ring-noche ${b.estado === e ? "ring-2 ring-noche" : "ring-linea"}`}>
              <p className="text-2xl font-black text-noche">{cuantos(e)}</p>
              <p className="text-xs text-gris">{estadoInscripcion(e).nombre}</p>
            </Link>
          ))}
        </div>
      )}

      <form className="flex flex-wrap items-end gap-2" action="/gerencia/academy">
        {virtual && <input type="hidden" name="ver" value="virtual" />}
        <input name="q" defaultValue={q} placeholder="Buscar por nombre, colegio o celular" className={`${campo} !mt-0 max-w-xs`} />
        {!virtual && (
          <>
            <select name="colegio" defaultValue={b.colegio ?? ""} className={`${campo} !mt-0 max-w-[14rem]`}>
              <option value="">Todos los colegios</option>
              {colegios.map((c) => <option key={c}>{c}</option>)}
            </select>
            <select name="estado" defaultValue={b.estado ?? ""} className={`${campo} !mt-0 max-w-[14rem]`}>
              <option value="">Todos los estados</option>
              {ESTADOS_INSCRIPCION.map((e) => <option key={e.clave} value={e.clave}>{e.nombre}</option>)}
            </select>
          </>
        )}
        <button className="min-h-10 rounded-full bg-noche px-4 text-sm font-semibold text-white">Filtrar</button>
        {jefe && !virtual && cuantos("espera") + cuantos("nueva") > 0 && (
          <BotonAccion accion={ubicarPendientes} variante="secundario" className="ml-auto">Ubicar a quienes esperan</BotonAccion>
        )}
      </form>

      {inscripciones.length === 0 ? (
        <Tarjeta className="text-center text-sm text-gris">
          {q || b.estado || b.colegio ? "Nadie coincide con ese filtro." : "Todavía no llegan inscripciones. Comparte el formulario de inscripción."}
        </Tarjeta>
      ) : (
        <ul className="space-y-3">
          {inscripciones.map((i) => {
            const g = i.grupo_id ? porId.get(i.grupo_id) : undefined;
            const est = estadoInscripcion(i.estado);
            const anios = edad(i.est_fecha_nacimiento);
            const contacto = i.es_adulto ? `${i.est_nombres} (se inscribió solo/a)` : `${i.tut_nombre}${i.tut_parentesco ? ` · ${i.tut_parentesco}` : ""}`;
            const saludo = `Hola${i.es_adulto ? ` ${i.est_nombres}` : i.tut_nombre ? ` ${i.tut_nombre.split(" ")[0]}` : ""}, te escribimos de ASTRA Academy por la inscripción${i.es_adulto ? "" : ` de ${i.est_nombres}`}${g ? ` al grupo ${tituloGrupo(g)} (${textoGrupo(g)})` : ""}.`;
            return (
              <li key={i.id} className="rounded-2xl bg-white p-5 ring-1 ring-linea">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-base font-bold text-noche">
                      {i.est_nombres} {i.est_apellidos}
                      {anios != null && <span className="font-normal text-gris"> · {anios} años</span>}
                    </p>
                    <p className="text-sm text-gris">{[i.est_colegio, i.est_curso, i.est_ciudad].filter(Boolean).join(" · ") || "—"}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!virtual && <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${est.clase}`}>{est.nombre}</span>}
                    <span className="text-xs text-gris">{fechaHora(i.creado_en)}</span>
                  </div>
                </div>

                <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-gris">Contacto</p>
                    <p className="text-noche">{contacto}</p>
                    <p className="flex flex-wrap gap-x-3">
                      <a href={enlaceWhatsapp(i.tut_celular, saludo)} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 hover:underline">
                        WhatsApp {i.tut_celular}
                      </a>
                      {i.tut_correo && <a href={`mailto:${i.tut_correo}`} className="text-rojo hover:underline">{i.tut_correo}</a>}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-gris">{virtual ? "Cuenta de cursos en línea" : "Colegio y grupo"}</p>
                    {virtual ? (
                      <p className="text-noche">{i.est_correo || "Con su cuenta del equipo"}</p>
                    ) : (
                      <>
                        <p className="text-noche">{i.est_colegio}{i.est_curso && ` · ${i.est_curso}`}</p>
                        <p className="text-gris">{g ? `${textoGrupo(g)}${g.mentor ? ` · Mentor: ${g.mentor.nombre || g.mentor.email}` : " · Sin mentor"}` : "Sin grupo todavía"}</p>
                      </>
                    )}
                  </div>
                </div>

                {(i.salud || i.como_nos_conocio || !virtual) && (
                  <p className="mt-3 flex flex-wrap gap-2 text-xs">
                    {i.salud && <span className="rounded-full bg-[#f7e3e1] px-2.5 py-1 text-[#8a2a24]">Salud: {i.salud}</span>}
                    {!virtual && <span className="rounded-full bg-fondo px-2.5 py-1 text-gris">{i.autoriza_fotos ? "Autoriza fotos" : "No autoriza fotos"}</span>}
                    {i.como_nos_conocio && <span className="rounded-full bg-fondo px-2.5 py-1 text-gris">Nos conoció por: {i.como_nos_conocio}</span>}
                  </p>
                )}

                <details className="mt-3 group">
                  <summary className="cursor-pointer text-sm font-semibold text-rojo">{jefe && !virtual ? "Gestionar" : "Notas"}{i.notas && " · tiene notas"}</summary>
                  <div className="mt-3 grid gap-4 lg:grid-cols-2">
                    {jefe && !virtual && (
                      <div className="space-y-3">
                        <Formulario accion={moverInscripcion.bind(null, i.id)} className="flex flex-wrap items-end gap-2">
                          <label className="min-w-0 flex-1 text-xs font-medium text-noche">
                            Grupo
                            <select name="grupo_id" defaultValue={i.grupo_id ?? ""} className={campo}>
                              <option value="">Sin grupo (en espera)</option>
                              {grupos.map((x) => (
                                <option key={x.id} value={x.id}>{tituloGrupo(x)} · {textoGrupo(x)}</option>
                              ))}
                            </select>
                          </label>
                          <Boton variante="secundario" className="text-xs">Cambiar</Boton>
                        </Formulario>
                        <div className="flex flex-wrap gap-2">
                          {i.estado !== "confirmada" && i.grupo_id && <BotonAccion accion={cambiarEstadoInscripcion.bind(null, i.id, "confirmada")}>Confirmar</BotonAccion>}
                          {i.estado === "confirmada" && <BotonAccion accion={cambiarEstadoInscripcion.bind(null, i.id, "asignada")} variante="secundario">Volver a «por confirmar»</BotonAccion>}
                          {i.estado !== "baja" ? (
                            <BotonAccion accion={cambiarEstadoInscripcion.bind(null, i.id, "baja")} variante="peligro">Dar de baja</BotonAccion>
                          ) : (
                            <BotonAccion accion={cambiarEstadoInscripcion.bind(null, i.id, i.grupo_id ? "asignada" : "espera")} variante="secundario">Reactivar</BotonAccion>
                          )}
                        </div>
                      </div>
                    )}
                    <Formulario accion={guardarNotas.bind(null, i.id)} className="space-y-2">
                      <label className="block text-xs font-medium text-noche">
                        Notas del equipo
                        <textarea name="notas" rows={2} defaultValue={i.notas} maxLength={1000} className={campo} />
                      </label>
                      <Boton variante="secundario" className="text-xs">Guardar nota</Boton>
                    </Formulario>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
