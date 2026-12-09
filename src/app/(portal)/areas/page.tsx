import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { Tarjeta, Titulo, campo, etiqueta } from "@/components/ui";
import { borrarArea, crearArea, editarArea } from "@/lib/acciones/areas";
import { esAdmin as esAdminDe, nombreDe, puedeCrearTareas } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import type { Area, PersonaResumen, RolArea } from "@/lib/tipos";

export default async function AreasPage() {
  const { supabase, perfil } = await obtenerSesion();
  const [{ data: areasData }, { data: personasData }, { data: ajustes }] = await Promise.all([
    supabase.from("areas").select("*").order("nombre"),
    supabase.from("miembros_area").select("area_id, rol_area, persona:perfiles!inner(id, nombre, email, activo)").eq("persona.activo", true),
    supabase.from("ajustes").select("miembros_pueden_crear_areas").eq("id", 1).maybeSingle(),
  ]);
  const areas = (areasData ?? []) as Area[];
  const miembros = (personasData ?? []) as unknown as { area_id: string; rol_area: RolArea; persona: PersonaResumen }[];
  const esAdmin = esAdminDe(perfil);
  const puedeCrear = puedeCrearTareas(perfil) || !!ajustes?.miembros_pueden_crear_areas;

  return (
    <>
      <Titulo subtitulo="Cómo se organiza el equipo de ASTRA">Áreas</Titulo>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-3 sm:grid-cols-2">
          {areas.map((a) => {
            const equipo = miembros.filter((m) => m.area_id === a.id);
            const jefes = equipo.filter((m) => m.rol_area === "jefe").map((m) => m.persona);
            return (
              <Tarjeta key={a.id}>
                <p className="titulo-astra text-xl">{a.nombre}</p>
                {a.descripcion && <p className="mt-2 text-sm font-medium text-rojo">{a.descripcion}</p>}
                <p className="mt-4 text-xs text-gris">
                  {equipo.length} persona(s)
                  {jefes.length > 0 && ` · Jefe: ${jefes.map(nombreDe).join(", ")}`}
                </p>
                {esAdmin && (
                  <details className="mt-3 border-t border-linea pt-3">
                    <summary className="cursor-pointer text-xs font-medium text-gris">Editar</summary>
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
          <Tarjeta className="h-fit !bg-noche !ring-noche [&_label]:!text-white">
            <h2 className="titulo-astra mb-5 text-sm tracking-wide !text-white">Nueva área</h2>
            <Formulario accion={crearArea} className="space-y-4">
              <div>
                <label htmlFor="nombre" className={etiqueta}>Nombre</label>
                <input id="nombre" name="nombre" required maxLength={60} className={campo} placeholder="Ej.: Alianzas" />
              </div>
              <div>
                <label htmlFor="descripcion" className={etiqueta}>Descripción (opcional)</label>
                <input id="descripcion" name="descripcion" className={campo} />
              </div>
              <Boton className="w-full !bg-dorado !text-noche hover:!bg-white">Crear área</Boton>
            </Formulario>
          </Tarjeta>
        )}
      </div>
    </>
  );
}
