export type Rol = "admin" | "jefe" | "miembro";
export type EstadoTarea = "pendiente" | "en_progreso" | "en_revision" | "completada" | "bloqueada";
export type Prioridad = "baja" | "media" | "alta";

export type Area = {
  id: string;
  nombre: string;
  descripcion: string | null;
  creado_en: string;
};

export type Perfil = {
  id: string;
  email: string;
  nombre: string;
  rol: Rol;
  area_id: string | null;
  activo: boolean;
  debe_cambiar_clave: boolean;
  creado_en: string;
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
  creado_en: string;
  actualizado_en: string;
  area: { id: string; nombre: string } | null;
  responsable: PersonaResumen | null;
  creador: PersonaResumen | null;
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
  "id, titulo, descripcion, area_id, responsable_id, creado_por, fecha_inicio, fecha_entrega, estado, prioridad, avance, creado_en, actualizado_en, area:areas(id, nombre), responsable:perfiles!tareas_responsable_id_fkey(id, nombre, email), creador:perfiles!tareas_creado_por_fkey(id, nombre, email)";

export type Adjunto = {
  id: string;
  tarea_id: string;
  autor_id: string | null;
  ruta: string;
  nombre: string;
  tipo: string;
  tamano: number;
  creado_en: string;
  autor: PersonaResumen | null;
  /** Link temporal (1 hora) para ver el archivo; lo genera el servidor. */
  url?: string | null;
};

export type Enlace = {
  id: string;
  tarea_id: string;
  autor_id: string | null;
  url: string;
  titulo: string | null;
  creado_en: string;
  autor: PersonaResumen | null;
};

/** Límites de archivos (deben coincidir con el bucket "adjuntos" en Supabase). */
export const MAX_ARCHIVO = 50 * 1024 * 1024;
export const BUCKET_ADJUNTOS = "adjuntos";
