"use client";

import { useState } from "react";
import { campo, etiqueta } from "@/components/ui";
import { ASTRA_HOUSE, CURSOS, DIAS_SEMANA, NIVELES, diasDe, mentoresDe, type Grupo, type Persona, type TipoGrupo } from "@/lib/academy-opciones";

const boton =
  "inline-flex min-h-10 cursor-pointer items-center rounded-full px-3.5 text-sm font-semibold text-noche ring-1 ring-linea transition has-[:checked]:bg-[#0c1225] has-[:checked]:text-white has-[:checked]:ring-[#0c1225]";

/**
 * Campos para crear, editar o duplicar un grupo presencial.
 * · Curso modular: un colegio y un nivel de dos cursos (1° y 2°, 3° y 4°, 5° y 6°).
 * · Taller: por edades; se eligen uno o varios cursos y puede abrirse a estudiantes de cualquier colegio.
 * En los dos se elige cuántos mentores tiene y quiénes son.
 */
export function CamposGrupo({
  grupo,
  tipo: tipoInicial = "modular",
  mentores,
  iniciativas,
  colegios = [],
  colegioInicial = "",
  iniciativaInicial = "",
  cambiarTipo = false,
}: {
  grupo?: Grupo;
  tipo?: TipoGrupo;
  mentores: Persona[];
  iniciativas: { id: string; nombre: string; tipo?: string }[];
  colegios?: string[];
  colegioInicial?: string;
  iniciativaInicial?: string;
  /** Al editar: deja pasar un grupo de curso modular a taller (o al revés). */
  cambiarTipo?: boolean;
}) {
  const [tipo, setTipo] = useState<TipoGrupo>(grupo?.tipo ?? tipoInicial);
  const taller = tipo === "taller";
  const elegidos = grupo ? mentoresDe(grupo).map((m) => m.id) : [];
  const [cuantos, setCuantos] = useState(Math.max(1, elegidos.length));
  // Para el taller se ofrecen los talleres del área; para el curso modular, los cursos (y el que ya tenía).
  const opciones = iniciativas.filter((i) => !i.tipo || i.tipo === (taller ? "taller" : "curso") || i.id === grupo?.iniciativa_id);

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="tipo" value={tipo} />
      {cambiarTipo && (
        <fieldset className="sm:col-span-2">
          <legend className={etiqueta}>Tipo de grupo</legend>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {(["modular", "taller"] as const).map((t) => (
              <label key={t} className={boton}>
                <input type="radio" name="_tipo" value={t} checked={tipo === t} onChange={() => setTipo(t)} className="sr-only" />
                {t === "taller" ? "Taller" : "Curso modular"}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {taller && opciones.length > 0 && (
        <label className={`${etiqueta} sm:col-span-2`}>
          Taller <span className="font-normal text-gris">(de «Tareas y talleres» o de un evento)</span>
          <select name="iniciativa_id" defaultValue={grupo?.iniciativa_id ?? iniciativaInicial} className={campo}>
            <option value="">Sin taller del área</option>
            {opciones.map((i) => (
              <option key={i.id} value={i.id}>{i.nombre}</option>
            ))}
          </select>
        </label>
      )}

      <label className={etiqueta}>
        {taller ? "Colegio o lugar" : "Colegio"} <span className="font-normal text-gris">(así aparece en el formulario)</span>
        <input
          name="colegio"
          required
          maxLength={120}
          list="colegios-academy"
          defaultValue={grupo?.colegio ?? colegioInicial}
          placeholder={taller ? "Ej.: San Agustín, OAS o ASTRA House" : "Ej.: San Agustín o ASTRA House"}
          className={campo}
        />
        <datalist id="colegios-academy">
          {[ASTRA_HOUSE, ...colegios.filter((c) => c !== ASTRA_HOUSE)].map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </label>

      {taller ? (
        <label className="flex items-start gap-2.5 self-end pb-2 text-sm text-noche">
          <input type="checkbox" name="para_todos" defaultChecked={grupo?.para_todos ?? false} className="mt-0.5 size-4 accent-noche" />
          <span>Abierto a estudiantes de cualquier colegio</span>
        </label>
      ) : (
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
      )}

      {taller && (
        <fieldset className="sm:col-span-2">
          <legend className={etiqueta}>Cursos que acepta el taller <span className="font-normal text-gris">(uno o varios)</span></legend>
          {(["primaria", "secundaria"] as const).map((nivel) => (
            <div key={nivel} className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="w-20 text-xs font-semibold uppercase tracking-wide text-gris">{nivel}</span>
              {CURSOS.filter((c) => c.endsWith(nivel)).map((c) => (
                <label key={c} className={boton} title={c}>
                  <input type="checkbox" name="cursos" value={c} defaultChecked={grupo?.cursos?.includes(c)} className="sr-only" />
                  {c.split(" ")[0]}
                </label>
              ))}
            </div>
          ))}
        </fieldset>
      )}

      <label className={`${etiqueta} sm:col-span-2`}>
        Programa <span className="font-normal text-gris">(opcional; por defecto «ASTRA Academy»)</span>
        <input name="programa" maxLength={120} defaultValue={grupo?.programa === "ASTRA Academy" ? "" : grupo?.programa} placeholder={taller ? "Ej.: Taller de cohetes" : "Ej.: Cohetería"} className={campo} />
      </label>
      <label className={`${etiqueta} sm:col-span-2`}>
        {taller ? "Nombre del taller" : "Nombre del grupo"}{" "}
        <span className="font-normal text-gris">{taller ? "(es el título que ven el equipo y los papás)" : "(opcional; lo ven los papás al elegir)"}</span>
        <input
          name="nombre"
          maxLength={60}
          required={taller}
          defaultValue={grupo?.nombre}
          placeholder={taller ? "Ej.: Misión OAS al cosmos" : "Ej.: Grupo A"}
          className={campo}
        />
      </label>

      <fieldset className="sm:col-span-2">
        <legend className={etiqueta}>Mentores</legend>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-gris">¿Cuántos?</span>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={boton}>
              <input type="radio" name="_cuantos" checked={cuantos === n} onChange={() => setCuantos(n)} className="sr-only" />
              {n}
            </label>
          ))}
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {Array.from({ length: cuantos }, (_, i) => (
            <select key={i} name="mentor_ids" defaultValue={elegidos[i] ?? ""} aria-label={`Mentor ${i + 1}`} className={campo}>
              <option value="">{i === 0 ? "Sin mentor todavía" : `Mentor ${i + 1}: elige…`}</option>
              {mentores.map((m) => (
                <option key={m.id} value={m.id}>{m.nombre || m.email}</option>
              ))}
            </select>
          ))}
        </div>
        {cuantos > 1 && <p className="mt-1 text-xs text-gris">El primero es el mentor principal. Todos ven el grupo, su lista y anotan notas.</p>}
      </fieldset>

      <fieldset className="sm:col-span-2">
        <legend className={etiqueta}>Días de clase</legend>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {DIAS_SEMANA.map((d) => (
            <label key={d} className={boton}>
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
        Sede o aula
        <input name="sede" maxLength={80} defaultValue={grupo?.sede} placeholder="Ej.: Sopocachi" className={campo} />
      </label>
      <div className="grid grid-cols-2 gap-2 sm:col-span-2">
        <label className={etiqueta}>
          Empieza el
          <input name="inicio" type="date" defaultValue={grupo?.inicio ?? ""} className={campo} />
        </label>
        <label className={etiqueta}>
          Termina el
          <input name="fin" type="date" defaultValue={grupo?.fin ?? ""} className={campo} />
        </label>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:col-span-2">
        <label className={etiqueta}>
          {taller ? "Edad desde" : "Edad mínima"}
          <input name="edad_min" type="number" min={3} max={99} required={taller} defaultValue={grupo?.edad_min ?? ""} className={campo} />
        </label>
        <label className={etiqueta}>
          {taller ? "Edad hasta" : "Edad máxima"}
          <input name="edad_max" type="number" min={3} max={99} required={taller} defaultValue={grupo?.edad_max ?? ""} className={campo} />
        </label>
        <label className={etiqueta}>
          Cupo
          <input name="cupo" type="number" min={1} max={500} defaultValue={grupo?.cupo ?? ""} className={campo} />
        </label>
      </div>
      {!taller && opciones.length > 0 && (
        <label className={`${etiqueta} sm:col-span-2`}>
          Curso del área <span className="font-normal text-gris">(opcional)</span>
          <select name="iniciativa_id" defaultValue={grupo?.iniciativa_id ?? iniciativaInicial} className={campo}>
            <option value="">Ninguno</option>
            {opciones.map((i) => (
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
