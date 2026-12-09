"use client";

import { useState } from "react";
import { ResponsableYParticipantes } from "./responsable-y-participantes";
import { campo, etiqueta } from "./ui";
import { puedeAsignarse, type Participante, type PersonaOpcion } from "@/lib/participantes";

type Opcion = { id: string; nombre: string };

/**
 * Área de la tarea, proyecto de ARL (si el área es ARL), responsable y participantes.
 * Al elegir el área, solo se ofrecen las personas de esa área y los administradores.
 */
export function AreaYPersonas({
  areas,
  areaInicial,
  proyectos,
  areaArlId,
  proyectoInicial,
  personas,
  responsableInicial,
  participantesIniciales,
}: {
  areas: Opcion[];
  areaInicial: string;
  proyectos: Opcion[];
  areaArlId: string | null;
  proyectoInicial: string;
  personas: PersonaOpcion[];
  responsableInicial: string;
  participantesIniciales: Participante[];
}) {
  const [area, setArea] = useState(areaInicial);
  const esArl = !!areaArlId && area === areaArlId && proyectos.length > 0;
  // Se mantienen visibles las personas ya asignadas, aunque hoy no sean del área.
  const yaAsignadas = new Set([responsableInicial, ...participantesIniciales.map((p) => p.perfil_id)]);
  const elegibles = personas.filter((p) => !area || puedeAsignarse(p, area) || yaAsignadas.has(p.id));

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
      <ResponsableYParticipantes
        key={area}
        personas={elegibles}
        responsableInicial={elegibles.some((p) => p.id === responsableInicial) ? responsableInicial : ""}
        participantesIniciales={participantesIniciales.filter((x) => elegibles.some((p) => p.id === x.perfil_id))}
        sinResponsable="Sin asignar"
        ayuda={area ? "Personas del área y administradores." : "Elige el área para ver a su equipo."}
      />
    </>
  );
}
