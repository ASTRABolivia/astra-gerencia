// Inscripciones y grupos presenciales de Academy: textos y utilidades que también usa el navegador.

export type EstadoInscripcion = "nueva" | "asignada" | "confirmada" | "espera" | "baja";

export const ESTADOS_INSCRIPCION: { clave: EstadoInscripcion; nombre: string; clase: string }[] = [
  { clave: "nueva", nombre: "Nueva", clase: "bg-sky-100 text-sky-900" },
  { clave: "asignada", nombre: "Con grupo, por confirmar", clase: "bg-amber-100 text-amber-900" },
  { clave: "confirmada", nombre: "Confirmada", clase: "bg-emerald-100 text-emerald-900" },
  { clave: "espera", nombre: "En espera de grupo", clase: "bg-[#f7e3e1] text-[#8a2a24]" },
  { clave: "baja", nombre: "Baja", clase: "bg-slate-100 text-slate-600" },
];
export const estadoInscripcion = (e: string) => ESTADOS_INSCRIPCION.find((x) => x.clave === e) ?? ESTADOS_INSCRIPCION[0];

/** Los grupos juntan cursos de dos en dos (igual que ac_nivel() en la base). */
export const NIVELES: { clave: string; nombre: string }[] = [
  { clave: "primaria_1_2", nombre: "1° y 2° de primaria" },
  { clave: "primaria_3_4", nombre: "3° y 4° de primaria" },
  { clave: "primaria_5_6", nombre: "5° y 6° de primaria" },
  { clave: "secundaria_1_2", nombre: "1° y 2° de secundaria" },
  { clave: "secundaria_3_4", nombre: "3° y 4° de secundaria" },
  { clave: "secundaria_5_6", nombre: "5° y 6° de secundaria" },
];
export const nombreNivel = (n: string | null) => NIVELES.find((x) => x.clave === n)?.nombre ?? "";

export type Grupo = {
  id: string;
  programa: string;
  colegio: string;
  nivel: string | null;
  nombre: string;
  iniciativa_id: string | null;
  sede: string;
  dias: string;
  horario: string;
  edad_min: number | null;
  edad_max: number | null;
  cupo: number | null;
  inicio: string | null;
  mentor_id: string | null;
  abierto: boolean;
  mentor?: { id: string; nombre: string; email: string } | null;
};

export type Inscripcion = {
  id: string;
  modalidad: "presencial" | "virtual";
  estado: EstadoInscripcion;
  est_nombres: string;
  est_apellidos: string;
  est_fecha_nacimiento: string | null;
  est_colegio: string;
  est_curso: string;
  est_ciudad: string;
  est_correo: string;
  es_adulto: boolean;
  tut_nombre: string;
  tut_parentesco: string;
  tut_celular: string;
  tut_correo: string;
  programa: string;
  grupo_preferido_id: string | null;
  como_nos_conocio: string;
  salud: string;
  autoriza_fotos: boolean;
  grupo_id: string | null;
  notas: string;
  foto_path: string | null;
  creado_en: string;
};

export const SELECT_GRUPO = "*, mentor:perfiles!ac_grupos_mentor_id_fkey(id, nombre, email)";

/** Las oficinas de ASTRA Bolivia funcionan como un colegio más: ahí van quienes vienen de colegios sin grupos de ASTRA. */
export const ASTRA_HOUSE = "ASTRA House";

/** Días de clase que elige el jefe al crear un grupo. */
export const DIAS_SEMANA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

/** "Martes y jueves" → ["Martes", "Jueves"] (también entiende "Sábados", el texto que se escribía antes). */
export function diasDe(texto: string | null | undefined): string[] {
  const t = (texto ?? "").toLowerCase();
  return DIAS_SEMANA.filter((d) => t.includes(d.toLowerCase()));
}

/** ["Martes", "Jueves"] → "Martes y jueves" */
export function textoDias(dias: string[]): string {
  const lista = DIAS_SEMANA.filter((d) => dias.includes(d)).map((d, i) => (i === 0 ? d : d.toLowerCase()));
  return lista.length <= 1 ? (lista[0] ?? "") : `${lista.slice(0, -1).join(", ")} y ${lista.at(-1)}`;
}

/** Página de un colegio en la vista Academy. */
export const rutaColegio = (colegio: string) => `/academy/colegios/${encodeURIComponent(colegio.trim() || "Sin colegio")}`;

/** "Despertar · 3° y 4° de primaria" (o el programa, si el grupo no es de un colegio). */
export function tituloGrupo(g: Pick<Grupo, "colegio" | "nivel" | "programa">) {
  return g.colegio ? [g.colegio, nombreNivel(g.nivel)].filter(Boolean).join(" · ") : g.programa;
}

/** "Sábados · 9:00 a 11:00 · Sede Sopocachi · 8 a 12 años" */
export function textoGrupo(g: Pick<Grupo, "nombre" | "dias" | "horario" | "sede" | "edad_min" | "edad_max">) {
  const edades =
    g.edad_min != null && g.edad_max != null ? `${g.edad_min} a ${g.edad_max} años` : g.edad_min != null ? `desde ${g.edad_min} años` : g.edad_max != null ? `hasta ${g.edad_max} años` : "";
  return [g.nombre, g.dias, g.horario, g.sede && `Sede ${g.sede}`, edades].filter(Boolean).join(" · ") || "Horario por confirmar";
}

export function edad(f: string | null): number | null {
  if (!f) return null;
  const [a, m, d] = f.split("-").map(Number);
  const hoy = new Date(new Date().toLocaleString("en-US", { timeZone: "America/La_Paz" }));
  let n = hoy.getFullYear() - a;
  if (hoy.getMonth() + 1 < m || (hoy.getMonth() + 1 === m && hoy.getDate() < d)) n--;
  return n;
}

/** Enlace de WhatsApp (Bolivia: a los celulares de 8 dígitos se les agrega 591). */
export function enlaceWhatsapp(celular: string, mensaje = "") {
  let n = celular.replace(/\D/g, "");
  if (n.length === 8 && /^[67]/.test(n)) n = `591${n}`;
  return `https://wa.me/${n}${mensaje ? `?text=${encodeURIComponent(mensaje)}` : ""}`;
}
