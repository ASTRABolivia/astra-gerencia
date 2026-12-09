import type { PersonaResumen } from "./tipos";

/*
 * Participantes de tareas, proyectos y pruebas.
 * El responsable principal (Responsable 1) va en responsable_id; aquí van los demás:
 * Responsable 2, 3, 4… o Apoyo 1, 2, 3…
 */

export type Grado = "responsable" | "apoyo";
export type Participante = { perfil_id: string; grado: Grado; nivel: number; persona?: PersonaResumen | null };

/** Persona que se puede elegir, con sus áreas (para filtrar por área). */
export type PersonaOpcion = PersonaResumen & { areas: string[]; admin: boolean };

export const SELECT_PARTICIPANTES = "perfil_id, grado, nivel, persona:perfiles(id, nombre, email)";

const MAXIMO = 8;
/** Opciones del selector: "responsable-2" … "responsable-8", "apoyo-1" … "apoyo-8". */
export const OPCIONES_GRADO = [
  ...Array.from({ length: MAXIMO - 1 }, (_, i) => ({ valor: `responsable-${i + 2}`, texto: `Responsable ${i + 2}` })),
  ...Array.from({ length: MAXIMO }, (_, i) => ({ valor: `apoyo-${i + 1}`, texto: `Apoyo ${i + 1}` })),
];

export const etiquetaGrado = (p: Pick<Participante, "grado" | "nivel">) =>
  `${p.grado === "responsable" ? "Responsable" : "Apoyo"} ${p.nivel}`;

/** Primero los responsables (2, 3…) y luego los apoyos (1, 2…). */
export function ordenar<T extends Pick<Participante, "grado" | "nivel">>(lista: readonly T[] | null | undefined): T[] {
  return [...(lista ?? [])].sort((a, b) => (a.grado === b.grado ? a.nivel - b.nivel : a.grado === "responsable" ? -1 : 1));
}

/** Lee los participantes del formulario (campos part_persona y part_grado), sin repetir ni incluir al principal. */
export function leerParticipantes(fd: FormData, principal: string | null): Participante[] | { error: string } {
  const personas = fd.getAll("part_persona").map(String);
  const grados = fd.getAll("part_grado").map(String);
  const lista: Participante[] = [];
  for (let i = 0; i < personas.length; i++) {
    const perfil_id = personas[i].trim();
    if (!perfil_id) continue;
    if (!/^[0-9a-f-]{36}$/i.test(perfil_id)) return { error: "Persona no válida." };
    const [grado, n] = (grados[i] ?? "").split("-");
    const nivel = Number(n);
    if ((grado !== "responsable" && grado !== "apoyo") || !Number.isInteger(nivel) || nivel < 1 || nivel > 20 || (grado === "responsable" && nivel < 2)) {
      return { error: "Revisa el grado de participación de cada persona." };
    }
    if (perfil_id === principal) return { error: "El responsable principal no se repite en la lista de participantes." };
    if (lista.some((p) => p.perfil_id === perfil_id)) return { error: "Hay una persona repetida en los participantes." };
    lista.push({ perfil_id, grado, nivel });
  }
  return lista;
}

/** ¿Se le puede asignar trabajo de esta área? (pertenece a ella o es admin) */
export const puedeAsignarse = (p: PersonaOpcion, areaId: string | null | undefined) => p.admin || (!!areaId && p.areas.includes(areaId));
