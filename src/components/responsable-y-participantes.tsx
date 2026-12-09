"use client";

import { useState } from "react";
import { EditorParticipantes } from "./editor-participantes";
import { campo, etiqueta } from "./ui";
import { nombreDe } from "@/lib/formato";
import type { Participante } from "@/lib/participantes";
import type { PersonaResumen } from "@/lib/tipos";

/** Responsable 1 (principal) y, debajo, el resto del equipo con su grado. */
export function ResponsableYParticipantes({
  personas,
  responsableInicial = "",
  participantesIniciales = [],
  sinResponsable = "Sin responsable",
  ayuda,
  idCampo = "responsable_id",
}: {
  personas: (PersonaResumen & { admin?: boolean })[];
  responsableInicial?: string;
  participantesIniciales?: Participante[];
  sinResponsable?: string;
  ayuda?: string;
  idCampo?: string;
}) {
  const [responsable, setResponsable] = useState(responsableInicial);
  return (
    <>
      <div>
        <label htmlFor={idCampo} className={etiqueta}>Responsable 1 (principal)</label>
        <select id={idCampo} name="responsable_id" value={responsable} onChange={(e) => setResponsable(e.target.value)} className={campo}>
          <option value="">{sinResponsable}</option>
          {personas.map((p) => (
            <option key={p.id} value={p.id}>{nombreDe(p)}{p.admin ? " (admin)" : ""}</option>
          ))}
        </select>
        {ayuda && <p className="mt-1 text-xs text-gris">{ayuda}</p>}
      </div>
      <EditorParticipantes personas={personas} principal={responsable} iniciales={participantesIniciales} />
    </>
  );
}
