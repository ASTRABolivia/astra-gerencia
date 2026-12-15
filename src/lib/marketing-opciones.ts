/*
 * Marketing y Comunicación: opciones y tipos (se pueden usar también en el navegador).
 */
import type { PersonaResumen } from "./tipos";

type Opcion<T extends string = string> = { valor: T; texto: string };

/** Los 4 pilares de contenido, con sus colores. */
export const PILARES = [
  { valor: "divulgacion", texto: "Divulgación", punto: "bg-[#378ADD]", chip: "bg-[#E6F1FB] text-[#0C447C]", detalle: "Ciencia y espacio para todos" },
  { valor: "promocion", texto: "Promoción", punto: "bg-[#D85A30]", chip: "bg-[#FAECE7] text-[#712B13]", detalle: "Talleres, cursos y servicios" },
  { valor: "educacion", texto: "Educación", punto: "bg-[#BA7517]", chip: "bg-[#FAEEDA] text-[#633806]", detalle: "Aprender algo nuevo" },
  { valor: "fidelizacion", texto: "Fidelización", punto: "bg-[#1D9E75]", chip: "bg-[#E1F5EE] text-[#085041]", detalle: "Comunidad, clientes y público" },
] as const;
export type Pilar = (typeof PILARES)[number]["valor"];

export const FORMATOS = [
  { valor: "grafica", texto: "Gráfica", plural: "Gráficas", icono: "▣" },
  { valor: "carrusel", texto: "Carrusel", plural: "Carruseles", icono: "▤" },
  { valor: "post", texto: "Post", plural: "Posts", icono: "□" },
  { valor: "divulgativo", texto: "Divulgativo", plural: "Divulgativos", icono: "✦" },
  { valor: "blog", texto: "Blog", plural: "Blogs", icono: "✎" },
  { valor: "video_corto", texto: "Video corto", plural: "Videos cortos", icono: "▶" },
  { valor: "video_largo", texto: "Video largo", plural: "Videos largos", icono: "▶▶" },
] as const;
export type Formato = (typeof FORMATOS)[number]["valor"];
/** Formatos de imagen: cuentan para la meta mensual de gráficas. */
export const FORMATOS_GRAFICOS: readonly string[] = ["grafica", "carrusel", "post"];

/** Proporciones (ratios) de la publicación; se pueden elegir varias. */
export const RATIOS = [
  { valor: "9:16", texto: "9:16", detalle: "Vertical · reels, historias, TikTok" },
  { valor: "16:9", texto: "16:9", detalle: "Horizontal · YouTube, pantallas" },
  { valor: "3:4", texto: "3:4", detalle: "Feed de Instagram" },
] as const;
export type Ratio = (typeof RATIOS)[number]["valor"];

/** Meta mensual (desde enero de 2027). Los videos largos no tienen meta fija. */
export const META_MES: Partial<Record<Formato, number>> = { grafica: 12, video_corto: 12 };
export const INICIO_METAS = "2027-01";
/** Una sesión de grabación cada 2 semanas, con 6 reels. */
export const REELS_POR_SESION = 6;

export const REDES = [
  { valor: "instagram", texto: "Instagram", corto: "IG" },
  { valor: "facebook", texto: "Facebook", corto: "FB" },
  { valor: "tiktok", texto: "TikTok", corto: "TT" },
  { valor: "youtube", texto: "YouTube", corto: "YT" },
  { valor: "linkedin", texto: "LinkedIn", corto: "IN" },
  { valor: "wa_estados", texto: "Estados de WhatsApp", corto: "WA" },
  { valor: "wa_grupos", texto: "Grupos de WhatsApp", corto: "WG" },
] as const;
export type Red = (typeof REDES)[number]["valor"];

/** Qué área se promociona. Las alianzas (Fundación Patiño, UMSS…) van en "institucional" con su aliado. */
export const PROMOCIONA = [
  { valor: "academy", texto: "Academy" },
  { valor: "arl", texto: "ARL" },
  { valor: "oas", texto: "OAS" },
  { valor: "astra_world", texto: "ASTRA World" },
  { valor: "institucional", texto: "ASTRA institucional" },
] as const;
export type Promociona = (typeof PROMOCIONA)[number]["valor"];

export const ESTADOS_PIEZA = [
  { valor: "idea", texto: "Idea", clase: "bg-[#eef0f5] text-noche" },
  { valor: "produccion", texto: "En producción", clase: "bg-sky-100 text-sky-800" },
  { valor: "revision", texto: "Para visto bueno", clase: "bg-violet-100 text-violet-800" },
  { valor: "cambios", texto: "Con cambios", clase: "bg-amber-100 text-amber-800" },
  { valor: "aprobado", texto: "Aprobado", clase: "bg-emerald-100 text-emerald-800" },
  { valor: "programado", texto: "Programado", clase: "bg-emerald-600 text-white" },
  { valor: "publicado", texto: "Publicado", clase: "bg-noche text-white" },
] as const;
export type EstadoPieza = (typeof ESTADOS_PIEZA)[number]["valor"];

export const MOMENTOS = [
  { valor: "antes", texto: "Antes (expectativa)" },
  { valor: "durante", texto: "Durante (cobertura)" },
  { valor: "despues", texto: "Después (agradecimiento)" },
] as const;

