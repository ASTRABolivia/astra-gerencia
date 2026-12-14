/*
 * Lee montos escritos a mano, al estilo boliviano o al estilo inglés:
 *   "1.500"      → 1500     (punto de miles, sin decimales)
 *   "1.500,50"   → 1500.5
 *   "1500,5"     → 1500.5
 *   "1,500.50"   → 1500.5
 *   "8880.80"    → 8880.8
 *   "Bs 2.000"   → 2000
 * Antes, "1.500" se guardaba como 1,5 (el punto se tomaba como decimal).
 */
export function leerMonto(entrada: string): number {
  let t = entrada.replace(/\s|bs\.?/gi, "");
  if (!t) return NaN;
  const ultimoPunto = t.lastIndexOf(".");
  const ultimaComa = t.lastIndexOf(",");
  if (ultimoPunto >= 0 && ultimaComa >= 0) {
    // Los dos: el que va al final es el separador decimal.
    t = ultimaComa > ultimoPunto ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  } else if (ultimaComa >= 0) {
    // Solo comas: "1,500,000" son miles; "1500,5" es decimal.
    t = /^\d{1,3}(,\d{3}){2,}$/.test(t) ? t.replace(/,/g, "") : t.replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(t)) {
    // Solo puntos en grupos de tres: "1.500", "12.000", "1.500.000" son miles.
    t = t.replace(/\./g, "");
  }
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
