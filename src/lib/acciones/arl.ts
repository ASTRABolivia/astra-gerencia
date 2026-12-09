"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  CATEGORIAS,
  ESTADOS_COMPONENTE,
  ESTADOS_PROYECTO,
  FACTURAS,
  FASES,
  LINEAS,
  RESULTADOS,
  TIPOS_COMPONENTE,
  TIPOS_PRUEBA,
  obtenerArl,
} from "../arl";
import { reemplazarParticipantes } from "../guardar-participantes";
import { leerParticipantes } from "../participantes";
import type { Estado } from "../tipos";

/*
 * Acciones de ARL Investigación. Los permisos reales los aplica la base de datos (RLS):
 * proyectos → jefe de ARL y admin; componentes, bitácora e inventario → todo ARL
 * (borrar: jefe; en la bitácora también quien registró).
 */

const texto = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opcional = (fd: FormData, k: string) => texto(fd, k) || null;
const valido = (lista: readonly { valor: string }[], v: string) => lista.some((o) => o.valor === v);
const ID = /^[0-9a-f-]{36}$/i;

function numero(fd: FormData, k: string): number | null {
  const t = texto(fd, k).replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

const refrescar = () => revalidatePath("/arl", "layout");

// ---------- Proyectos ----------

function leerProyecto(fd: FormData) {
  const datos = {
    nombre: texto(fd, "nombre"),
    descripcion: opcional(fd, "descripcion"),
    linea: texto(fd, "linea") || "experimental",
    fase: texto(fd, "fase") || "investigar",
    estado: texto(fd, "estado") || "activo",
    responsable_id: opcional(fd, "responsable_id"),
    fecha_inicio: opcional(fd, "fecha_inicio"),
    fecha_objetivo: opcional(fd, "fecha_objetivo"),
  };
  if (datos.nombre.length < 2) return { error: "Ponle un nombre al proyecto." } as const;
  if (!valido(LINEAS, datos.linea) || !valido(FASES, datos.fase) || !valido(ESTADOS_PROYECTO, datos.estado)) {
    return { error: "Revisa la línea, la etapa y el estado." } as const;
  }
  if (datos.fecha_inicio && datos.fecha_objetivo && datos.fecha_objetivo < datos.fecha_inicio) {
    return { error: "La fecha objetivo no puede ser antes del inicio." } as const;
  }
  return { datos } as const;
}

export async function crearProyecto(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil, jefe } = await obtenerArl();
  if (!jefe) return { error: "Solo el jefe de ARL puede crear proyectos." };
  const r = leerProyecto(fd);
  if ("error" in r) return { error: r.error };
  const participantes = leerParticipantes(fd, r.datos.responsable_id);
  if ("error" in participantes) return { error: participantes.error };
  const { data, error } = await supabase
    .from("arl_proyectos")
    .insert({ ...r.datos, creado_por: perfil.id })
    .select("id")
    .single();
  if (error || !data) return { error: "No se pudo crear el proyecto." };
  await reemplazarParticipantes(supabase, "proyecto", data.id, participantes);
  refrescar();
  redirect(`/arl/proyectos/${data.id}`);
}

export async function editarProyecto(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerArl();
  const r = leerProyecto(fd);
  if ("error" in r) return { error: r.error };
  const participantes = leerParticipantes(fd, r.datos.responsable_id);
  if ("error" in participantes) return { error: participantes.error };
  const { data, error } = await supabase.from("arl_proyectos").update(r.datos).eq("id", id).select("id");
  if (error || !data?.length) return { error: "No se pudo guardar. Solo el jefe de ARL edita proyectos." };
  if (!(await reemplazarParticipantes(supabase, "proyecto", id, participantes))) {
    return { error: "Se guardó el proyecto, pero no los participantes. Intenta de nuevo." };
  }
  refrescar();
  return { ok: "Proyecto guardado." };
}

export async function moverFase(id: string, fase: string): Promise<Estado> {
  const { supabase } = await obtenerArl();
  if (!valido(FASES, fase)) return { error: "Etapa no válida." };
  const { data } = await supabase.from("arl_proyectos").update({ fase }).eq("id", id).select("id");
  if (!data?.length) return { error: "Solo el jefe de ARL cambia la etapa." };
  refrescar();
  return {};
}

