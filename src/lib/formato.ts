import type { EstadoTarea, MiembroArea, Perfil, Prioridad, Rol, RolArea, Tarea } from "./tipos";

export const ZONA = "America/La_Paz";

export const ESTADOS: { valor: EstadoTarea; texto: string; clase: string }[] = [
  { valor: "pendiente", texto: "Pendiente", clase: "bg-[#eef0f5] text-gris" },
  { valor: "en_progreso", texto: "En progreso", clase: "bg-[#e3e6f3] text-noche" },
  { valor: "en_revision", texto: "En revisión", clase: "bg-[#fbf0d9] text-[#7a5410]" },
  { valor: "completada", texto: "Completada", clase: "bg-emerald-50 text-emerald-800" },
  { valor: "bloqueada", texto: "Bloqueada", clase: "bg-[#f7e3e1] text-[#8a2a24]" },
];

export const PRIORIDADES: { valor: Prioridad; texto: string; clase: string }[] = [
  { valor: "baja", texto: "Baja", clase: "text-slate-400" },
  { valor: "media", texto: "Media", clase: "text-[#a87314]" },
  { valor: "alta", texto: "Alta", clase: "text-rojo" },
];

export const ROLES: { valor: Rol; texto: string; detalle: string }[] = [
  { valor: "admin", texto: "Administrador", detalle: "Ve y gestiona todo, agrega personas" },
  { valor: "jefe", texto: "Jefe de área", detalle: "Crea y asigna tareas de su área" },
  { valor: "miembro", texto: "Miembro", detalle: "Actualiza sus tareas y deja notas" },
];

export const ROLES_AREA: { valor: RolArea; texto: string; detalle: string }[] = [
  { valor: "jefe", texto: "Jefe", detalle: "Crea y asigna tareas del área y gestiona sus herramientas" },
  { valor: "miembro", texto: "Miembro", detalle: "Ve las herramientas del área, actualiza sus tareas y deja notas" },
];

export const textoEstado = (e: EstadoTarea) => ESTADOS.find((x) => x.valor === e)!;
export const textoPrioridad = (p: Prioridad) => PRIORIDADES.find((x) => x.valor === p)!;
export const textoRol = (r: Rol) => ROLES.find((x) => x.valor === r)!.texto;

/** "Jefe · ARL Investigación · Miembro · Marketing", o "Administrador". */
export function textoRoles(p: Pick<Perfil, "rol"> & { areas: MiembroArea[] }): string {
  if (p.rol === "admin") return "Administrador";
  if (!p.areas.length) return "Sin área";
  return p.areas.map((a) => `${a.rol_area === "jefe" ? "Jefe" : "Miembro"} · ${a.area?.nombre ?? "—"}`).join(" · ");
}

/** Fecha de hoy en Bolivia, formato AAAA-MM-DD. */
export function hoy(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date());
}

/** Día en Bolivia (AAAA-MM-DD) de una fecha y hora guardada en UTC. */
export function diaBolivia(valor: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date(valor));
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

/** Ruta de la vista de un área: las que tienen herramientas propias van a su sección. */
export const rutaArea = (a: { id: string; clave: string | null }) =>
  a.clave === "arl" ? "/arl" : a.clave === "finanzas" ? "/finanzas" : a.clave === "marketing" ? "/marketing" : a.clave === "academy" ? "/academy" : `/area/${a.id}`;

export const esAdmin = (perfil: Pick<Perfil, "rol">) => perfil.rol === "admin";

/** ¿Es jefe de esa área? (el admin, de todas) */
export function esJefeDe(perfil: Perfil, areaId: string | null | undefined): boolean {
  return esAdmin(perfil) || perfil.areas.some((a) => a.area_id === areaId && a.rol_area === "jefe");
}

/** ¿Pertenece a esa área? (el admin, a todas) */
export function estaEnArea(perfil: Perfil, areaId: string | null | undefined): boolean {
  return esAdmin(perfil) || perfil.areas.some((a) => a.area_id === areaId);
}

/** Ids de las áreas que dirige (para el admin, null = todas). */
export function areasQueDirige(perfil: Perfil): string[] | null {
  if (esAdmin(perfil)) return null;
  return perfil.areas.filter((a) => a.rol_area === "jefe").map((a) => a.area_id);
}

/** ¿Puede esta persona editar todos los datos de la tarea? */
export function puedeGestionar(perfil: Perfil, tarea: Pick<Tarea, "area_id">): boolean {
  return esJefeDe(perfil, tarea.area_id);
}

export function puedeCrearTareas(perfil: Perfil): boolean {
  return esAdmin(perfil) || perfil.areas.some((a) => a.rol_area === "jefe");
}
