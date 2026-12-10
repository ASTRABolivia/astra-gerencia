import { campo, etiqueta } from "@/components/ui";
import type { MiembroMkt } from "@/lib/marketing";
import { hora5, type Grabacion } from "@/lib/marketing-opciones";

export function CamposGrabacion({ g, equipo, fechaSugerida }: { g?: Grabacion; equipo: MiembroMkt[]; fechaSugerida?: string }) {
  const productores = equipo.filter((m) => m.roles.includes("produccion_audiovisual"));
  const opciones = productores.length ? productores : equipo;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block sm:col-span-2">
        <span className={etiqueta}>Nombre de la sesión</span>
        <input name="titulo" required maxLength={120} defaultValue={g?.titulo} placeholder="Sesión 1 de enero" className={campo} />
      </label>
      <label className="block">
        <span className={etiqueta}>Fecha</span>
        <input type="date" name="fecha" required defaultValue={g?.fecha ?? fechaSugerida} className={campo} />
      </label>
      <label className="block">
        <span className={etiqueta}>Hora (opcional)</span>
        <input type="time" name="hora" defaultValue={hora5(g?.hora ?? null)} className={campo} />
      </label>
      <label className="block">
        <span className={etiqueta}>Lugar</span>
        <input name="lugar" maxLength={140} defaultValue={g?.lugar ?? ""} placeholder="Laboratorio ARL · Oficina" className={campo} />
      </label>
      <label className="block">
        <span className={etiqueta}>Productor audiovisual</span>
        <select name="productor_id" defaultValue={g?.productor_id ?? productores[0]?.id ?? ""} className={campo}>
          <option value="">Por asignar</option>
          {opciones.map((m) => <option key={m.id} value={m.id}>{m.nombre || m.email}</option>)}
        </select>
      </label>
      <label className="block sm:col-span-2">
        <span className={etiqueta}>Notas (opcional)</span>
        <textarea name="notas" rows={2} defaultValue={g?.notas ?? ""} placeholder="Vestuario, materiales, quiénes salen a cámara…" className={campo} />
      </label>
    </div>
  );
}
