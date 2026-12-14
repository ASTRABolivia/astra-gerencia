export type Rol = "admin" | "jefe" | "miembro";
export type EstadoTarea = "pendiente" | "en_progreso" | "en_revision" | "completada" | "bloqueada";
export type Prioridad = "baja" | "media" | "alta";

export type Area = {
  id: string;
  nombre: string;
  descripcion: string | null;
  /** Clave fija de las áreas con vista propia: "arl", "academy", "marketing", "finanzas". */
  clave: string | null;
  creado_en: string;
};

export type RolArea = "jefe" | "miembro";
export type AreaResumen = Pick<Area, "id" | "nombre" | "clave">;
export type MiembroArea = { area_id: string; rol_area: RolArea; area: AreaResumen | null };
/** Máximo de áreas por persona. */
export const MAX_AREAS = 2;

export type Perfil = {
  id: string;
  email: string;
  nombre: string;
  rol: Rol;
  area_id: string | null;
  activo: boolean;
  debe_cambiar_clave: boolean;
  creado_en: string;
  /** Áreas a las que pertenece (máximo 2), con su rol en cada una. */
  areas: MiembroArea[];
};

export type PersonaResumen = { id: string; nombre: string; email: string };

export type Tarea = {
  id: string;
  titulo: string;
  descripcion: string | null;
  area_id: string;
  responsable_id: string | null;
  creado_por: string | null;
  fecha_inicio: string | null;
  fecha_entrega: string | null;
  estado: EstadoTarea;
  prioridad: Prioridad;
  avance: number;
  proyecto_id: string | null;
  /** Etapa dentro del proyecto de ARL. */
  fase: string | null;
  /** Campaña (Marketing), taller o curso (Academy). */
  iniciativa_id: string | null;
  /** Publicación de Marketing de la que sale la tarea (se actualiza sola desde la publicación). */
  pieza_id?: string | null;
  creado_en: string;
  actualizado_en: string;
  area: { id: string; nombre: string } | null;
  proyecto?: { id: string; nombre: string } | null;
  iniciativa?: { id: string; nombre: string; tipo: string } | null;
  responsable: PersonaResumen | null;
  creador: PersonaResumen | null;
  /** Responsable 2, 3… y Apoyo 1, 2… (el principal es responsable). */
  participantes?: { perfil_id: string; grado: "responsable" | "apoyo"; nivel: number; persona: PersonaResumen | null }[];
};

export type Nota = {
  id: string;
  tarea_id: string;
  autor_id: string | null;
  texto: string;
  creado_en: string;
  autor: PersonaResumen | null;
};

/** Resultado de una acción de formulario. */
export type Estado = { error?: string; ok?: string; clave?: string; correo?: string };

export const SELECT_TAREA =
  "id, titulo, descripcion, area_id, responsable_id, creado_por, proyecto_id, fase, iniciativa_id, pieza_id, fecha_inicio, fecha_entrega, estado, prioridad, avance, creado_en, actualizado_en, area:areas(id, nombre), proyecto:arl_proyectos(id, nombre), iniciativa:iniciativas(id, nombre, tipo), responsable:perfiles!tareas_responsable_id_fkey(id, nombre, email), creador:perfiles!tareas_creado_por_fkey(id, nombre, email), participantes:tarea_participantes(perfil_id, grado, nivel, persona:perfiles(id, nombre, email))";

export const SELECT_MIEMBROS = "area_id, rol_area, area:areas(id, nombre, clave)";
