import { tema, urlPortada } from "@/lib/academy-opciones";

/** Portada del curso: la foto subida, o un planeta dibujado con el color de su tema. */
export function Portada({ curso, className = "h-40" }: { curso: { titulo: string; tema: string; portada_path: string | null }; className?: string }) {
  const url = urlPortada(curso.portada_path);
  const t = tema(curso.tema);
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className={`w-full object-cover ${className}`} />;
  }
  // Posición del planeta según el título, para que no todas las portadas se vean iguales.
  const semilla = [...curso.titulo].reduce((s, c) => s + c.charCodeAt(0), 0);
  const tam = 70 + (semilla % 5) * 14;
  return (
    <div aria-hidden="true" className={`relative w-full overflow-hidden ${className}`} style={{ background: t.fondo }}>
      <svg viewBox="0 0 340 150" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <g fill="#ffffff" opacity="0.8">
          <circle cx="30" cy="30" r="1.2" /><circle cx="120" cy="20" r="1" /><circle cx="200" cy="60" r="1.3" />
          <circle cx="70" cy="110" r="1" /><circle cx="160" cy="125" r="1.1" /><circle cx="310" cy="25" r="1" />
        </g>
      </svg>
      <div className="absolute rounded-full" style={{ width: tam, height: tam, right: `${4 + (semilla % 4) * 5}%`, top: `${10 + (semilla % 3) * 10}%`, background: t.planeta }} />
      {semilla % 2 === 0 && (
        <div
          className="absolute rounded-[50%] border-2 border-dorado"
          style={{ width: tam * 2, height: tam * 0.45, right: `calc(${4 + (semilla % 4) * 5}% - ${tam / 2}px)`, top: `calc(${10 + (semilla % 3) * 10}% + ${tam * 0.28}px)`, transform: "rotate(-16deg)" }}
        />
      )}
    </div>
  );
}

