import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { Tarjeta, Titulo, campo, etiqueta } from "@/components/ui";
import { borrarArea, crearArea, editarArea } from "@/lib/acciones/areas";
import { nombreDe } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import type { Area, Perfil } from "@/lib/tipos";

export default async function AreasPage() {
  const { supabase, perfil } = await obtenerSesion();
  const [{ data: areasData }, { data: personasData }, { data: ajustes }] = await Promise.all([
    supabase.from("areas").select("*").order("nombre"),
    supabase.from("perfiles").select("id, nombre, email, rol, area_id").eq("activo", true),
    supabase.from("ajustes").select("miembros_pueden_crear_areas").eq("id", 1).maybeSingle(),
  ]);
  const areas = (areasData ?? []) as Area[];
  const personas = (personasData ?? []) as Pick<Perfil, "id" | "nombre" | "email" | "rol" | "area_id">[];
  const esAdmin = perfil.rol === "admin";
  const puedeCrear = esAdmin || perfil.rol === "jefe" || !!ajustes?.miembros_pueden_crear_areas;

  return (
    <>
      <Titulo>Áreas</Titulo>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-3 sm:grid-cols-2">
          {areas.map((a) => {
            const equipo = personas.filter((p) => p.area_id === a.id);
            const jefes = equipo.filter((p) => p.rol === "jefe");
            return (
              <Tarjeta key={a.id}>
                <p className="font-semibold">{a.nombre}</p>
                {a.descripcion && <p className="mt-1 text-sm text-slate-500">{a.descripcion}</p>}
                <p className="mt-3 text-xs text-slate-500">
                  {equipo.length} persona(s)
                  {jefes.length > 0 && ` · Jefe: ${jefes.map(nombreDe).join(", ")}`}
                </p>
                {esAdmin && (
                  <details className="mt-3 border-t border-slate-100 pt-3">
                    <summary className="cursor-pointer text-xs font-medium text-slate-500">Editar</summary>
                    <Formulario accion={editarArea.bind(null, a.id)} className="mt-3 space-y-3">
                      <input name="nombre" defaultValue={a.nombre} required className={campo} aria-label="Nombre" />
                      <input name="descripcion" defaultValue={a.descripcion ?? ""} className={campo} aria-label="Descripción" placeholder="Descripción" />
                      <Boton variante="secundario" className="text-xs">Guardar</Boton>
                    </Formulario>
                    <div className="mt-3">
                      <BotonConfirmar accion={borrarArea.bind(null, a.id)} pregunta={`¿Borrar el área "${a.nombre}"?`}>
                        Borrar área
                      </BotonConfirmar>
                    </div>
                  </details>
                )}
              </Tarjeta>
            );
          })}
        </div>

        {puedeCrear && (
          <Tarjeta className="h-fit">
            <h2 className="mb-4 font-semibold">Nueva área</h2>
            <Formulario accion={crearArea} className="space-y-4">
              <div>
                <label htmlFor="nombre" className={etiqueta}>Nombre</label>
                <input id="nombre" name="nombre" required maxLength={60} className={campo} placeholder="Ej.: Alianzas" />
              </div>
              <div>
                <label htmlFor="descripcion" className={etiqueta}>Descripción (opcional)</label>
                <input id="descripcion" name="descripcion" className={campo} />
              </div>
              <Boton className="w-full">Crear área</Boton>
            </Formulario>
          </Tarjeta>
        )}
      </div>
    </>
  );
}
