import type { EstadoTarea, Perfil, Prioridad, Rol, Tarea } from "./tipos";

export const ZONA = "America/La_Paz";

export const ESTADOS: { valor: EstadoTarea; texto: string; clase: string }[] = [
  { valor: "pendiente", texto: "Pendiente", clase: "bg-slate-100 text-slate-700 ring-slate-200" },
  { valor: "en_progreso", texto: "En progreso", clase: "bg-sky-50 text-sky-700 ring-sky-200" },
  { valor: "en_revision", texto: "En revisión", clase: "bg-violet-50 text-violet-700 ring-violet-200" },
  { valor: "completada", texto: "Completada", clase: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  { valor: "bloqueada", texto: "Bloqueada", clase: "bg-rose-50 text-rose-700 ring-rose-200" },
];

export const PRIORIDADES: { valor: Prioridad; texto: string; clase: string }[] = [
  { valor: "baja", texto: "Baja", clase: "text-slate-500" },
  { valor: "media", texto: "Media", clase: "text-amber-600" },
  { valor: "alta", texto: "Alta", clase: "text-rose-600" },
];

export const ROLES: { valor: Rol; texto: string; detalle: string }[] = [
  { valor: "admin", texto: "Administrador", detalle: "Ve y gestiona todo, agrega personas" },
  { valor: "jefe", texto: "Jefe de área", detalle: "Crea y asigna tareas de su área" },
  { valor: "miembro", texto: "Miembro", detalle: "Actualiza sus tareas y deja notas" },
];

export const textoEstado = (e: EstadoTarea) => ESTADOS.find((x) => x.valor === e)!;
export const textoPrioridad = (p: Prioridad) => PRIORIDADES.find((x) => x.valor === p)!;
export const textoRol = (r: Rol) => ROLES.find((x) => x.valor === r)!.texto;

/** Fecha de hoy en Bolivia, formato AAAA-MM-DD. */
export function hoy(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date());
}

export function sumarDias(fecha: string, dias: number): string {
  const [a, m, d] = fecha.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1, d + dias));
  return f.toISOString().slice(0, 10);
}

/** "2026-12-05" → "5 dic 2026" */
export function fecha(valor: string | null): string {
  if (!valor) return "—";
  const [a, m, d] = valor.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("es-BO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(a, m - 1, d)))
    .replace(".", "");
}

export function fechaHora(valor: string): string {
  return new Intl.DateTimeFormat("es-BO", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: ZONA,
  }).format(new Date(valor));
}

export function estaVencida(t: Pick<Tarea, "fecha_entrega" | "estado">): boolean {
  return !!t.fecha_entrega && t.estado !== "completada" && t.fecha_entrega < hoy();
}

export function nombreDe(p: { nombre: string; email: string } | null | undefined): string {
  if (!p) return "Sin asignar";
  return p.nombre?.trim() || p.email;
}

export function iniciales(p: { nombre: string; email: string } | null | undefined): string {
  const n = nombreDe(p);
  const partes = n.split(/[\s@.]+/).filter(Boolean);
  return ((partes[0]?.[0] ?? "") + (partes[1]?.[0] ?? "")).toUpperCase() || "?";
}

/** ¿Puede esta persona editar todos los datos de la tarea? */
export function puedeGestionar(perfil: Perfil, tarea: Pick<Tarea, "area_id">): boolean {
  return perfil.rol === "admin" || (perfil.rol === "jefe" && perfil.area_id === tarea.area_id);
}

export function puedeCrearTareas(perfil: Perfil): boolean {
  return perfil.rol === "admin" || (perfil.rol === "jefe" && !!perfil.area_id);
}
