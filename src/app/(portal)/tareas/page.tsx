import Link from "next/link";
import { Avatar, Barra, ListaTareas, Seccion, Titulo, botonPrincipal, campo } from "@/components/ui";
import { ESTADOS, estaVencida, hoy, nombreDe, puedeCrearTareas } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { SELECT_TAREA, type Area, type PersonaResumen, type Tarea } from "@/lib/tipos";

type Filtros = { ver?: string; area?: string; estado?: string; responsable?: string; q?: string };

export default async function TareasPage({ searchParams }: { searchParams: Promise<Filtros> }) {
  const f = await searchParams;
  const { supabase, perfil } = await obtenerSesion();

  // "Mías" y "responsable" incluyen las tareas donde la persona participa (Responsable 2, Apoyo 1…).
  const conParticipacion = async (id: string) => {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return "responsable_id.is.null,responsable_id.not.is.null";
    const { data: part } = await supabase.from("tarea_participantes").select("tarea_id").eq("perfil_id", id);
    const ids = (part ?? []).map((p) => p.tarea_id as string);
    return ids.length ? `responsable_id.eq.${id},id.in.(${ids.join(",")})` : `responsable_id.eq.${id}`;
  };

  const asignadas = f.ver === "asignadas";
  let consulta = supabase.from("tareas").select(SELECT_TAREA);
  if (f.ver === "mias") consulta = consulta.or(await conParticipacion(perfil.id));
  // "Asignadas por mí": las que creé y le di a otra persona (para hacerles seguimiento).
  if (asignadas) consulta = consulta.eq("creado_por", perfil.id).not("responsable_id", "is", null).neq("responsable_id", perfil.id);
  if (f.area) consulta = consulta.eq("area_id", f.area);
  if (f.estado === "abiertas") consulta = consulta.neq("estado", "completada");
  else if (f.estado) consulta = consulta.eq("estado", f.estado);
  if (f.responsable === "nadie") consulta = consulta.is("responsable_id", null);
  else if (f.responsable) consulta = consulta.or(await conParticipacion(f.responsable));
  const busqueda = (f.q ?? "").replace(/[%_,()]/g, " ").trim();
  if (busqueda) consulta = consulta.ilike("titulo", `%${busqueda}%`);

  const [{ data }, { data: areas }, { data: personas }] = await Promise.all([
    consulta.order("fecha_entrega", { ascending: true, nullsFirst: false }).order("creado_en", { ascending: false }),
    supabase.from("areas").select("id, nombre").order("nombre"),
    supabase.from("perfiles").select("id, nombre, email").eq("activo", true).order("nombre"),
  ]);
  const tareas = (data ?? []) as unknown as Tarea[];
  const hayFiltros = Object.entries(f).some(([k, v]) => k !== "ver" && Boolean(v));

  // Seguimiento de lo que asigné: quién ya confirmó que la recibió y cuánto hace que no se mueve.
  const dia = hoy();
  const diasSin = (t: Tarea) => Math.floor((Date.parse(`${dia}T12:00:00Z`) - Date.parse(t.actualizado_en)) / 86_400_000);
  // El resumen y "Por persona" cuentan todas las asignadas por mí, sin los filtros de abajo.
  let todas: Tarea[] = [];
  let recibidas = new Set<string>();
  if (asignadas) {
    const { data: tData } = await supabase
      .from("tareas")
      .select(SELECT_TAREA)
      .eq("creado_por", perfil.id)
      .not("responsable_id", "is", null)
      .neq("responsable_id", perfil.id);
    todas = (tData ?? []) as unknown as Tarea[];
    if (todas.length) {
      const { data: rec } = await supabase.from("tarea_recibidos").select("tarea_id, perfil_id").in("tarea_id", todas.map((t) => t.id));
      recibidas = new Set((rec ?? []).map((r) => `${r.tarea_id}:${r.perfil_id}`));
    }
  }
  const recibida = (t: Tarea) => recibidas.has(`${t.id}:${t.responsable_id}`);
  const abiertas = todas.filter((t) => t.estado !== "completada");
  const vencidas = abiertas.filter(estaVencida);
  const porRevisar = abiertas.filter((t) => t.estado === "en_revision");
  const sinRecibir = abiertas.filter((t) => !recibida(t));
  const quietas = abiertas.filter((t) => diasSin(t) >= 7);
  const porPersona = [...abiertas.reduce((m, t) => {
    const k = t.responsable_id!;
    const x = m.get(k) ?? { persona: t.responsable, abiertas: 0, vencidas: 0, revision: 0, avance: 0 };
    x.abiertas++;
    x.avance += t.avance;
    if (estaVencida(t)) x.vencidas++;
    if (t.estado === "en_revision") x.revision++;
    return m.set(k, x);
  }, new Map<string, { persona: PersonaResumen | null; abiertas: number; vencidas: number; revision: number; avance: number }>())]
    .sort((a, b) => b[1].vencidas - a[1].vencidas || b[1].abiertas - a[1].abiertas);

  const vista = (ver: string, texto: string) => (
    <Link
      href={ver ? `/tareas?ver=${ver}` : "/tareas"}
      className={`rounded-full px-4 py-2 text-sm font-semibold ring-1 transition ${(f.ver ?? "") === ver ? "bg-noche text-white ring-noche" : "bg-white text-noche ring-linea hover:bg-fondo"}`}
    >
      {texto}
    </Link>
  );
  const cifra = (valor: number, texto: string, href: string, alerta = false) => (
    <Link href={href} className={`rounded-2xl p-4 ring-1 transition hover:ring-noche ${alerta && valor ? "bg-[#f7e3e1] ring-[#ecc7c3]" : "bg-white ring-linea"}`}>
      <p className={`text-2xl font-extrabold tabular-nums ${alerta && valor ? "text-rojo" : "text-noche"}`}>{valor}</p>
      <p className="text-xs font-semibold uppercase tracking-wide text-gris">{texto}</p>
    </Link>
  );

  return (
    <>
      <Titulo
        accion={
          puedeCrearTareas(perfil) && (
            <Link href="/tareas/nueva" className={botonPrincipal}>
              + Nueva tarea
            </Link>
          )
        }
        subtitulo={asignadas ? "Las tareas que diste a tu equipo, para hacerles seguimiento" : "Todo lo que el equipo tiene en marcha"}
      >
        Tareas
      </Titulo>

      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Vistas de tareas">
        {vista("", "Todas las que veo")}
        {vista("mias", "Mías")}
        {puedeCrearTareas(perfil) && vista("asignadas", "Asignadas por mí")}
      </nav>

      {asignadas && (
        <section className="mb-6 space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {cifra(abiertas.length, "Abiertas", "/tareas?ver=asignadas&estado=abiertas")}
            {cifra(vencidas.length, "Vencidas", "/tareas?ver=asignadas&estado=abiertas", true)}
            {cifra(porRevisar.length, "Para tu revisión", "/tareas?ver=asignadas&estado=en_revision", true)}
            {cifra(sinRecibir.length, "Sin confirmar recibida", "/tareas?ver=asignadas&estado=abiertas")}
            {cifra(todas.length - abiertas.length, "Completadas", "/tareas?ver=asignadas&estado=completada")}
          </div>
          {porPersona.length > 0 && (
            <div className="rounded-2xl bg-white p-5 ring-1 ring-linea">
              <Seccion>Por persona</Seccion>
              <ul className="mt-3 divide-y divide-linea">
                {porPersona.map(([id, x]) => (
                  <li key={id}>
                    <Link href={`/tareas?ver=asignadas&responsable=${id}&estado=abiertas`} className="grid items-center gap-2 py-3 transition hover:bg-fondo sm:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,0.7fr))_minmax(0,1.2fr)] sm:gap-4">
                      <span className="flex min-w-0 items-center gap-2 font-medium text-noche">
                        <Avatar persona={x.persona} />
                        <span className="truncate">{nombreDe(x.persona)}</span>
                      </span>
                      <span className="text-sm text-noche"><strong>{x.abiertas}</strong> abierta{x.abiertas === 1 ? "" : "s"}</span>
                      <span className={`text-sm ${x.vencidas ? "font-semibold text-rojo" : "text-gris"}`}>{x.vencidas} vencida{x.vencidas === 1 ? "" : "s"}</span>
                      <span className={`text-sm ${x.revision ? "font-semibold text-noche" : "text-gris"}`}>{x.revision} por revisar</span>
                      <Barra valor={Math.round(x.avance / x.abiertas)} />
                    </Link>
                  </li>
                ))}
              </ul>
              {quietas.length > 0 && (
                <p className="mt-3 text-xs text-gris">
                  {quietas.length} tarea{quietas.length === 1 ? "" : "s"} abierta{quietas.length === 1 ? "" : "s"} sin movimiento hace una semana o más (marcadas abajo).
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* La clave hace que el formulario se rearme al cambiar de vista (Todas / Mías / Asignadas):
          sin ella, el navegador conservaba lo elegido antes y "Filtrar" sacaba de la vista. */}
      <form
        key={JSON.stringify(f)}
        className="mb-6 grid gap-3 rounded-2xl bg-white p-5 ring-1 ring-linea sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr_auto] lg:items-end"
      >
        <label className="text-xs font-semibold uppercase tracking-wide text-noche">
          Buscar
          <input name="q" defaultValue={f.q} placeholder="Nombre de la tarea" className={campo} />
        </label>
        <label className="text-xs font-semibold uppercase tracking-wide text-noche">
          Ver
          <select name="ver" defaultValue={f.ver ?? ""} className={campo}>
            <option value="">Todas las que veo</option>
            <option value="mias">Solo las mías</option>
            {puedeCrearTareas(perfil) && <option value="asignadas">Asignadas por mí</option>}
          </select>
        </label>
        <label className="text-xs font-semibold uppercase tracking-wide text-noche">
          Área
          <select name="area" defaultValue={f.area ?? ""} className={campo}>
            <option value="">Todas</option>
            {(areas as Pick<Area, "id" | "nombre">[] | null)?.map((a) => (
              <option key={a.id} value={a.id}>{a.nombre}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold uppercase tracking-wide text-noche">
          Estado
          <select name="estado" defaultValue={f.estado ?? ""} className={campo}>
            <option value="">Todos</option>
            <option value="abiertas">Abiertas (sin completar)</option>
            {ESTADOS.map((e) => (
              <option key={e.valor} value={e.valor}>{e.texto}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold uppercase tracking-wide text-noche">
          Responsable
          <select name="responsable" defaultValue={f.responsable ?? ""} className={campo}>
            <option value="">Cualquiera</option>
            <option value="nadie">Sin asignar</option>
            {(personas as PersonaResumen[] | null)?.map((p) => (
              <option key={p.id} value={p.id}>{nombreDe(p)}</option>
            ))}
          </select>
        </label>
        <div className="flex gap-2">
          <button className="rounded-full bg-noche px-5 py-2.5 text-sm font-medium text-white hover:bg-noche-suave">Filtrar</button>
          {hayFiltros && (
            <Link href={f.ver ? `/tareas?ver=${f.ver}` : "/tareas"} className="rounded-full px-4 py-2.5 text-sm text-gris hover:bg-fondo">
              Limpiar
            </Link>
          )}
        </div>
      </form>

      <p className="mb-3 text-sm text-gris">{tareas.length} tarea(s)</p>
      <ListaTareas
        tareas={tareas}
        vacio={hayFiltros ? "Ninguna tarea coincide con los filtros." : asignadas ? "Todavía no asignaste tareas a otras personas." : "Todavía no hay tareas."}
        extra={
          asignadas
            ? (t) =>
                t.estado !== "completada" && (
                  <>
                    {!recibida(t) && <span className="rounded-full bg-[#fbf0d9] px-2 py-0.5 font-semibold text-[#7a5410]">Sin confirmar recibida</span>}
                    {t.estado === "en_revision" && <span className="rounded-full bg-[#e3e6f3] px-2 py-0.5 font-semibold text-noche">Espera tu revisión</span>}
                    {diasSin(t) >= 7 && <span className="rounded-full bg-[#f7e3e1] px-2 py-0.5 font-semibold text-[#8a2a24]">Sin movimiento hace {diasSin(t)} días</span>}
                  </>
                )
            : undefined
        }
      />
    </>
  );
}