export async function borrarProyecto(id: string): Promise<Estado> {
  const { supabase } = await obtenerArl();
  const { data } = await supabase.from("arl_proyectos").delete().eq("id", id).select("id");
  if (!data?.length) return { error: "Solo el jefe de ARL puede borrar proyectos." };
  refrescar();
  redirect("/arl");
}

// ---------- Componentes ----------

export async function agregarComponente(proyectoId: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerArl();
  const tipo = texto(fd, "tipo");
  const nombre = texto(fd, "nombre") || TIPOS_COMPONENTE.find((t) => t.valor === tipo)?.texto || "";
  const estado = texto(fd, "estado") || "diseno";
  if (!valido(TIPOS_COMPONENTE, tipo) || !valido(ESTADOS_COMPONENTE, estado)) return { error: "Elige el tipo de componente." };
  const { error } = await supabase.from("arl_componentes").insert({
    proyecto_id: proyectoId,
    tipo,
    nombre: nombre.slice(0, 120),
    estado,
    notas: opcional(fd, "notas"),
    creado_por: perfil.id,
  });
  if (error) return { error: "No se pudo agregar el componente." };
  refrescar();
  return { ok: "Componente agregado." };
}

export async function editarComponente(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerArl();
  const estado = texto(fd, "estado");
  const nombre = texto(fd, "nombre");
  if (!valido(ESTADOS_COMPONENTE, estado)) return { error: "Estado no válido." };
  if (!nombre) return { error: "El componente necesita un nombre." };
  const { data } = await supabase
    .from("arl_componentes")
    .update({ estado, nombre: nombre.slice(0, 120), notas: opcional(fd, "notas") })
    .eq("id", id)
    .select("id");
  if (!data?.length) return { error: "No se pudo guardar el componente." };
  refrescar();
  return { ok: "Guardado." };
}

export async function borrarComponente(id: string): Promise<Estado> {
  const { supabase } = await obtenerArl();
  const { data } = await supabase.from("arl_componentes").delete().eq("id", id).select("id");
  if (!data?.length) return { error: "Solo el jefe de ARL borra componentes." };
  refrescar();
  return {};
}

// ---------- Bitácora de pruebas ----------

