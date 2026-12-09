import { ResponsableYParticipantes } from "@/components/responsable-y-participantes";
import { campo, etiqueta } from "@/components/ui";
import { ESTADOS_PROYECTO, FASES, LINEAS, type Proyecto } from "@/lib/arl";
import { nombreDe } from "@/lib/formato";
import type { PersonaResumen } from "@/lib/tipos";

export type PersonaArl = PersonaResumen & { admin: boolean };

/** Campos para crear o editar un proyecto de ARL. */
export function CamposProyecto({ proyecto, personas }: { proyecto?: Proyecto; personas: PersonaArl[] }) {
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
      <ResponsableYParticipantes
        personas={personas}
        responsableInicial={proyecto?.responsable_id ?? ""}
        participantesIniciales={proyecto?.participantes ?? []}
        ayuda="Personas de ARL y administradores."
      />
    </div>
  );
}

/** Personas que pueden participar en proyectos y pruebas: las del equipo de ARL y los administradores. */
export async function personasDeArl(
  supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").crearCliente>>,
  arlId: string,
): Promise<PersonaArl[]> {
  const [{ data }, { data: admins }] = await Promise.all([
    supabase.from("miembros_area").select("persona:perfiles!inner(id, nombre, email, activo, rol)").eq("area_id", arlId).eq("persona.activo", true),
    supabase.from("perfiles").select("id, nombre, email, rol").eq("rol", "admin").eq("activo", true),
  ]);
  const lista = new Map<string, PersonaArl>();
  for (const m of (data ?? []) as unknown as { persona: PersonaResumen & { rol: string } }[]) {
    lista.set(m.persona.id, { id: m.persona.id, nombre: m.persona.nombre, email: m.persona.email, admin: m.persona.rol === "admin" });
  }
  for (const a of admins ?? []) lista.set(a.id, { id: a.id, nombre: a.nombre, email: a.email, admin: true });
  return [...lista.values()].sort((a, b) => nombreDe(a).localeCompare(nombreDe(b)));
}
