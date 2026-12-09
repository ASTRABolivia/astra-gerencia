import { AreaYProyecto } from "./area-y-proyecto";
import { campo, etiqueta } from "./ui";
import { PRIORIDADES, areasQueDirige, nombreDe } from "@/lib/formato";
import type { Area, Perfil, PersonaResumen, Tarea } from "@/lib/tipos";

export function CamposTarea({
  tarea,
  areas,
  personas,
  perfil,
  proyectos = [],
  areaInicial,
  proyectoInicial,
}: {
  tarea?: Tarea;
  areas: Pick<Area, "id" | "nombre" | "clave">[];
  personas: PersonaResumen[];
  perfil: Perfil;
  /** Proyectos de ARL para vincular la tarea (solo si la persona está en ARL). */
  proyectos?: { id: string; nombre: string }[];
  areaInicial?: string;
  proyectoInicial?: string;
}) {
  // Un jefe solo puede trabajar con tareas de las áreas que dirige.
  const dirige = areasQueDirige(perfil);
  const areasPermitidas = dirige === null ? areas : areas.filter((a) => dirige.includes(a.id));
  const sugerida = areaInicial && areasPermitidas.some((a) => a.id === areaInicial) ? areaInicial : undefined;
  const areaPorDefecto = tarea?.area_id ?? sugerida ?? (areasPermitidas.length === 1 ? areasPermitidas[0].id : "");
  const areaArlId = areas.find((a) => a.clave === "arl")?.id ?? null;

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
      <AreaYProyecto
        areas={areasPermitidas}
        areaInicial={areaPorDefecto}
        proyectos={proyectos}
        areaArlId={areaArlId}
        proyectoInicial={tarea?.proyecto_id ?? proyectoInicial ?? ""}
      />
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
