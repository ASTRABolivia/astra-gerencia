/**
 * Blog de la web (astrabolivia.org/blog): opciones que usan el servidor y el navegador.
 * Las categorías y colores son los mismos de la web (astra-web: src/data/blog.ts).
 */

export const URL_WEB = "https://astrabolivia.org";

export type IdCategoria = "sector" | "astra" | "academy" | "rocket-lab" | "world" | "oas";

export const CATEGORIAS_BLOG: { id: IdCategoria; etiqueta: string; fondo: string; texto: string; descripcion: string }[] = [
  { id: "sector", etiqueta: "Sector aeroespacial", fondo: "#CFFAFE", texto: "#155E75", descripcion: "Ciencia y noticias del espacio en Bolivia y el mundo" },
  { id: "astra", etiqueta: "ASTRA Bolivia", fondo: "#E0E7FF", texto: "#3730A3", descripcion: "Nuestros avances como institución" },
  { id: "academy", etiqueta: "ASTRA Academy", fondo: "#DBEAFE", texto: "#1E40AF", descripcion: "Astronomía y ciencias de la Tierra · 8 a 17 años" },
  { id: "rocket-lab", etiqueta: "ASTRA Rocket Lab", fondo: "#FFEDD5", texto: "#9A3412", descripcion: "Robótica, ingeniería y cohetes a escala · 10 a 18 años" },
  { id: "world", etiqueta: "ASTRA World", fondo: "#EDE9FE", texto: "#5B21B6", descripcion: "Talleres en Bolivia y el exterior con fundaciones y ONGs" },
  { id: "oas", etiqueta: "OAS by ASTRA", fondo: "#D1FAE5", texto: "#065F46", descripcion: "Rama STEM con FESA · 12 a 18 años" },
];

export const categoriaBlog = (id: string) => CATEGORIAS_BLOG.find((c) => c.id === id) ?? CATEGORIAS_BLOG[1];

export type EstadoArticulo = "borrador" | "publicado";

export interface ArticuloBlog {
  id: string;
  slug: string;
  titulo: string;
  bajada: string;
  categoria: IdCategoria;
  contenido_html: string;
  contenido_json: unknown;
  portada_url: string | null;
  portada_alt: string;
  autor_nombre: string;
  autor_cargo: string;
  autor_foto_url: string | null;
  destacado: boolean;
  estado: EstadoArticulo;
  fecha: string;
  publicado_en: string | null;
  creado_por: string | null;
  creado_en: string;
  actualizado_en: string;
}

/** Lo que el editor manda a guardar. */
export interface CambiosArticulo {
  titulo: string;
  bajada: string;
  categoria: IdCategoria;
  slug: string;
  fecha: string;
  portada_url: string | null;
  portada_alt: string;
  autor_nombre: string;
  autor_cargo: string;
  autor_foto_url: string | null;
  destacado: boolean;
  contenido_html: string;
  contenido_json: unknown;
}

/** "Mi título con Tildes" → "mi-titulo-con-tildes" (sin la palabra "volver", que la web reserva). */
export function aSlug(texto: string): string {
  return (
    texto
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/volver/g, "regresar")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80)
      .replace(/-+$/g, "") || "articulo"
  );
}

export const SLUG_VALIDO = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Minutos de lectura (~200 palabras por minuto), como en la web. */
export function minutosDeLectura(html: string): number {
  const palabras = html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(palabras / 200));
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** "2026-12-15" → "15 de diciembre de 2026" */
export function fechaArticulo(iso: string): string {
  const [a, m, d] = iso.split("-").map(Number);
  return a && m && d ? `${d} de ${MESES[m - 1]} de ${a}` : iso;
}
