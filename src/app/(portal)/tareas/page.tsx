import Link from "next/link";
import { ListaTareas, Titulo, botonPrincipal, campo } from "@/components/ui";
import { ESTADOS, nombreDe, puedeCrearTareas } from "@/lib/formato";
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

  let consulta = supabase.from("tareas").select(SELECT_TAREA);
  if (f.ver === "mias") consulta = consulta.or(await conParticipacion(perfil.id));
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
  const hayFiltros = Object.values(f).some(Boolean);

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
        subtitulo="Todo lo que el equipo tiene en marcha"
      >
        Tareas
      </Titulo>

      <form className="mb-6 grid gap-3 rounded-2xl bg-white p-5 ring-1 ring-linea sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr_auto] lg:items-end">
        <label className="text-xs font-semibold uppercase tracking-wide text-noche">
          Buscar
          <input name="q" defaultValue={f.q} placeholder="Nombre de la tarea" className={campo} />
        </label>
        <label className="text-xs font-semibold uppercase tracking-wide text-noche">
          Ver
          <select name="ver" defaultValue={f.ver ?? ""} className={campo}>
            <option value="">Todas las que veo</option>
            <option value="mias">Solo las mías</option>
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
            <Link href="/tareas" className="rounded-full px-4 py-2.5 text-sm text-gris hover:bg-fondo">
              Limpiar
            </Link>
          )}
        </div>
      </form>

      <p className="mb-3 text-sm text-gris">{tareas.length} tarea(s)</p>
      <ListaTareas tareas={tareas} vacio={hayFiltros ? "Ninguna tarea coincide con los filtros." : "Todavía no hay tareas."} />
    </>
  );
}
