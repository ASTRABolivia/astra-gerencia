import { campo, etiqueta } from "@/components/ui";
import { ASTRA_HOUSE, DIAS_SEMANA, NIVELES, diasDe, type Grupo } from "@/lib/academy-opciones";

type Persona = { id: string; nombre: string; email: string };

/** Campos para crear o editar un grupo presencial. */
export function CamposGrupo({
  grupo,
  mentores,
  iniciativas,
  colegios = [],
  colegioInicial = "",
}: {
  grupo?: Grupo;
  mentores: Persona[];
  iniciativas: { id: string; nombre: string }[];
  colegios?: string[];
  colegioInicial?: string;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className={etiqueta}>
        Colegio <span className="font-normal text-gris">(así aparece en el formulario)</span>
        <input name="colegio" required maxLength={120} list="colegios-academy" defaultValue={grupo?.colegio ?? colegioInicial} placeholder="Ej.: San Agustín o ASTRA House" className={campo} />
        <datalist id="colegios-academy">
          {[ASTRA_HOUSE, ...colegios.filter((c) => c !== ASTRA_HOUSE)].map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </label>
      <label className={etiqueta}>
        Cursos del grupo
        <select name="nivel" required defaultValue={grupo?.nivel ?? ""} className={campo}>
          <option value="" disabled>
            Elige…
          </option>
          {NIVELES.map((n) => (
            <option key={n.clave} value={n.clave}>
              {n.nombre}
            </option>
          ))}
        </select>
      </label>
      <label className={`${etiqueta} sm:col-span-2`}>
        Programa <span className="font-normal text-gris">(opcional; por defecto «ASTRA Academy»)</span>
        <input name="programa" maxLength={120} defaultValue={grupo?.programa === "ASTRA Academy" ? "" : grupo?.programa} placeholder="Ej.: Cohetería" className={campo} />
      </label>
      <label className={etiqueta}>
        Nombre del grupo <span className="font-normal text-gris">(opcional)</span>
        <input name="nombre" maxLength={60} defaultValue={grupo?.nombre} placeholder="Ej.: Grupo A" className={campo} />
      </label>
      <label className={etiqueta}>
        Mentor
        <select name="mentor_id" defaultValue={grupo?.mentor_id ?? ""} className={campo}>
          <option value="">Sin mentor todavía</option>
          {mentores.map((m) => (
            <option key={m.id} value={m.id}>{m.nombre || m.email}</option>
          ))}
        </select>
      </label>
      <fieldset className="sm:col-span-2">
        <legend className={etiqueta}>Días de clase</legend>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {DIAS_SEMANA.map((d) => (
            <label
              key={d}
              className="inline-flex min-h-10 cursor-pointer items-center rounded-full px-3.5 text-sm font-semibold text-noche ring-1 ring-linea transition has-[:checked]:bg-[#0c1225] has-[:checked]:text-white has-[:checked]:ring-[#0c1225]"
            >
              <input type="checkbox" name="dias" value={d} defaultChecked={diasDe(grupo?.dias).includes(d)} className="sr-only" />
              {d}
            </label>
          ))}
        </div>
      </fieldset>
      <label className={etiqueta}>
        Horario
        <input name="horario" maxLength={60} defaultValue={grupo?.horario} placeholder="Ej.: 9:00 a 11:00" className={campo} />
      </label>
      <label className={etiqueta}>
        Sede
        <input name="sede" maxLength={80} defaultValue={grupo?.sede} placeholder="Ej.: Sopocachi" className={campo} />
      </label>
      <label className={etiqueta}>
        Empieza el <span className="font-normal text-gris">(opcional)</span>
        <input name="inicio" type="date" defaultValue={grupo?.inicio ?? ""} className={campo} />
      </label>
      <div className="grid grid-cols-3 gap-2 sm:col-span-2">
        <label className={etiqueta}>
          Edad mínima
          <input name="edad_min" type="number" min={3} max={99} defaultValue={grupo?.edad_min ?? ""} className={campo} />
        </label>
        <label className={etiqueta}>
          Edad máxima
          <input name="edad_max" type="number" min={3} max={99} defaultValue={grupo?.edad_max ?? ""} className={campo} />
        </label>
        <label className={etiqueta}>
          Cupo
          <input name="cupo" type="number" min={1} max={500} defaultValue={grupo?.cupo ?? ""} className={campo} />
        </label>
      </div>
      {iniciativas.length > 0 && (
        <label className={`${etiqueta} sm:col-span-2`}>
          Taller o curso del área <span className="font-normal text-gris">(opcional)</span>
          <select name="iniciativa_id" defaultValue={grupo?.iniciativa_id ?? ""} className={campo}>
            <option value="">Ninguno</option>
            {iniciativas.map((i) => (
              <option key={i.id} value={i.id}>{i.nombre}</option>
            ))}
          </select>
        </label>
      )}
      <label className="flex items-start gap-2.5 text-sm text-noche sm:col-span-2">
        <input type="checkbox" name="abierto" defaultChecked={grupo?.abierto ?? true} className="mt-0.5 size-4 accent-noche" />
        <span>Inscripciones abiertas (aparece en el formulario de inscripción)</span>
      </label>
    </div>
  );
}
