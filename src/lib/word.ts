import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { strToU8, unzipSync, zipSync } from "fflate";

/*
 * Documentos de Word con el membrete oficial de ASTRA Bolivia.
 * Se parte de plantillas/membrete-astra.docx (encabezado con logo y datos, pie con la onda roja y azul)
 * y solo se reemplaza el cuerpo del documento.
 */

const NOCHE = "0D0D1A";
const ROJO = "C8102E";
const GRIS = "5D6178";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

type Texto = { t: string; negrita?: boolean; color?: string; tam?: number; cursiva?: boolean };

function run({ t, negrita, color, tam, cursiva }: Texto): string {
  const props = [
    '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/>',
    negrita ? "<w:b/><w:bCs/>" : "",
    cursiva ? "<w:i/><w:iCs/>" : "",
    color ? `<w:color w:val="${color}"/>` : "",
    tam ? `<w:sz w:val="${tam * 2}"/><w:szCs w:val="${tam * 2}"/>` : "",
  ].join("");
  // Saltos de línea dentro del texto → <w:br/>
  const partes = t.split(/\r?\n/).map((linea) => `<w:t xml:space="preserve">${esc(linea)}</w:t>`);
  return `<w:r><w:rPr>${props}</w:rPr>${partes.join("<w:br/>")}</w:r>`;
}

type Parrafo = { textos: Texto[]; alinear?: "left" | "center" | "right" | "both"; antes?: number; despues?: number; borde?: boolean };

export function parrafo({ textos, alinear, antes = 0, despues = 120, borde }: Parrafo): string {
  const pPr = [
    `<w:spacing w:before="${antes}" w:after="${despues}"/>`,
    alinear ? `<w:jc w:val="${alinear}"/>` : "",
    borde ? `<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="${ROJO}"/></w:pBdr>` : "",
  ].join("");
  return `<w:p><w:pPr>${pPr}</w:pPr>${textos.map(run).join("")}</w:p>`;
}

export const titulo = (t: string, sub?: string) =>
  parrafo({ textos: [{ t: t.toUpperCase(), negrita: true, color: NOCHE, tam: 16 }], alinear: "center", despues: sub ? 40 : 240 }) +
  (sub ? parrafo({ textos: [{ t: sub, color: GRIS, tam: 10 }], alinear: "center", despues: 240 }) : "");

export const subtitulo = (t: string) =>
  parrafo({ textos: [{ t: t.toUpperCase(), negrita: true, color: ROJO, tam: 11 }], antes: 200, despues: 100, borde: true });

export const texto = (t: string, extra: Partial<Texto> = {}) => parrafo({ textos: [{ t, tam: 10, ...extra }], alinear: "both" });

type Celda = { t: string; negrita?: boolean; alinear?: "left" | "center" | "right"; fondo?: string; color?: string };

/** Tabla con anchos en twips (1 cm ≈ 567). */
export function tabla(anchos: number[], filas: Celda[][], { encabezado = true, bordes = true } = {}): string {
  const borde = bordes
    ? `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((b) => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="D9DCE6"/>`).join("")}</w:tblBorders>`
    : `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((b) => `<w:${b} w:val="nil"/>`).join("")}</w:tblBorders>`;
  const grid = anchos.map((a) => `<w:gridCol w:w="${a}"/>`).join("");
  const trs = filas
    .map((fila, i) => {
      const cab = encabezado && i === 0;
      const tcs = fila
        .map((c, j) => {
          const fondo = cab ? NOCHE : c.fondo;
          return `<w:tc><w:tcPr><w:tcW w:w="${anchos[j]}" w:type="dxa"/>${fondo ? `<w:shd w:val="clear" w:color="auto" w:fill="${fondo}"/>` : ""}<w:vAlign w:val="center"/></w:tcPr>${parrafo({
            textos: [{ t: c.t, negrita: cab || c.negrita, color: cab ? "FFFFFF" : c.color, tam: cab ? 9 : 9.5 }],
            alinear: c.alinear,
            antes: 40,
            despues: 40,
          })}</w:tc>`;
        })
        .join("");
      return `<w:tr>${cab ? '<w:trPr><w:tblHeader/></w:trPr>' : ""}${tcs}</w:tr>`;
    })
    .join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="${anchos.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:jc w:val="center"/>${borde}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${trs}</w:tbl>`;
}

