"use client";

import { useState } from "react";
import { campo, etiqueta } from "./ui";
import { nombreDe } from "@/lib/formato";
import { OPCIONES_GRADO, ordenar, type Participante } from "@/lib/participantes";
import type { PersonaResumen } from "@/lib/tipos";

type Fila = { clave: number; persona: string; grado: string };
let siguiente = 0;

/**
 * Lista editable de participantes: persona + grado (Responsable 2, 3… o Apoyo 1, 2…).
 * Envía los campos part_persona y part_grado (uno por fila).
 */
export function EditorParticipantes({
  personas,
  principal,
  iniciales = [],
  titulo = "Más participantes",
}: {
  personas: (PersonaResumen & { admin?: boolean })[];
  /** Responsable principal (Responsable 1): no se ofrece en la lista. */
  principal?: string | null;
  iniciales?: Participante[];
  titulo?: string;
}) {
  const [filas, setFilas] = useState<Fila[]>(() =>
    ordenar(iniciales).map((p) => ({ clave: siguiente++, persona: p.perfil_id, grado: `${p.grado}-${p.nivel}` })),
  );

  const proximoApoyo = () => {
    const usados = filas.filter((f) => f.grado.startsWith("apoyo-")).map((f) => Number(f.grado.split("-")[1]));
    return `apoyo-${Math.min(8, (usados.length ? Math.max(...usados) : 0) + 1)}`;
  };
  const cambiar = (clave: number, cambio: Partial<Fila>) => setFilas((fs) => fs.map((f) => (f.clave === clave ? { ...f, ...cambio } : f)));

  return (
    <fieldset className="sm:col-span-2">
      <legend className={etiqueta}>{titulo}</legend>
      <p className="mt-0.5 text-xs text-gris">El responsable principal es el Responsable 1. Agrega a quienes apoyan y elige su grado de participación.</p>
      <ul className="mt-2 space-y-2">
        {filas.map((f) => {
          const elegibles = personas.filter((p) => p.id !== principal && (p.id === f.persona || !filas.some((o) => o.persona === p.id)));
          return (
            <li key={f.clave} className="grid grid-cols-[minmax(0,1fr)_9.5rem_auto] items-center gap-2">
              <select name="part_persona" aria-label="Persona" value={f.persona} onChange={(e) => cambiar(f.clave, { persona: e.target.value })} className={`${campo} !mt-0`} required>
                <option value="" disabled>Elige a la persona</option>
                {elegibles.map((p) => (
                  <option key={p.id} value={p.id}>{nombreDe(p)}{p.admin ? " (admin)" : ""}</option>
                ))}
              </select>
              <select name="part_grado" aria-label="Grado de participación" value={f.grado} onChange={(e) => cambiar(f.clave, { grado: e.target.value })} className={`${campo} !mt-0`}>
                {OPCIONES_GRADO.map((o) => (
                  <option key={o.valor} value={o.valor}>{o.texto}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setFilas((fs) => fs.filter((x) => x.clave !== f.clave))}
                aria-label="Quitar a esta persona"
                className="flex size-9 items-center justify-center rounded-full text-lg text-gris hover:bg-[#f7e3e1] hover:text-rojo"
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={() => setFilas((fs) => [...fs, { clave: siguiente++, persona: "", grado: proximoApoyo() }])}
        className="mt-2 rounded-full px-3 py-1.5 text-sm font-semibold text-rojo ring-1 ring-linea hover:bg-fondo"
      >
        + Agregar persona
      </button>
    </fieldset>
  );
}
