import { campo, etiqueta } from "@/components/ui";
import { ESTADOS_PROYECTO, FASES, LINEAS, type Proyecto } from "@/lib/arl";
import { nombreDe } from "@/lib/formato";
import type { PersonaResumen } from "@/lib/tipos";

/** Campos para crear o editar un proyecto de ARL. */
export function CamposProyecto({ proyecto, personas }: { proyecto?: Proyecto; personas: PersonaResumen[] }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor="nombre" className={etiqueta}>Nombre del proyecto</label>
        <input id="nombre" name="nombre" required maxLength={120} defaultValue={proyecto?.nombre} className={campo} placeholder="Ej.: Motor de fabricación nacional M1" />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="descripcion" className={etiqueta}>Descripción</label>
        <textarea id="descripcion" name="descripcion" rows={3} defaultValue={proyecto?.descripcion ?? ""} className={campo} placeholder="Objetivo, alcance, qué se quiere lograr…" />
      </div>
      <div>
        <label htmlFor="linea" className={etiqueta}>Línea de trabajo</label>
        <select id="linea" name="linea" defaultValue={proyecto?.linea ?? "experimental"} className={campo}>
          {LINEAS.map((l) => (
            <option key={l.valor} value={l.valor}>{l.texto}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="fase" className={etiqueta}>Etapa</label>
        <select id="fase" name="fase" defaultValue={proyecto?.fase ?? "investigar"} className={campo}>
          {FASES.map((f, i) => (
            <option key={f.valor} value={f.valor}>{i + 1}. {f.texto}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="responsable_id" className={etiqueta}>Responsable</label>
        <select id="responsable_id" name="responsable_id" defaultValue={proyecto?.responsable_id ?? ""} className={campo}>
          <option value="">Sin responsable</option>
          {personas.map((p) => (
            <option key={p.id} value={p.id}>{nombreDe(p)}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="estado" className={etiqueta}>Estado</label>
        <select id="estado" name="estado" defaultValue={proyecto?.estado ?? "activo"} className={campo}>
          {ESTADOS_PROYECTO.map((e) => (
            <option key={e.valor} value={e.valor}>{e.texto}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="fecha_inicio" className={etiqueta}>Inicio</label>
        <input id="fecha_inicio" name="fecha_inicio" type="date" defaultValue={proyecto?.fecha_inicio ?? ""} className={campo} />
      </div>
      <div>
        <label htmlFor="fecha_objetivo" className={etiqueta}>Fecha objetivo</label>
        <input id="fecha_objetivo" name="fecha_objetivo" type="date" defaultValue={proyecto?.fecha_objetivo ?? ""} className={campo} />
      </div>
    </div>
  );
}

/** Personas que pueden ser responsables de un proyecto: las del equipo de ARL. */
export async function personasDeArl(
  supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").crearCliente>>,
  arlId: string,
): Promise<PersonaResumen[]> {
  const { data } = await supabase
    .from("miembros_area")
    .select("persona:perfiles!inner(id, nombre, email, activo)")
    .eq("area_id", arlId)
    .eq("persona.activo", true);
  return ((data ?? []) as unknown as { persona: PersonaResumen }[])
    .map((m) => m.persona)
    .sort((a, b) => nombreDe(a).localeCompare(nombreDe(b)));
}
