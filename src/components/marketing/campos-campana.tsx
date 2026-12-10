import { campo, etiqueta } from "@/components/ui";
import { fecha } from "@/lib/formato";
import { PILARES, PROMOCIONA, type Evento } from "@/lib/marketing-opciones";

export type Campana = {
  id: string;
  nombre: string;
  descripcion: string | null;
  estado: "activa" | "terminada";
  fecha_inicio: string | null;
  fecha_fin: string | null;
  pilar: string | null;
  promociona: string | null;
  aliado: string | null;
  evento_id: string | null;
};

export function CamposCampana({ c, eventos, eventoInicial }: { c?: Campana; eventos: Evento[]; eventoInicial?: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block sm:col-span-2">
        <span className={etiqueta}>Nombre</span>
        <input name="nombre" required maxLength={120} defaultValue={c?.nombre} placeholder="Talleres de verano 2027" className={campo} />
      </label>
      <label className="block">
        <span className={etiqueta}>Pilar</span>
        <select name="pilar" required defaultValue={c?.pilar ?? "promocion"} className={campo}>
          {PILARES.map((p) => <option key={p.valor} value={p.valor}>{p.texto}</option>)}
        </select>
      </label>
      <label className="block">
        <span className={etiqueta}>¿Qué promociona?</span>
        <select name="promociona" defaultValue={c?.promociona ?? ""} className={campo}>
          <option value="">—</option>
          {PROMOCIONA.map((p) => <option key={p.valor} value={p.valor}>{p.texto}</option>)}
        </select>
      </label>
      <label className="block">
        <span className={etiqueta}>Aliado (si es institucional)</span>
        <input name="aliado" maxLength={120} defaultValue={c?.aliado ?? ""} placeholder="Fundación Patiño, UMSS…" className={campo} />
      </label>
      <label className="block">
        <span className={etiqueta}>Evento (opcional)</span>
        <select name="evento_id" defaultValue={c?.evento_id ?? eventoInicial ?? ""} className={campo}>
          <option value="">Sin evento</option>
          {eventos.map((e) => <option key={e.id} value={e.id}>{fecha(e.fecha)} · {e.titulo}{e.area ? ` (${e.area.nombre})` : ""}</option>)}
        </select>
      </label>
      <label className="block">
        <span className={etiqueta}>Inicio</span>
        <input type="date" name="fecha_inicio" defaultValue={c?.fecha_inicio ?? ""} className={campo} />
      </label>
      <label className="block">
        <span className={etiqueta}>Fin</span>
        <input type="date" name="fecha_fin" defaultValue={c?.fecha_fin ?? ""} className={campo} />
      </label>
      <label className="block sm:col-span-2">
        <span className={etiqueta}>Objetivo / descripción (opcional)</span>
        <textarea name="descripcion" rows={2} defaultValue={c?.descripcion ?? ""} placeholder="Llenar 40 cupos para los talleres de enero" className={campo} />
      </label>
    </div>
  );
}
