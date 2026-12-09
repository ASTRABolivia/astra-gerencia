import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { esJefeDe, estaEnArea } from "./formato";
import { obtenerSesion } from "./sesion";
import type { Participante } from "./participantes";
import type { Area, PersonaResumen } from "./tipos";

/*
 * ARL Investigación (Astra Rocket Lab).
 * Etapas, líneas y estados tomados del brochure de ARL (Gestión 2027).
 */

type Opcion<T extends string> = { valor: T; texto: string; clase?: string; detalle?: string };

export const FASES = [
  { valor: "investigar", texto: "Investigar", detalle: "Identificar necesidades, estudiar tecnologías y explorar posibilidades" },
  { valor: "disenar", texto: "Diseñar", detalle: "Desarrollar propuestas y soluciones tecnológicas" },
  { valor: "construir", texto: "Construir", detalle: "Materializar los diseños desarrollando los componentes" },
  { valor: "experimentar", texto: "Experimentar", detalle: "Realizar pruebas y evaluar su funcionamiento" },
  { valor: "innovar", texto: "Innovar", detalle: "Identificar mejoras y seguir evolucionando" },
] as const satisfies readonly Opcion<string>[];
export type Fase = (typeof FASES)[number]["valor"];

export const LINEAS = [
  { valor: "experimental", texto: "Cohetería experimental", corto: "Experimental" },
  { valor: "deportiva", texto: "Cohetería deportiva", corto: "Deportiva" },
  { valor: "motores", texto: "Desarrollo de motores", corto: "Motores" },
  { valor: "kits", texto: "Kits de cohetería", corto: "Kits" },
] as const;
export type Linea = (typeof LINEAS)[number]["valor"];

export const ESTADOS_PROYECTO = [
  { valor: "activo", texto: "Activo", clase: "bg-emerald-50 text-emerald-800" },
  { valor: "pausado", texto: "Pausado", clase: "bg-[#fbf0d9] text-[#7a5410]" },
  { valor: "terminado", texto: "Terminado", clase: "bg-[#eef0f5] text-gris" },
] as const;
export type EstadoProyecto = (typeof ESTADOS_PROYECTO)[number]["valor"];

export const TIPOS_COMPONENTE = [
  { valor: "nariz", texto: "Nariz" },
  { valor: "cuerpo", texto: "Cuerpo" },
  { valor: "aletas", texto: "Aletas" },
  { valor: "motor", texto: "Motor" },
  { valor: "electronica", texto: "Electrónica" },
  { valor: "recuperacion", texto: "Recuperación (paracaídas)" },
  { valor: "otro", texto: "Otro" },
] as const;
export type TipoComponente = (typeof TIPOS_COMPONENTE)[number]["valor"];

export const ESTADOS_COMPONENTE = [
  { valor: "diseno", texto: "En diseño", clase: "bg-[#eef0f5] text-gris", paso: 1 },
  { valor: "construccion", texto: "En construcción", clase: "bg-[#e3e6f3] text-noche", paso: 2 },
  { valor: "pruebas", texto: "En pruebas", clase: "bg-[#fbf0d9] text-[#7a5410]", paso: 3 },
  { valor: "listo", texto: "Listo", clase: "bg-emerald-50 text-emerald-800", paso: 4 },
] as const;
export type EstadoComponente = (typeof ESTADOS_COMPONENTE)[number]["valor"];

export const TIPOS_PRUEBA = [
  { valor: "motor", texto: "Prueba de motor" },
  { valor: "estatica", texto: "Prueba estática" },
  { valor: "lanzamiento", texto: "Lanzamiento" },
  { valor: "otra", texto: "Otra prueba" },
] as const;
export type TipoPrueba = (typeof TIPOS_PRUEBA)[number]["valor"];

export const RESULTADOS = [
  { valor: "exito", texto: "Éxito", clase: "bg-emerald-50 text-emerald-800" },
  { valor: "parcial", texto: "Parcial", clase: "bg-[#fbf0d9] text-[#7a5410]" },
  { valor: "falla", texto: "Falla", clase: "bg-[#f7e3e1] text-[#8a2a24]" },
] as const;
export type Resultado = (typeof RESULTADOS)[number]["valor"];

