/* eslint-disable @next/next/no-img-element */

/**
 * Foto del estudiante o, si no tiene, un avatar infantil y minimalista (astronautas y científicos)
 * que sale siempre igual para la misma persona (se elige con su id).
 */

const FONDOS = ["#44ae97", "#7cc4f2", "#f6d18b", "#f29e8e", "#b79cf0", "#8fd694", "#ffb86b", "#6fb1fc"];
const PIELES = ["#f6d2b3", "#e8b48f", "#c98e64", "#9c6a45"];
const PELO = ["#3b2a20", "#0c1225", "#7a4a2a", "#c98a3c"];
const DETALLE = ["#b8141f", "#0c1225", "#44ae97", "#ff7a59"];

function semilla(texto: string) {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
  return h >>> 0;
}

function Dibujo({ id }: { id: string }) {
  const h = semilla(id);
  const tipo = h % 4;
  const fondo = FONDOS[(h >>> 3) % FONDOS.length];
  const piel = PIELES[(h >>> 7) % PIELES.length];
  const pelo = PELO[(h >>> 10) % PELO.length];
  const detalle = DETALLE[(h >>> 13) % DETALLE.length];
  const linea = "#0c1225";

  return (
    <svg viewBox="0 0 64 64" aria-hidden className="h-full w-full">
      <rect width="64" height="64" fill={fondo} />
      {/* Estrellitas del fondo */}
      <circle cx="10" cy="12" r="1.3" fill="#ffffff" opacity=".8" />
      <circle cx="54" cy="16" r="1" fill="#ffffff" opacity=".8" />
      <path d="M52 44l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1z" fill="#ffffff" opacity=".85" />

      {tipo < 2 ? (
        // Astronauta (casco blanco con visor de color)
        <>
          <path d="M13 64c0-11 8.5-17 19-17s19 6 19 17z" fill="#ffffff" stroke={linea} strokeWidth="1.5" />
          <rect x="26" y="52" width="12" height="7" rx="2" fill={detalle} />
          <circle cx="29" cy="55.5" r="1" fill="#ffffff" />
          <circle cx="35" cy="55.5" r="1" fill="#ffffff" />
          <line x1="32" y1="15" x2="32" y2="9" stroke={linea} strokeWidth="1.5" />
          <circle cx="32" cy="8" r="2.4" fill={detalle} />
          <circle cx="32" cy="30" r="15" fill="#ffffff" stroke={linea} strokeWidth="1.5" />
          <rect x="20.5" y="23" width="23" height="15" rx="7.5" fill={tipo === 0 ? "#1b2440" : "#f6d18b"} stroke={linea} strokeWidth="1.2" />
          {tipo === 0 ? (
            <>
              <path d="M24.5 27.5q3-2.5 6.5-1.6" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" fill="none" opacity=".85" />
              <circle cx="38" cy="33" r="1.1" fill="#ffffff" opacity=".7" />
            </>
          ) : (
            <>
              <circle cx="28" cy="30" r="1.6" fill={linea} />
              <circle cx="36" cy="30" r="1.6" fill={linea} />
              <path d="M29 34q3 2.2 6 0" stroke={linea} strokeWidth="1.5" strokeLinecap="round" fill="none" />
            </>
          )}
        </>
      ) : (
        // Científica / científico (bata blanca y lentes de laboratorio)
        <>
          <path d="M12 64c0-12 9-18 20-18s20 6 20 18z" fill="#ffffff" stroke={linea} strokeWidth="1.5" />
          <path d="M26 47l6 9 6-9" fill={detalle} stroke={linea} strokeWidth="1.2" strokeLinejoin="round" />
          <rect x="40" y="54" width="5" height="6" rx="1" fill="#7cc4f2" stroke={linea} strokeWidth="1" />
          <circle cx="32" cy="31" r="12" fill={piel} stroke={linea} strokeWidth="1.5" />
          {tipo === 2 ? (
            // Pelo con dos moños
            <>
              <circle cx="19.5" cy="20" r="5" fill={pelo} />
              <circle cx="44.5" cy="20" r="5" fill={pelo} />
              <path d="M20 29c0-8 5.5-12 12-12s12 4 12 12c-4-3.5-8-5-12-5s-8 1.5-12 5z" fill={pelo} />
            </>
          ) : (
            // Pelo corto y despeinado
            <path d="M20 29c-1-8 4-13 12-13 5 0 9 2 11 5l-2 1 3 2c-4-1-8-2-12-1-5 1-9 3-12 6z" fill={pelo} />
          )}
          {/* Lentes de laboratorio */}
          <line x1="20.5" y1="30" x2="43.5" y2="30" stroke={linea} strokeWidth="1.5" />
          <circle cx="27" cy="30.5" r="4.3" fill="#e8f5fa" stroke={linea} strokeWidth="1.5" />
          <circle cx="37" cy="30.5" r="4.3" fill="#e8f5fa" stroke={linea} strokeWidth="1.5" />
          <circle cx="27.5" cy="31" r="1.4" fill={linea} />
          <circle cx="37.5" cy="31" r="1.4" fill={linea} />
          <path d="M28.5 37.5q3.5 2.6 7 0" stroke={linea} strokeWidth="1.5" strokeLinecap="round" fill="none" />
        </>
      )}
    </svg>
  );
}

export function AvatarEstudiante({
  id,
  nombre,
  foto,
  tamano = "md",
}: {
  id: string;
  nombre: string;
  /** URL firmada de la foto (si tiene). */
  foto?: string | null;
  tamano?: "sm" | "md" | "lg";
}) {
  const clase = { sm: "size-9", md: "size-12", lg: "size-24" }[tamano];
  return (
    <span className={`${clase} inline-block shrink-0 overflow-hidden rounded-full ring-2 ring-white`} title={nombre}>
      {foto ? <img src={foto} alt={`Foto de ${nombre}`} className="h-full w-full object-cover" /> : <Dibujo id={id} />}
    </span>
  );
}
