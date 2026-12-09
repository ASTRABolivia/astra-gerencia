import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PresupuestoArea } from "@/components/finanzas/presupuesto-area";
import { Avatar, ListaTareas, Pastilla, Seccion, Tarjeta, Titulo, botonPrincipal } from "@/components/ui";
import { esJefeDe, estaEnArea, nombreDe } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { SELECT_TAREA, type Area, type PersonaResumen, type RolArea, type Tarea } from "@/lib/tipos";

/** Vista general de un área (mientras no tenga herramientas propias, como ARL). */
export default async function AreaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, perfil } = await obtenerSesion();

  const { data: areaData } = await supabase.from("areas").select("*").eq("id", id).maybeSingle();
  const area = areaData as Area | null;
  if (!area) notFound();
  if (area.clave === "arl") redirect("/arl");
  if (area.clave === "finanzas") redirect("/finanzas");
  if (!estaEnArea(perfil, area.id)) redirect("/");

  const [{ data: tareasData }, { data: equipoData }] = await Promise.all([
    supabase.from("tareas").select(SELECT_TAREA).eq("area_id", id).order("fecha_entrega", { ascending: true, nullsFirst: false }),
    supabase.from("miembros_area").select("rol_area, persona:perfiles!inner(id, nombre, email, activo)").eq("area_id", id).eq("persona.activo", true),
  ]);
  const tareas = (tareasData ?? []) as unknown as Tarea[];
  const equipo = ((equipoData ?? []) as unknown as { rol_area: RolArea; persona: PersonaResumen }[]).sort(
    (a, b) => Number(b.rol_area === "jefe") - Number(a.rol_area === "jefe") || nombreDe(a.persona).localeCompare(nombreDe(b.persona)),
  );
  const jefe = esJefeDe(perfil, area.id);
  const abiertas = tareas.filter((t) => t.estado !== "completada");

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

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          <Seccion className="mb-4">{jefe ? `Tareas abiertas (${abiertas.length})` : `Tus tareas abiertas (${abiertas.length})`}</Seccion>
          <ListaTareas tareas={abiertas} vacio="No hay tareas abiertas en esta área." />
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
          <Tarjeta className="!bg-noche !ring-noche">
            <Pastilla>Próximamente</Pastilla>
            <p className="mt-3 text-sm text-slate-300">
              Esta área tendrá sus propias herramientas, como ya las tiene ARL Investigación.
            </p>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