export const CATEGORIAS = [
  { valor: "material", texto: "Materiales" },
  { valor: "motor", texto: "Motores" },
  { valor: "pieza", texto: "Piezas" },
  { valor: "electronica", texto: "Electrónica" },
  { valor: "herramienta", texto: "Herramientas" },
] as const;
export type Categoria = (typeof CATEGORIAS)[number]["valor"];

/** Si la compra del material tiene factura (para rendir cuentas). */
export const FACTURAS = [
  { valor: "con", texto: "Con factura", clase: "bg-emerald-50 text-emerald-800" },
  { valor: "sin", texto: "Sin factura", clase: "bg-[#eef0f5] text-gris" },
] as const;
export type Factura = (typeof FACTURAS)[number]["valor"];

/** Busca la etiqueta de un valor en una lista de opciones. */
export function opcion<T extends { valor: string }>(lista: readonly T[], valor: string): T {
  return lista.find((o) => o.valor === valor) ?? lista[0];
}

export type Proyecto = {
  id: string;
  nombre: string;
  descripcion: string | null;
  linea: Linea;
  fase: Fase;
  estado: EstadoProyecto;
  responsable_id: string | null;
  fecha_inicio: string | null;
  fecha_objetivo: string | null;
  creado_en: string;
  actualizado_en: string;
  responsable: PersonaResumen | null;
  participantes?: Participante[];
};
export const SELECT_PROYECTO =
  "id, nombre, descripcion, linea, fase, estado, responsable_id, fecha_inicio, fecha_objetivo, creado_en, actualizado_en, responsable:perfiles!arl_proyectos_responsable_id_fkey(id, nombre, email), participantes:arl_proyecto_participantes(perfil_id, grado, nivel, persona:perfiles(id, nombre, email))";

export type Componente = {
  id: string;
  proyecto_id: string;
  tipo: TipoComponente;
  nombre: string;
  estado: EstadoComponente;
  notas: string | null;
  actualizado_en: string;
};

export type Prueba = {
  id: string;
  proyecto_id: string | null;
  tipo: TipoPrueba;
  titulo: string;
  fecha: string;
  lugar: string | null;
  altura_m: number | null;
  resultado: Resultado;
  observaciones: string | null;
  registrado_por: string | null;
  responsable_id: string | null;
  creado_en: string;
  proyecto: { id: string; nombre: string } | null;
  autor: PersonaResumen | null;
  responsable: PersonaResumen | null;
  participantes?: Participante[];
};
export const SELECT_PRUEBA =
  "id, proyecto_id, tipo, titulo, fecha, lugar, altura_m, resultado, observaciones, registrado_por, responsable_id, creado_en, proyecto:arl_proyectos(id, nombre), autor:perfiles!arl_pruebas_registrado_por_fkey(id, nombre, email), responsable:perfiles!arl_pruebas_responsable_id_fkey(id, nombre, email), participantes:arl_prueba_participantes(perfil_id, grado, nivel, persona:perfiles(id, nombre, email))";

export type Material = {
  id: string;
  nombre: string;
  categoria: Categoria;
  cantidad: number;
  unidad: string;
  minimo: number;
  factura: Factura;
  ubicacion: string | null;
  notas: string | null;
  actualizado_en: string;
};

export const stockBajo = (m: Pick<Material, "cantidad" | "minimo">) => Number(m.minimo) > 0 && Number(m.cantidad) <= Number(m.minimo);

/**
 * Sesión dentro de ARL: exige pertenecer al área (o ser admin).
 * Devuelve también si la persona es jefe de ARL (o admin).
 */
export const obtenerArl = cache(async () => {
  const sesion = await obtenerSesion();
  const { data } = await sesion.supabase.from("areas").select("*").eq("clave", "arl").maybeSingle();
  const arl = data as Area | null;
  if (!arl) notFound();
  if (!estaEnArea(sesion.perfil, arl.id)) redirect("/");
  return { ...sesion, arl, jefe: esJefeDe(sesion.perfil, arl.id) };
});
