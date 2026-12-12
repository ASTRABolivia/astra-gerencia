import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { PestanasArea } from "@/components/pestanas-area";
import { PresupuestoArea } from "@/components/finanzas/presupuesto-area";
import { Avatar, ListaTareas, Seccion, Tarjeta, Titulo, botonPrincipal, campo, etiqueta } from "@/components/ui";
import { borrarIniciativa, crearIniciativa, editarIniciativa } from "@/lib/acciones/iniciativas";
import { TIPOS_INICIATIVA, iniciativasDeArea, textoTipoIniciativa, type Iniciativa } from "@/lib/contexto-tarea";
import { esJefeDe, estaEnArea, fecha, nombreDe } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { SELECT_TAREA, type Area, type PersonaResumen, type RolArea, type Tarea } from "@/lib/tipos";

/** Vista general de un área (mientras no tenga herramientas propias, como ARL). */
export default async function AreaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ iniciativa?: string; terminadas?: string }>;
}) {
  const { id } = await params;
  const { iniciativa: filtro, terminadas } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, perfil } = await obtenerSesion();

  const { data: areaData } = await supabase.from("areas").select("*").eq("id", id).maybeSingle();
  const area = areaData as Area | null;
  if (!area) notFound();
  if (area.clave === "arl") redirect("/arl");
  if (area.clave === "finanzas") redirect("/finanzas");
  if (area.clave === "marketing") redirect("/marketing");
  if (!estaEnArea(perfil, area.id)) redirect("/");

  const [{ data: tareasData }, { data: equipoData }, { data: iniData }] = await Promise.all([
    supabase.from("tareas").select(SELECT_TAREA).eq("area_id", id).order("fecha_entrega", { ascending: true, nullsFirst: false }),
    supabase.from("miembros_area").select("rol_area, persona:perfiles!inner(id, nombre, email, activo)").eq("area_id", id).eq("persona.activo", true),
    supabase.from("iniciativas").select("*").eq("area_id", id).order("estado").order("fecha_inicio", { ascending: false, nullsFirst: false }),
  ]);
  const iniciativas = (iniData ?? []) as Iniciativa[];
  const textos = iniciativasDeArea(area.clave);
  const tipos = TIPOS_INICIATIVA.filter((t) => textos.tipos.includes(t.valor));
  const elegida = iniciativas.find((i) => i.id === filtro) ?? null;
  const visibles = iniciativas.filter((i) => i.estado === "activa" || terminadas === "1" || i.id === elegida?.id);
  const tareas = (tareasData ?? []) as unknown as Tarea[];
  const equipo = ((equipoData ?? []) as unknown as { rol_area: RolArea; persona: PersonaResumen }[]).sort(
    (a, b) => Number(b.rol_area === "jefe") - Number(a.rol_area === "jefe") || nombreDe(a.persona).localeCompare(nombreDe(b.persona)),
  );
  const jefe = esJefeDe(perfil, area.id);
  const delFiltro = elegida ? tareas.filter((t) => t.iniciativa_id === elegida.id) : tareas;
  const abiertas = delFiltro.filter((t) => t.estado !== "completada");
  const activasDe = (iid: string) => tareas.filter((t) => t.iniciativa_id === iid && t.estado !== "completada").length;
  const camposIniciativa = (i?: Iniciativa) => (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        {tipos.length > 1 && (
          <label className="block sm:col-span-2">
            <span className={etiqueta}>Tipo</span>
            <select name="tipo" defaultValue={i?.tipo ?? tipos[0].valor} className={campo}>
              {tipos.map((t) => <option key={t.valor} value={t.valor}>{t.texto}</option>)}
            </select>
          </label>
        )}
        {tipos.length === 1 && <input type="hidden" name="tipo" value={tipos[0].valor} />}
        <label className="block sm:col-span-2">
          <span className={etiqueta}>Nombre</span>
          <input name="nombre" required maxLength={120} defaultValue={i?.nombre} className={campo} />
        </label>
        <label className="block">
          <span className={etiqueta}>Inicio</span>
          <input type="date" name="fecha_inicio" defaultValue={i?.fecha_inicio ?? ""} className={campo} />
        </label>
        <label className="block">
          <span className={etiqueta}>Fin</span>
          <input type="date" name="fecha_fin" defaultValue={i?.fecha_fin ?? ""} className={campo} />
        </label>
        <label className="block sm:col-span-2">
          <span className={etiqueta}>Descripción (opcional)</span>
          <textarea name="descripcion" rows={2} defaultValue={i?.descripcion ?? ""} className={campo} />
        </label>
      </div>
    </>
  );

  return (
    <>
      <Titulo
        subtitulo={area.descripcion ?? (jefe ? "Tareas del área" : "Tus tareas en esta área")}
        accion={
          jefe && (
            <Link href={`/tareas/nueva?area=${area.id}`} className={botonPrincipal}>
              + Nueva tarea
            </Link>
          )
        }
      >
        {area.nombre}
      </Titulo>
      <PestanasArea areaId={area.id} activa="resumen" academy={area.clave === "academy"} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          {/* Campañas / talleres y cursos del área */}
          {(iniciativas.length > 0 || jefe) && (
            <section className="mb-8">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <Seccion>{textos.titulo}</Seccion>
                {iniciativas.some((i) => i.estado === "terminada") && (
                  <Link href={terminadas === "1" ? `/area/${area.id}` : `/area/${area.id}?terminadas=1`} className="text-xs font-semibold text-rojo hover:underline">
                    {terminadas === "1" ? "Ocultar terminadas" : "Ver también las terminadas"}
                  </Link>
                )}
              </div>
              {visibles.length === 0 && (
                <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-gris">
                  Aún no hay {textos.titulo.toLowerCase()}. {jefe && "Crea la primera en el panel de la derecha."}
                </p>
              )}
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {visibles.map((i) => {
                  const activa = elegida?.id === i.id;
                  const n = activasDe(i.id);
                  return (
                    <li key={i.id}>
                      <Link
                        href={activa ? `/area/${area.id}` : `/area/${area.id}?iniciativa=${i.id}`}
                        className={`block h-full rounded-2xl p-4 ring-1 transition ${activa ? "bg-noche text-white ring-noche" : "bg-white ring-linea hover:ring-noche"}`}
                      >
                        <p className={`text-[11px] font-bold uppercase tracking-wide ${activa ? "text-dorado" : "text-rojo"}`}>
                          {textoTipoIniciativa(i.tipo)}{i.estado === "terminada" && " · terminada"}
                        </p>
                        <p className={`mt-1 font-semibold leading-snug ${activa ? "text-white" : "text-noche"}`}>{i.nombre}</p>
                        {(i.fecha_inicio || i.fecha_fin) && (
                          <p className={`mt-1 text-xs ${activa ? "text-slate-300" : "text-gris"}`}>
                            {i.fecha_inicio ? fecha(i.fecha_inicio) : "…"} – {i.fecha_fin ? fecha(i.fecha_fin) : "…"}
                          </p>
                        )}
                        <p className={`mt-2 text-xs font-medium ${activa ? "text-white" : "text-noche"}`}>
                          {n > 0 ? `${n} tarea${n === 1 ? "" : "s"} activa${n === 1 ? "" : "s"}` : "Sin tareas activas"}
                        </p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <Seccion>
              {elegida ? `Tareas de “${elegida.nombre}” (${abiertas.length})` : jefe ? `Tareas abiertas (${abiertas.length})` : `Tus tareas abiertas (${abiertas.length})`}
            </Seccion>
            {elegida && (
              <span className="flex items-center gap-3">
                {jefe && (
                  <Link href={`/tareas/nueva?area=${area.id}&iniciativa=${elegida.id}`} className="text-xs font-semibold text-rojo hover:underline">
                    + Tarea para “{elegida.nombre}”
                  </Link>
                )}
                <Link href={`/area/${area.id}`} className="text-xs font-semibold text-gris hover:underline">Ver todas</Link>
              </span>
            )}
          </div>
          <ListaTareas tareas={abiertas} contexto={!elegida} vacio={elegida ? "No hay tareas abiertas en esta selección." : "No hay tareas abiertas en esta área."} />

          {elegida && jefe && (
            <details className="mt-6 rounded-2xl bg-white p-5 ring-1 ring-linea">
              <summary className="cursor-pointer text-sm font-semibold text-noche">Editar “{elegida.nombre}”</summary>
              <Formulario accion={editarIniciativa.bind(null, elegida.id)} className="mt-4 space-y-3">
                {camposIniciativa(elegida)}
                <label className="flex items-center gap-2 text-sm text-noche">
                  <input type="checkbox" name="estado" value="terminada" defaultChecked={elegida.estado === "terminada"} className="size-4 accent-rojo" />
                  Marcar como terminada
                </label>
                <Boton>Guardar cambios</Boton>
              </Formulario>
              <div className="mt-4 border-t border-linea pt-4">
                <BotonConfirmar accion={borrarIniciativa.bind(null, elegida.id)} pregunta={`¿Borrar “${elegida.nombre}”? Sus tareas se conservan.`}>
                  Borrar
                </BotonConfirmar>
              </div>
            </details>
          )}
        </div>
        <div className="space-y-6">
          {jefe && <PresupuestoArea supabase={supabase} areaId={area.id} />}
          <Tarjeta>
            <Seccion className="mb-4">Equipo</Seccion>
            {equipo.length === 0 && <p className="text-sm text-gris">Aún no hay personas en esta área.</p>}
            <ul className="space-y-3">
              {equipo.map((m) => (
                <li key={m.persona.id} className="flex items-center gap-3">
                  <Avatar persona={m.persona} />
                  <span className="min-w-0 flex-1 truncate text-sm text-noche">{nombreDe(m.persona)}</span>
                  <span className="text-xs font-medium text-rojo">{m.rol_area === "jefe" ? "Jefe" : "Miembro"}</span>
                </li>
              ))}
            </ul>
          </Tarjeta>
          {jefe && (
            <Tarjeta>
              <Seccion className="mb-4">{textos.nuevo}</Seccion>
              <Formulario accion={crearIniciativa.bind(null, area.id)} className="space-y-3">
                {camposIniciativa()}
                <Boton>Crear</Boton>
              </Formulario>
            </Tarjeta>
          )}
        </div>
      </div>
    </>
  );
}