export async function registrarPrueba(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerArl();
  const tipo = texto(fd, "tipo");
  const resultado = texto(fd, "resultado");
  const titulo = texto(fd, "titulo");
  const fecha = texto(fd, "fecha");
  const altura = numero(fd, "altura_m");
  const proyecto_id = opcional(fd, "proyecto_id");
  if (!valido(TIPOS_PRUEBA, tipo)) return { error: "Elige el tipo de prueba." };
  if (!valido(RESULTADOS, resultado)) return { error: "Elige el resultado." };
  if (titulo.length < 2) return { error: "Ponle un nombre a la prueba (ej. Lanzamiento Illari II)." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { error: "Pon la fecha de la prueba." };
  if (altura !== null && (Number.isNaN(altura) || altura < 0)) return { error: "La altura debe ser un número en metros." };
  if (proyecto_id && !ID.test(proyecto_id)) return { error: "Proyecto no válido." };
  const responsable_id = opcional(fd, "responsable_id");
  if (responsable_id && !ID.test(responsable_id)) return { error: "Responsable no válido." };
  const participantes = leerParticipantes(fd, responsable_id);
  if ("error" in participantes) return { error: participantes.error };

  const { data, error } = await supabase.from("arl_pruebas").insert({
    tipo,
    resultado,
    titulo: titulo.slice(0, 160),
    fecha,
    altura_m: altura,
    lugar: opcional(fd, "lugar"),
    observaciones: opcional(fd, "observaciones"),
    proyecto_id,
    responsable_id,
    registrado_por: perfil.id,
  }).select("id").single();
  if (error || !data) return { error: "No se pudo registrar la prueba." };
  await reemplazarParticipantes(supabase, "prueba", data.id, participantes);
  refrescar();
  return { ok: "Prueba registrada en la bitácora." };
}

/** Cambiar el responsable y el equipo de una prueba (quien la registró o el jefe de ARL). */
export async function editarEquipoPrueba(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerArl();
  const responsable_id = opcional(fd, "responsable_id");
  if (responsable_id && !ID.test(responsable_id)) return { error: "Responsable no válido." };
  const participantes = leerParticipantes(fd, responsable_id);
  if ("error" in participantes) return { error: participantes.error };
  const { data } = await supabase.from("arl_pruebas").update({ responsable_id }).eq("id", id).select("id");
  if (!data?.length) return { error: "Solo quien registró la prueba o el jefe de ARL pueden cambiar su equipo." };
  if (!(await reemplazarParticipantes(supabase, "prueba", id, participantes))) return { error: "No se pudo guardar el equipo." };
  refrescar();
  return { ok: "Equipo de la prueba guardado." };
}

export async function borrarPrueba(id: string): Promise<Estado> {
  const { supabase } = await obtenerArl();
  const { data } = await supabase.from("arl_pruebas").delete().eq("id", id).select("id");
  if (!data?.length) return { error: "Solo quien la registró o el jefe de ARL pueden borrarla." };
  refrescar();
  return {};
}

// ---------- Inventario ----------

function leerMaterial(fd: FormData) {
  const datos = {
    nombre: texto(fd, "nombre"),
    categoria: texto(fd, "categoria") || "material",
    cantidad: numero(fd, "cantidad") ?? 0,
    unidad: texto(fd, "unidad") || "unidades",
    minimo: numero(fd, "minimo") ?? 0,
    factura: texto(fd, "factura"),
    ubicacion: opcional(fd, "ubicacion"),
    notas: opcional(fd, "notas"),
  };
  if (datos.nombre.length < 2) return { error: "Escribe el nombre del material." } as const;
  if (!valido(CATEGORIAS, datos.categoria)) return { error: "Elige la categoría." } as const;
  if (!valido(FACTURAS, datos.factura)) return { error: "Indica si el material tiene factura o no." } as const;
  if (Number.isNaN(datos.cantidad) || datos.cantidad < 0) return { error: "La cantidad debe ser un número (0 o más)." } as const;
  if (Number.isNaN(datos.minimo) || datos.minimo < 0) return { error: "El mínimo debe ser un número (0 o más)." } as const;
  datos.unidad = datos.unidad.slice(0, 30);
  return { datos } as const;
}

export async function agregarMaterial(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerArl();
  const r = leerMaterial(fd);
  if ("error" in r) return { error: r.error };
  const { error } = await supabase.from("arl_materiales").insert(r.datos);
  if (error) return { error: "No se pudo agregar al inventario." };
  refrescar();
  return { ok: `${r.datos.nombre} agregado al inventario.` };
}

export async function editarMaterial(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerArl();
  const r = leerMaterial(fd);
  if ("error" in r) return { error: r.error };
  const { data } = await supabase.from("arl_materiales").update(r.datos).eq("id", id).select("id");
  if (!data?.length) return { error: "No se pudo guardar." };
  refrescar();
  return { ok: "Guardado." };
}

/** Suma o resta unidades (ej. +1 al recibir, −1 al usar). Nunca baja de 0. */
export async function ajustarCantidad(id: string, cambio: number): Promise<Estado> {
  const { supabase } = await obtenerArl();
  const { data: actual } = await supabase.from("arl_materiales").select("cantidad").eq("id", id).maybeSingle();
  if (!actual) return { error: "Material no encontrado." };
  const cantidad = Math.max(0, Number(actual.cantidad) + cambio);
  await supabase.from("arl_materiales").update({ cantidad }).eq("id", id);
  refrescar();
  return {};
}

export async function borrarMaterial(id: string): Promise<Estado> {
  const { supabase } = await obtenerArl();
  const { data } = await supabase.from("arl_materiales").delete().eq("id", id).select("id");
  if (!data?.length) return { error: "Solo el jefe de ARL borra materiales." };
  refrescar();
  return {};
}