/** Bloque de firmas (líneas con nombre y cargo debajo). */
export function firmas(lista: { nombre: string; cargo: string }[]): string {
  const ancho = Math.floor(9340 / lista.length);
  const filas: Celda[][] = [
    lista.map(() => ({ t: "\n\n\n_______________________________", alinear: "center" as const })),
    lista.map((f) => ({ t: f.nombre, negrita: true, alinear: "center" as const })),
    lista.map((f) => ({ t: f.cargo, alinear: "center" as const, color: GRIS })),
  ];
  return parrafo({ textos: [], antes: 360, despues: 0 }) + tabla(lista.map(() => ancho), filas, { encabezado: false, bordes: false });
}

export const ANCHO_UTIL = 9340; // ancho útil de la hoja carta con los márgenes de la plantilla (twips)

let plantilla: Promise<Uint8Array> | null = null;
const leerPlantilla = () => (plantilla ??= readFile(path.join(process.cwd(), "plantillas", "membrete-astra.docx")).then((b) => new Uint8Array(b)));

/** Arma el .docx: membrete de la plantilla + el cuerpo dado (XML de párrafos y tablas). */
export async function documentoWord(cuerpo: string, { titulo: tituloDoc = "Documento ASTRA Bolivia" } = {}): Promise<Uint8Array> {
  const archivos = unzipSync(await leerPlantilla());
  const original = new TextDecoder().decode(archivos["word/document.xml"]);
  const inicio = original.slice(0, original.indexOf("<w:body>") + "<w:body>".length);
  const sectPr = original.slice(original.lastIndexOf("<w:sectPr"), original.lastIndexOf("</w:body>"));
  archivos["word/document.xml"] = strToU8(`${inicio}${cuerpo}${sectPr}</w:body></w:document>`);
  const core = archivos["docProps/core.xml"];
  if (core) {
    const c = new TextDecoder().decode(core).replace(/<dc:title>[^<]*<\/dc:title>/, "");
    archivos["docProps/core.xml"] = strToU8(c.replace("</cp:coreProperties>", `<dc:title>${esc(tituloDoc)}</dc:title></cp:coreProperties>`));
  }
  return zipSync(archivos, { level: 6 });
}

/** Respuesta de descarga para un .docx. */
export function descargaWord(datos: Uint8Array, nombre: string): Response {
  const seguro = nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "-").slice(0, 90);
  return new Response(datos as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${seguro}"`,
      "Cache-Control": "no-store",
    },
  });
}

// ---------- Monto en letras (Bs) ----------

const UNIDADES = ["", "un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiún", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const DECENAS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const CENTENAS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

function menosDeMil(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cien";
  const c = Math.floor(n / 100);
  const r = n % 100;
  const resto = r < 30 ? UNIDADES[r] : `${DECENAS[Math.floor(r / 10)]}${r % 10 ? ` y ${UNIDADES[r % 10]}` : ""}`;
  return [CENTENAS[c], resto].filter(Boolean).join(" ");
}

/** 1500.5 → "Un mil quinientos 50/100 Bolivianos" (como en los documentos bolivianos). */
export function montoEnLetras(monto: number): string {
  const entero = Math.floor(Math.abs(monto) + 1e-9);
  const centavos = Math.round((Math.abs(monto) - entero) * 100);
  const millones = Math.floor(entero / 1_000_000);
  const miles = Math.floor((entero % 1_000_000) / 1000);
  const resto = entero % 1000;
  const partes: string[] = [];
  if (millones) partes.push(millones === 1 ? "un millón" : `${menosDeMil(millones)} millones`);
  if (miles) partes.push(`${menosDeMil(miles)} mil`);
  if (resto) partes.push(menosDeMil(resto));
  const letras = partes.join(" ") || "cero";
  const t = `${letras} ${String(centavos).padStart(2, "0")}/100 Bolivianos`;
  return t.charAt(0).toUpperCase() + t.slice(1);
}
