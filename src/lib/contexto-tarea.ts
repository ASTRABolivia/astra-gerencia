/*
 * Contexto de una tarea (se puede usar también en el navegador):
 * la etapa dentro de un proyecto de ARL, o la campaña / taller / curso de su área.
 */

/** Las 5 etapas del enfoque de desarrollo de ARL. */
export const FASES = [
  { valor: "investigar", texto: "Investigar", detalle: "Identificar necesidades, estudiar tecnologías y explorar posibilidades" },
  { valor: "disenar", texto: "Diseñar", detalle: "Desarrollar propuestas y soluciones tecnológicas" },
  { valor: "construir", texto: "Construir", detalle: "Materializar los diseños desarrollando los componentes" },
  { valor: "experimentar", texto: "Experimentar", detalle: "Realizar pruebas y evaluar su funcionamiento" },
  { valor: "innovar", texto: "Innovar", detalle: "Identificar mejoras y seguir evolucionando" },
] as const;
export type Fase = (typeof FASES)[number]["valor"];
export const textoFase = (f: string | null | undefined) => FASES.find((x) => x.valor === f)?.texto ?? null;

export const TIPOS_INICIATIVA = [
  { valor: "campana", texto: "Campaña" },
  { valor: "taller", texto: "Taller" },
  { valor: "curso", texto: "Curso" },
  { valor: "otro", texto: "Iniciativa" },
] as const;
export type TipoIniciativa = (typeof TIPOS_INICIATIVA)[number]["valor"];
export const textoTipoIniciativa = (t: string | null | undefined) => TIPOS_INICIATIVA.find((x) => x.valor === t)?.texto ?? "Iniciativa";

/** Qué maneja cada área: Marketing → campañas; Academy → talleres y cursos. */
export function iniciativasDeArea(clave: string | null | undefined) {
  if (clave === "marketing") return { titulo: "Campañas", singular: "campaña", nuevo: "Nueva campaña", tipos: ["campana"] as TipoIniciativa[] };
  if (clave === "academy") return { titulo: "Talleres y cursos", singular: "taller o curso", nuevo: "Nuevo taller o curso", tipos: ["taller", "curso"] as TipoIniciativa[] };
  return { titulo: "Iniciativas", singular: "iniciativa", nuevo: "Nueva iniciativa", tipos: ["otro"] as TipoIniciativa[] };
}

export type Iniciativa = {
  id: string;
  area_id: string;
  tipo: TipoIniciativa;
  nombre: string;
  descripcion: string | null;
  estado: "activa" | "terminada";
  fecha_inicio: string | null;
  fecha_fin: string | null;
  creado_en: string;
  /** Evento del que salió (un evento de Academy de tipo taller o curso crea su taller/curso). */
  evento_id?: string | null;
};
