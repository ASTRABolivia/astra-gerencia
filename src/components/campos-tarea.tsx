import { campo, etiqueta } from "./ui";
import { PRIORIDADES, nombreDe } from "@/lib/formato";
import type { Area, Perfil, PersonaResumen, Tarea } from "@/lib/tipos";

export function CamposTarea({
  tarea,
  areas,
  personas,
  perfil,
}: {
  tarea?: Tarea;
  areas: Pick<Area, "id" | "nombre">[];
  personas: PersonaResumen[];
  perfil: Perfil;
}) {
  // Un jefe solo puede trabajar con tareas de su propia área.
  const areasPermitidas = perfil.rol === "admin" ? areas : areas.filter((a) => a.id === perfil.area_id);
  const areaPorDefecto = tarea?.area_id ?? (perfil.rol === "jefe" ? perfil.area_id ?? "" : "");

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor="titulo" className={etiqueta}>Nombre de la tarea</label>
        <input id="titulo" name="titulo" required maxLength={160} defaultValue={tarea?.titulo} className={campo} placeholder="Ej.: Video del lanzamiento de cohetes en Cochabamba" />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="descripcion" className={etiqueta}>Detalle</label>
        <textarea id="descripcion" name="descripcion" rows={4} defaultValue={tarea?.descripcion ?? ""} className={campo} placeholder="Qué hay que hacer, entregables, enlaces…" />
      </div>
      <div>
        <label htmlFor="area_id" className={etiqueta}>Área</label>
        <select id="area_id" name="area_id" required defaultValue={areaPorDefecto} className={campo}>
          <option value="" disabled>Elige un área</option>
          {areasPermitidas.map((a) => (
            <option key={a.id} value={a.id}>{a.nombre}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="responsable_id" className={etiqueta}>Responsable</label>
        <select id="responsable_id" name="responsable_id" defaultValue={tarea?.responsable_id ?? ""} className={campo}>
          <option value="">Sin asignar</option>
          {personas.map((p) => (
            <option key={p.id} value={p.id}>{nombreDe(p)}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="fecha_inicio" className={etiqueta}>Fecha de inicio</label>
        <input id="fecha_inicio" name="fecha_inicio" type="date" defaultValue={tarea?.fecha_inicio ?? ""} className={campo} />
      </div>
      <div>
        <label htmlFor="fecha_entrega" className={etiqueta}>Fecha de entrega</label>
        <input id="fecha_entrega" name="fecha_entrega" type="date" defaultValue={tarea?.fecha_entrega ?? ""} className={campo} />
      </div>
      <div>
        <label htmlFor="prioridad" className={etiqueta}>Prioridad</label>
        <select id="prioridad" name="prioridad" defaultValue={tarea?.prioridad ?? "media"} className={campo}>
          {PRIORIDADES.map((p) => (
            <option key={p.valor} value={p.valor}>{p.texto}</option>
          ))}
        </select>
      </div>
    </div>
  );
}
