"use client";

import { useState } from "react";
import { ResponsableYParticipantes } from "./responsable-y-participantes";
import { campo, etiqueta } from "./ui";
import { FASES, iniciativasDeArea, textoTipoIniciativa } from "@/lib/contexto-tarea";
import { puedeAsignarse, type Participante, type PersonaOpcion } from "@/lib/participantes";

type Opcion = { id: string; nombre: string };
type AreaOpcion = Opcion & { clave?: string | null };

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
  faseInicial,
  iniciativas,
  iniciativaInicial,
  personas,
  responsableInicial,
  participantesIniciales,
}: {
  areas: AreaOpcion[];
  areaInicial: string;
  proyectos: Opcion[];
  areaArlId: string | null;
  proyectoInicial: string;
  faseInicial: string;
  iniciativas: (Opcion & { tipo: string; area_id: string })[];
  iniciativaInicial: string;
  personas: PersonaOpcion[];
  responsableInicial: string;
  participantesIniciales: Participante[];
}) {
  const [area, setArea] = useState(areaInicial);
  const [proyecto, setProyecto] = useState(proyectoInicial);
  const esArl = !!areaArlId && area === areaArlId && proyectos.length > 0;
  const deLaArea = iniciativas.filter((i) => i.area_id === area);
  const textos = iniciativasDeArea(areas.find((a) => a.id === area)?.clave);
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
          <select id="proyecto_id" name="proyecto_id" value={proyecto} onChange={(e) => setProyecto(e.target.value)} className={campo}>
            <option value="">Sin proyecto</option>
            {proyectos.map((p) => (
              <option key={p.id} value={p.id}>{p.nombre}</option>
            ))}
          </select>
        </div>
      )}
      {esArl && proyecto && (
        <div>
          <label htmlFor="fase" className={etiqueta}>Etapa del proyecto</label>
          <select id="fase" name="fase" defaultValue={faseInicial || "investigar"} className={campo}>
            {FASES.map((f, i) => (
              <option key={f.valor} value={f.valor}>{i + 1}. {f.texto}</option>
            ))}
          </select>
        </div>
      )}
      {deLaArea.length > 0 && (
        <div>
          <label htmlFor="iniciativa_id" className={etiqueta}>
            {textos.singular.charAt(0).toUpperCase() + textos.singular.slice(1)} (opcional)
          </label>
          <select key={area} id="iniciativa_id" name="iniciativa_id" defaultValue={deLaArea.some((i) => i.id === iniciativaInicial) ? iniciativaInicial : ""} className={campo}>
            <option value="">Ninguna</option>
            {deLaArea.map((i) => (
              <option key={i.id} value={i.id}>{textoTipoIniciativa(i.tipo)}: {i.nombre}</option>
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
