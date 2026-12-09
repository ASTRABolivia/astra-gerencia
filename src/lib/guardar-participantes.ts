import type { crearCliente } from "./supabase/server";
import type { Participante } from "./participantes";

const TABLAS = {
  tarea: { tabla: "tarea_participantes", columna: "tarea_id" },
  proyecto: { tabla: "arl_proyecto_participantes", columna: "proyecto_id" },
  prueba: { tabla: "arl_prueba_participantes", columna: "prueba_id" },
} as const;

/**
 * Reemplaza los participantes (Responsable 2…, Apoyo 1…) de una tarea, proyecto o prueba.
 * Devuelve los que antes no estaban (para avisarles), o null si no se pudo guardar.
 */
export async function reemplazarParticipantes(
  supabase: Awaited<ReturnType<typeof crearCliente>>,
  de: keyof typeof TABLAS,
  id: string,
  lista: Participante[],
): Promise<Participante[] | null> {
  const { tabla, columna } = TABLAS[de];
  const { data: antes } = await supabase.from(tabla).select("perfil_id").eq(columna, id);
  const previos = new Set((antes ?? []).map((p) => p.perfil_id as string));
  const { error: e1 } = await supabase.from(tabla).delete().eq(columna, id);
  if (e1) return null;
  if (lista.length) {
    const filas = lista.map(({ perfil_id, grado, nivel }) => ({ perfil_id, grado, nivel, [columna]: id }));
    const { error: e2 } = await supabase.from(tabla).insert(filas);
    if (e2) return null;
  }
  return lista.filter((p) => !previos.has(p.perfil_id));
}