export const ROLES_MKT = [
  { valor: "produccion_audiovisual", texto: "Producción audiovisual", detalle: "Ve las sesiones de grabación y escribe los guiones" },
  { valor: "diseno_grafico", texto: "Diseño gráfico", detalle: "Recibe las gráficas" },
  { valor: "edicion_video", texto: "Edición de video", detalle: "Recibe los videos para editar" },
  { valor: "gestion_redes", texto: "Gestión de redes", detalle: "Ve las grabaciones, programa y publica" },
  { valor: "divulgador", texto: "Divulgador(a)", detalle: "Presenta y explica en los videos; ve las grabaciones y sus guiones" },
] as const;
export type RolMkt = (typeof ROLES_MKT)[number]["valor"];

export const TIPOS_EVENTO = [
  { valor: "taller", texto: "Taller" },
  { valor: "curso", texto: "Curso" },
  { valor: "certificados", texto: "Entrega de certificados" },
  { valor: "observacion", texto: "Observación astronómica" },
  { valor: "lanzamiento", texto: "Lanzamiento" },
  { valor: "feria", texto: "Feria o exposición" },
  { valor: "visita", texto: "Visita" },
  { valor: "otro", texto: "Otro" },
] as const;

export const ESTADOS_GUION = [
  { valor: "pendiente", texto: "Guion pendiente", clase: "bg-[#eef0f5] text-noche" },
  { valor: "revision", texto: "Guion para visto bueno", clase: "bg-violet-100 text-violet-800" },
  { valor: "cambios", texto: "Guion con cambios", clase: "bg-amber-100 text-amber-800" },
  { valor: "aprobado", texto: "Guion aprobado", clase: "bg-emerald-100 text-emerald-800" },
] as const;

export function op<T extends Opcion>(lista: readonly T[], v: string | null | undefined): T {
  return lista.find((o) => o.valor === v) ?? lista[lista.length - 1];
}
export const esDe = (lista: readonly Opcion[], v: string) => lista.some((o) => o.valor === v);

export type Evento = {
  id: string;
  area_id: string;
  titulo: string;
  tipo: string;
  fecha: string;
  hora: string | null;
  fecha_fin: string | null;
  lugar: string | null;
  descripcion: string | null;
  creado_por: string | null;
  area?: { id: string; nombre: string; clave: string | null } | null;
};
export const SELECT_EVENTO = "*, area:areas(id, nombre, clave)";

export type Pieza = {
  id: string;
  titulo: string;
  formato: Formato;
  pilar: Pilar;
  promociona: Promociona | null;
  aliado: string | null;
  redes: Red[];
  iniciativa_id: string | null;
  evento_id: string | null;
  momento: string | null;
  fecha: string | null;
  hora: string | null;
  /** Proporciones: 9:16, 16:9, 3:4 (varias). */
  ratios: Ratio[];
  /** Cuándo el responsable entrega al jefe. */
  fecha_entrega: string | null;
  /** Cuenta con la que sale en colaboración (p. ej. @fundacionpatino). */
  colaboracion: string | null;
  /** Cuentas etiquetadas, como se escriban (p. ej. "@umss, @nasa"). */
  etiquetas: string | null;
  /** Link de una publicación de referencia. */
  referencia_link: string | null;
  estado: EstadoPieza;
  responsable_id: string | null;
  copy: string | null;
  nota_revision: string | null;
  link: string | null;
  video_id: string | null;
  aprobado_en: string | null;
  creado_en: string;
  responsable?: PersonaResumen | null;
  campana?: { id: string; nombre: string } | null;
  evento?: { id: string; titulo: string; fecha: string } | null;
};
export const SELECT_PIEZA =
  "*, responsable:perfiles!mkt_piezas_responsable_id_fkey(id, nombre, email), campana:iniciativas(id, nombre), evento:eventos(id, titulo, fecha)";

/** Archivo de referencia de una publicación (vive en el Drive de ASTRA). */
export type ArchivoPieza = {
  id: string;
  pieza_id: string;
  drive_id: string;
  nombre: string;
  tipo: string | null;
  tamano: number | null;
  url: string;
  subido_por: string | null;
  subido_en: string;
};

/** "@umss, @nasa  @esa" → ["@umss", "@nasa", "@esa"] */
export const listaCuentas = (t: string | null | undefined) =>
  (t ?? "").split(/[\s,;]+/).map((c) => c.trim()).filter(Boolean).map((c) => (c.startsWith("@") ? c : `@${c}`));

export type Video = {
  id: string;
  grabacion_id: string;
  orden: number;
  titulo: string;
  descripcion: string | null;
  guion: string | null;
  estado_guion: (typeof ESTADOS_GUION)[number]["valor"];
  nota_revision: string | null;
  grabado: boolean;
  editado: boolean;
};

export type Grabacion = {
  id: string;
  titulo: string;
  fecha: string;
  hora: string | null;
  lugar: string | null;
  notas: string | null;
  productor_id: string | null;
  productor?: PersonaResumen | null;
  videos?: Video[];
};
export const SELECT_GRABACION =
  "*, productor:perfiles!mkt_grabaciones_productor_id_fkey(id, nombre, email), videos:mkt_grabacion_videos(*)";

/** "2027-01" → días del mes y nombre. */
export function mesInfo(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  const dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const primerDia = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7; // lunes = 0
  const nombre = new Intl.DateTimeFormat("es-BO", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(a, m - 1, 1)));
  const mover = (d: number) => {
    const f = new Date(Date.UTC(a, m - 1 + d, 1));
    return `${f.getUTCFullYear()}-${String(f.getUTCMonth() + 1).padStart(2, "0")}`;
  };
  return { dias, primerDia, nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), anterior: mover(-1), siguiente: mover(1), inicio: `${mes}-01`, fin: `${mes}-${String(dias).padStart(2, "0")}` };
}
export const hora5 = (h: string | null) => (h ? h.slice(0, 5) : "");
