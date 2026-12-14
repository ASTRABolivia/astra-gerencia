// Inscripciones y grupos presenciales de Academy: textos y utilidades que también usa el navegador.
import { fecha } from "./formato";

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

/** Dos modelos de clase: cursos modulares (un colegio y un nivel de dos cursos) y talleres (por edades, uno o varios cursos). */
export type TipoGrupo = "modular" | "taller";
export const TIPOS_GRUPO: { clave: TipoGrupo; nombre: string; plural: string }[] = [
  { clave: "modular", nombre: "Curso modular", plural: "Cursos modulares" },
  { clave: "taller", nombre: "Taller", plural: "Talleres" },
];
export const nombreTipo = (t: string | null | undefined) => (t === "taller" ? "Taller" : "Curso modular");

/** Cursos del colegio, tal como se guardan en la inscripción (igual que en el formulario de la plataforma). */
export const CURSOS = [
  ...[1, 2, 3, 4, 5, 6].map((n) => `${n}° de primaria`),
  ...[1, 2, 3, 4, 5, 6].map((n) => `${n}° de secundaria`),
];

/** ["3° de primaria", "4° de primaria", "5° de primaria"] → "3° a 5° de primaria" */
export function textoCursos(cursos: string[] | null | undefined): string {
  const partes: string[] = [];
  for (const nivel of ["primaria", "secundaria"]) {
    const n = CURSOS.filter((c) => c.endsWith(nivel) && (cursos ?? []).includes(c))
      .map((c) => Number(c[0]))
      .sort((a, b) => a - b);
    if (!n.length) continue;
    const seguidos = n.every((x, i) => i === 0 || x === n[i - 1] + 1);
    const numeros =
      n.length === 1 ? `${n[0]}°` : seguidos && n.length > 2 ? `${n[0]}° a ${n.at(-1)}°` : `${n.slice(0, -1).map((x) => `${x}°`).join(", ")} y ${n.at(-1)}°`;
    partes.push(`${numeros} de ${nivel}`);
  }
  return partes.join(" y ");
}

export type Persona = { id: string; nombre: string; email: string };

export type Grupo = {
  id: string;
  tipo: TipoGrupo;
  cursos: string[];
  para_todos: boolean;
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
  fin: string | null;
  mentor_id: string | null;
  abierto: boolean;
  mentor?: Persona | null;
  otros?: { perfil: Persona | null }[];
};

/** Mentor principal y los demás mentores del grupo. */
export function mentoresDe(g: Pick<Grupo, "mentor" | "otros">): Persona[] {
  const lista = [g.mentor, ...(g.otros ?? []).map((o) => o.perfil)].filter((p): p is Persona => !!p);
  return lista.filter((p, i) => lista.findIndex((x) => x.id === p.id) === i);
}
export const textoMentores = (g: Pick<Grupo, "mentor" | "otros">) =>
  mentoresDe(g).map((p) => p.nombre || p.email).join(", ") || "sin asignar";

export type Inscripcion = {
  id: string;
  modalidad: "presencial" | "virtual";
  oferta: TipoGrupo;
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

export const SELECT_GRUPO =
  "*, mentor:perfiles!ac_grupos_mentor_id_fkey(id, nombre, email), otros:ac_grupo_mentores(perfil:perfiles(id, nombre, email))";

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

/** Cursos del grupo: el nivel de un curso modular o los cursos que acepta un taller. */
export const cursosDe = (g: Pick<Grupo, "nivel"> & { tipo?: string | null; cursos?: string[] | null }) =>
  g.tipo === "taller" ? textoCursos(g.cursos) : nombreNivel(g.nivel);

/** "San Agustín · 3° a 5° de primaria" */
export const lugarYCursos = (g: Pick<Grupo, "colegio" | "nivel" | "programa"> & { tipo?: string | null; cursos?: string[] | null }) =>
  g.colegio ? [g.colegio, cursosDe(g)].filter(Boolean).join(" · ") : g.programa;

/**
 * Título del grupo. Curso modular: "Despertar · 3° y 4° de primaria".
 * Taller: el nombre que le puso el jefe ("Taller · Misión OAS al cosmos"); si no tiene, "Taller · San Agustín · 3° a 5° de primaria".
 */
export function tituloGrupo(g: Pick<Grupo, "colegio" | "nivel" | "programa"> & { tipo?: string | null; cursos?: string[] | null; nombre?: string | null }) {
  if (g.tipo === "taller") return `Taller · ${g.nombre?.trim() || lugarYCursos(g)}`;
  return lugarYCursos(g);
}

/** Nombre principal en las tarjetas y en la página del grupo (sin la palabra "Taller"). */
export const nombrePrincipal = (g: Parameters<typeof tituloGrupo>[0]) => tituloGrupo(g).replace(/^Taller · /, "");

/** "Del 14 dic 2026 al 19 dic 2026", "Empieza el …", "Termina el …" o "". */
export function fechasGrupo(g: Pick<Grupo, "inicio" | "fin">) {
  if (g.inicio && g.fin) return g.inicio === g.fin ? `El ${fecha(g.inicio)}` : `Del ${fecha(g.inicio)} al ${fecha(g.fin)}`;
  if (g.inicio) return `Empieza el ${fecha(g.inicio)}`;
  if (g.fin) return `Termina el ${fecha(g.fin)}`;
  return "";
}

/** "Lunes y miércoles · 10:00 a 12:00 · Sede C401 · 9 a 12 años" (sin el nombre del grupo). */
export function textoHorario(g: Pick<Grupo, "dias" | "horario" | "sede" | "edad_min" | "edad_max">) {
  return textoGrupo({ ...g, nombre: "" });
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
