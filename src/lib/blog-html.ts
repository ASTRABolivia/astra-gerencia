import "server-only";
import sanitizeHtml from "sanitize-html";

/**
 * Deja en el texto del artículo solo lo que el editor produce y la web sabe mostrar
 * (párrafos, subtítulos, negrita, resaltado, enlaces, listas, citas, frase destacada,
 * "¿Sabías que…?", imágenes con pie y separadores). Todo lo demás se quita.
 * La web vuelve a limpiar el texto al publicarlo.
 */
export function limpiarHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ["p", "h2", "h3", "strong", "em", "u", "s", "mark", "a", "ul", "ol", "li", "blockquote", "aside", "figure", "img", "figcaption", "hr", "br"],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt"],
      blockquote: ["class"],
      aside: ["class"],
    },
    allowedClasses: { blockquote: ["destacado"], aside: ["sabias-que"] },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: process.env.NODE_ENV === "production" ? ["https"] : ["https", "http"] },
    transformTags: {
      b: "strong",
      i: "em",
      h1: "h2",
      h4: "h3",
      a: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, target: "_blank", rel: "noopener noreferrer" },
      }),
    },
    exclusiveFilter: (frame) => frame.tag === "img" && !frame.attribs.src,
  }).trim();
}

/** ¿Tiene texto o imágenes de verdad (no solo párrafos vacíos)? */
export function tieneContenido(html: string): boolean {
  return /<img\s/i.test(html) || html.replace(/<[^>]+>/g, "").trim().length > 0;
}
