// Opciones y utilidades de los cursos en línea de ASTRA Academy (código interno "nexus") que también usa el navegador (sin código de servidor).

export type EstadoCurso = "borrador" | "revision" | "publicado" | "archivado";
export type Nivel = "basico" | "intermedio" | "avanzado";
export type TipoLeccion = "video" | "lectura" | "reto";

export type Curso = {
  id: string;
  slug: string;
  titulo: string;
  resumen: string;
  descripcion: string;
  tema: string;
  nivel: Nivel;
  duracion_texto: string;
  portada_path: string | null;
  estado: EstadoCurso;
  destacado: boolean;
  iniciativa_id: string | null;
  creado_por: string | null;
  publicado_en: string | null;
  creado_en: string;
};

export type Leccion = {
  id: string;
  modulo_id: string;
  curso_id: string;
  titulo: string;
  tipo: TipoLeccion;
  duracion_min: number | null;
  vista_previa: boolean;
  orden: number;
};
export type Modulo = { id: string; curso_id: string; titulo: string; orden: number; lecciones: Leccion[] };
export type CursoConTemario = Curso & { modulos: Modulo[] };
export type Recurso = { id: string; leccion_id: string; nombre: string; archivo_path: string | null; enlace: string | null };

export const SELECT_CURSO =
  "id, slug, titulo, resumen, descripcion, tema, nivel, duracion_texto, portada_path, estado, destacado, iniciativa_id, creado_por, publicado_en, creado_en";
export const SELECT_LECCION = "id, modulo_id, curso_id, titulo, tipo, duracion_min, vista_previa, orden";
export const SELECT_TEMARIO = `${SELECT_CURSO}, modulos:nx_modulos(id, curso_id, titulo, orden, lecciones:nx_lecciones(${SELECT_LECCION}))`;

/** Ordena módulos y lecciones por su campo `orden`. */
export function ordenarTemario<T extends { modulos: Modulo[] }>(curso: T): T {
  const modulos = [...(curso.modulos ?? [])]
    .sort((a, b) => a.orden - b.orden)
    .map((m) => ({ ...m, lecciones: [...(m.lecciones ?? [])].sort((a, b) => a.orden - b.orden) }));
  return { ...curso, modulos };
}

export const TEMAS: { clave: string; nombre: string; fondo: string; planeta: string }[] = [
  { clave: "astronomia", nombre: "Astronomía", fondo: "#141a45", planeta: "#f6d18b" },
  { clave: "coheteria", nombre: "Cohetería", fondo: "#000422", planeta: "#c53f2f" },
  { clave: "planetaria", nombre: "Ciencias planetarias", fondo: "#141a45", planeta: "#d9653b" },
  { clave: "astrobiologia", nombre: "Astrobiología", fondo: "#0b2a3a", planeta: "#3fb6a8" },
  { clave: "fisica", nombre: "Física", fondo: "#000422", planeta: "#e4e6ee" },
  { clave: "satelites", nombre: "Satélites", fondo: "#141a45", planeta: "#5b7bd5" },
  { clave: "otro", nombre: "Otros temas", fondo: "#141a45", planeta: "#b5403a" },
];
export const tema = (clave: string) => TEMAS.find((t) => t.clave === clave) ?? TEMAS[TEMAS.length - 1];

export const NIVELES: { clave: Nivel; nombre: string }[] = [
  { clave: "basico", nombre: "Básico" },
  { clave: "intermedio", nombre: "Intermedio" },
  { clave: "avanzado", nombre: "Avanzado" },
];
export const textoNivel = (n: string) => NIVELES.find((x) => x.clave === n)?.nombre ?? n;

export const TIPOS_LECCION: { clave: TipoLeccion; nombre: string }[] = [
  { clave: "video", nombre: "Video" },
  { clave: "lectura", nombre: "Lectura" },
  { clave: "reto", nombre: "Reto práctico" },
];
export const textoTipo = (t: string) => TIPOS_LECCION.find((x) => x.clave === t)?.nombre ?? t;

export const ESTADOS_CURSO: { clave: EstadoCurso; nombre: string; clase: string; detalle: string }[] = [
  { clave: "borrador", nombre: "Borrador", clase: "bg-[#fdf1d9] text-noche", detalle: "Solo lo ve el equipo del curso." },
  { clave: "revision", nombre: "En revisión", clase: "bg-sky-100 text-sky-900", detalle: "Espera el visto bueno del jefe de Academy." },
  { clave: "publicado", nombre: "Publicado", clase: "bg-emerald-100 text-emerald-800", detalle: "Está en el catálogo: cualquiera puede inscribirse." },
  { clave: "archivado", nombre: "Archivado", clase: "bg-slate-200 text-slate-700", detalle: "Ya no está en el catálogo; sus inscritos lo siguen viendo." },
];
export const estadoCurso = (e: string) => ESTADOS_CURSO.find((x) => x.clave === e) ?? ESTADOS_CURSO[0];

/** "Marte: geología de otro mundo" → "marte-geologia-de-otro-mundo" */
export function crearSlug(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70)
    .replace(/-+$/g, "");
}

/**
 * Saca el id de un video de YouTube de cualquier enlace habitual:
 * youtu.be/ID, youtube.com/watch?v=ID, /embed/ID, /shorts/ID, /live/ID.
 */
export function idYoutube(enlace: string | null | undefined): string | null {
  if (!enlace) return null;
  let u: URL;
  try {
    u = new URL(enlace.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\.|^m\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const [, tipo, valor] = u.pathname.split("/");
      if (["embed", "shorts", "live", "v"].includes(tipo)) id = valor;
    }
  }
  return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
}

/** Reproductor de YouTube sin cookies de seguimiento y sin videos sugeridos de otros canales. */
export const urlReproductor = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`;

/** URL pública de una portada (bucket nexus-portadas). */
export function urlPortada(path: string | null) {
  if (!path) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/nexus-portadas/${path}`;
}

/** Dirección del portal de estudiantes (para los enlaces "Ver como estudiante"). */
export const URL_NEXUS = (process.env.NEXT_PUBLIC_URL_NEXUS ?? "/academy").replace(/\/$/, "");
