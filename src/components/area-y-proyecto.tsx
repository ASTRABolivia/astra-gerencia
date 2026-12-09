"use client";

import { useState } from "react";
import { campo, etiqueta } from "./ui";

type Opcion = { id: string; nombre: string };

/** Selector de área; si el área es ARL Investigación, permite vincular la tarea a un proyecto. */
export function AreaYProyecto({
  areas,
  areaInicial,
  proyectos,
  areaArlId,
  proyectoInicial,
}: {
  areas: Opcion[];
  areaInicial: string;
  proyectos: Opcion[];
  areaArlId: string | null;
  proyectoInicial: string;
}) {
  const [area, setArea] = useState(areaInicial);
  const esArl = !!areaArlId && area === areaArlId && proyectos.length > 0;
  return (
    <>
      <div>
        <label htmlFor="area_id" className={etiqueta}>Área</label>
        <select id="area_id" name="area_id" required value={area} onChange={(e) => setArea(e.target.value)} className={campo}>
          <option value="" disabled>Elige un área</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>{a.nombre}</option>
          ))}
        </select>
      </div>
      {esArl && (
        <div>
          <label htmlFor="proyecto_id" className={etiqueta}>Proyecto de ARL (opcional)</label>
          <select id="proyecto_id" name="proyecto_id" defaultValue={proyectoInicial} className={campo}>
            <option value="">Sin proyecto</option>
            {proyectos.map((p) => (
              <option key={p.id} value={p.id}>{p.nombre}</option>
            ))}
          </select>
        </div>
      )}
    </>
  );
}
