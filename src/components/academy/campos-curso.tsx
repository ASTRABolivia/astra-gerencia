import { campo, etiqueta } from "@/components/ui";
import { NIVELES, TEMAS, type Curso } from "@/lib/academy-opciones";

/** Campos compartidos para crear y editar un curso. */
export function CamposCurso({ curso, iniciativas }: { curso?: Curso; iniciativas: { id: string; nombre: string }[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className={`${etiqueta} sm:col-span-2`}>
        Título del curso
        <input name="titulo" defaultValue={curso?.titulo} required maxLength={140} className={campo} placeholder="Ej.: Marte: geología de otro mundo" />
      </label>
      <label className={`${etiqueta} sm:col-span-2`}>
        Resumen <span className="font-normal text-gris">(una o dos frases para la tarjeta del catálogo)</span>
        <textarea name="resumen" defaultValue={curso?.resumen} rows={2} maxLength={400} className={campo} />
      </label>
      <label className={etiqueta}>
        Tema
        <select name="tema" defaultValue={curso?.tema ?? "astronomia"} className={campo}>
          {TEMAS.map((t) => (
            <option key={t.clave} value={t.clave}>{t.nombre}</option>
          ))}
        </select>
      </label>
      <label className={etiqueta}>
        Nivel
        <select name="nivel" defaultValue={curso?.nivel ?? "basico"} className={campo}>
          {NIVELES.map((n) => (
            <option key={n.clave} value={n.clave}>{n.nombre}</option>
          ))}
        </select>
      </label>
      <label className={etiqueta}>
        Duración <span className="font-normal text-gris">(como quieras decirlo)</span>
        <input name="duracion_texto" defaultValue={curso?.duracion_texto} maxLength={60} className={campo} placeholder="Ej.: 4 semanas" />
      </label>
      <label className={etiqueta}>
        Curso del área <span className="font-normal text-gris">(opcional)</span>
        <select name="iniciativa_id" defaultValue={curso?.iniciativa_id ?? ""} className={campo}>
          <option value="">Sin vincular</option>
          {iniciativas.map((i) => (
            <option key={i.id} value={i.id}>{i.nombre}</option>
          ))}
        </select>
      </label>
      <label className={`${etiqueta} sm:col-span-2`}>
        Descripción{" "}
        <span className="font-normal text-gris">(qué se aprende y para quién es; deja una línea en blanco entre párrafos y empieza con «- » para hacer una lista)</span>
        <textarea name="descripcion" defaultValue={curso?.descripcion} rows={6} className={campo} />
      </label>
    </div>
  );
}
